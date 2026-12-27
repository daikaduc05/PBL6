"""API Gateway (M1): the single entry point in front of the five services.

    client ── Bearer JWT ──> gateway ── X-User-* + X-Internal-Secret ──> service

T08 routing / timeouts / error envelope · T09 JWT + RBAC pre-check ·
T10 rate limit + security headers · T11 admin statistics fan-out.
"""

from __future__ import annotations

import asyncio
import logging
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, RedirectResponse, Response
from pbl6_common.errors import NotFoundError, UnauthorizedError, register_exception_handlers
from pbl6_common.logging import RequestIdMiddleware, configure_logging
from pbl6_common.security import LockedUserDenylist, LockedUserDenylistProtocol
from redis.asyncio import Redis

from gateway.auth import GatewayUser, authenticate, enforce
from gateway.client_ip import parse_networks, resolve_client_ip
from gateway.config import GatewaySettings, get_settings
from gateway.middleware import (
    Counter,
    RateLimitMiddleware,
    RedisCounter,
    SecurityHeadersMiddleware,
)
from gateway.proxy import forward, upstream_headers
from gateway.routing import API_PREFIX, requirement_for, resolve_service, timeout_for
from gateway.stats import collect_stats, make_fetch

logger = logging.getLogger(__name__)

PROXY_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]


def create_app(
    settings: GatewaySettings | None = None,
    *,
    transport: httpx.AsyncBaseTransport | None = None,
    counter: Counter | None = None,
    locked_users: LockedUserDenylistProtocol | None = None,
) -> FastAPI:
    """`transport`, `counter` and `locked_users` are injection points for tests."""
    settings = settings or get_settings()
    settings.check_production_secrets()
    configure_logging(settings.log_level)

    urls = settings.service_urls()
    trusted = parse_networks(settings.trusted_proxies)

    redis: Redis | None = None
    if counter is None and settings.rate_limit_enabled:
        redis = Redis.from_url(settings.redis_url, socket_timeout=0.5, socket_connect_timeout=0.5)
        counter = RedisCounter(redis)
    if not settings.rate_limit_enabled:
        counter = None

    locked_redis: Redis | None = None
    if locked_users is None:
        locked_redis = Redis.from_url(
            settings.locked_users_redis_url or settings.redis_url,
            socket_timeout=0.5,
            socket_connect_timeout=0.5,
        )
        locked_users = LockedUserDenylist(locked_redis)

    async def reject_if_locked(user: GatewayUser | None) -> None:
        """A token issued before its user was locked stays valid until it
        expires; account lists such users so they are cut off right away."""
        if user is None:
            return
        try:
            locked = await locked_users.contains(user.user_id)
        except Exception:
            # Same choice as the rate limiter: Redis trouble must not take the
            # whole API down. Login and refresh still refuse locked users.
            logger.warning("locked-user check unavailable, request allowed")
            return
        if locked:
            raise UnauthorizedError("Tài khoản đã bị khóa hoặc không còn tồn tại.")

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        app.state.http = httpx.AsyncClient(
            transport=transport,
            timeout=httpx.Timeout(settings.upstream_timeout_seconds),
            follow_redirects=False,
        )
        try:
            yield
        finally:
            await app.state.http.aclose()
            if redis is not None:
                await redis.aclose()
            if locked_redis is not None:
                await locked_redis.aclose()

    app = FastAPI(
        title="PBL6 API Gateway",
        version="0.1.0",
        lifespan=lifespan,
        # Interactive docs only outside production.
        docs_url=None if settings.is_production else "/docs",
        redoc_url=None,
        openapi_url=None if settings.is_production else "/openapi.json",
    )
    register_exception_handlers(app)

    # Starlette runs the last-added middleware first: security headers wrap
    # everything (429s included), then request id, then the rate limiter.
    app.add_middleware(
        RateLimitMiddleware,
        counter=counter,
        limit=settings.rate_limit_per_minute,
        trusted_proxies=trusted,
    )
    app.add_middleware(RequestIdMiddleware)
    app.add_middleware(SecurityHeadersMiddleware, hsts=settings.is_production)

    def request_id(request: Request) -> str:
        return getattr(request.state, "request_id", None) or str(uuid.uuid4())

    def client_ip(request: Request) -> str:
        return resolve_client_ip(
            request.client.host if request.client else None,
            request.headers.get("x-forwarded-for"),
            trusted,
        )

    @app.get("/", include_in_schema=False)
    async def root() -> Response:
        if settings.is_production:
            return JSONResponse({"service": "gateway", "status": "ok"})
        return RedirectResponse(url="/docs")

    @app.get("/health", tags=["health"])
    async def health() -> dict[str, str]:
        return {"status": "ok"}

    @app.get("/health/ready", tags=["health"])
    async def health_ready(request: Request) -> JSONResponse:
        """Aggregated health (T07): the gateway is ready when every service is."""
        http: httpx.AsyncClient = request.app.state.http

        async def probe(name: str, base: str) -> tuple[str, str]:
            try:
                res = await http.get(f"{base}/health", timeout=3.0)
                return name, "ok" if res.status_code == 200 else f"http {res.status_code}"
            except httpx.HTTPError:
                return name, "unreachable"

        results = dict(await asyncio.gather(*(probe(n, u) for n, u in urls.items())))
        ok = all(v == "ok" for v in results.values())
        return JSONResponse(
            {"status": "ok" if ok else "degraded", "services": results},
            status_code=200 if ok else 503,
        )

    @app.get(f"{API_PREFIX}/admin/stats", tags=["admin"])
    async def admin_stats(request: Request) -> dict:
        user = authenticate(
            request.headers.get("authorization"),
            secret=settings.jwt_secret,
            algorithm=settings.jwt_algorithm,
        )
        await reject_if_locked(user)
        enforce(requirement_for("GET", "/admin/stats"), user)
        assert user is not None  # enforce() raised otherwise
        headers = {
            "X-Internal-Secret": settings.internal_api_secret,
            "X-Request-Id": request_id(request),
            **user.headers(),
        }
        return await collect_stats(make_fetch(request.app.state.http, urls, headers), user)

    @app.api_route(f"{API_PREFIX}/{{path:path}}", methods=PROXY_METHODS, include_in_schema=False)
    async def proxy(request: Request, path: str) -> Response:
        relative = "/" + path
        service = resolve_service(relative)
        if service is None:
            raise NotFoundError("Không tìm thấy tài nguyên yêu cầu.")

        # A stale token on login/register must not block signing in again.
        is_auth_route = relative.startswith("/auth")
        user = (
            None
            if is_auth_route
            else authenticate(
                request.headers.get("authorization"),
                secret=settings.jwt_secret,
                algorithm=settings.jwt_algorithm,
            )
        )
        await reject_if_locked(user)
        enforce(requirement_for(request.method, relative), user)

        headers = upstream_headers(
            request,
            user=user,
            internal_secret=settings.internal_api_secret,
            request_id=request_id(request),
            client_ip=client_ip(request),
        )
        return await forward(
            request.app.state.http,
            request,
            service=service,
            base_url=urls[service],
            headers=headers,
            timeout=timeout_for(relative),
        )

    return app


def _build_default_app() -> FastAPI:
    return create_app()


app = _build_default_app()
