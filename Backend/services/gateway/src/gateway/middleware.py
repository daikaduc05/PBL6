"""T10: rate limiting and Helmet-style security headers.

Both are pure ASGI middleware (not BaseHTTPMiddleware) so they add no
per-request task overhead and see every response, including error ones.
"""

from __future__ import annotations

import json
import math
import time
import uuid
from typing import Protocol

import structlog
from starlette.datastructures import MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from gateway.client_ip import Network, resolve_client_ip

logger = structlog.get_logger(__name__)

# Paths never counted against the limit: container healthchecks hit them
# every few seconds from the same address.
_EXEMPT_PREFIXES = ("/health",)


class Counter(Protocol):
    async def hit(self, key: str, window_seconds: int) -> int: ...


class RedisCounter:
    """Fixed one-minute window: INCR + EXPIRE on a key per IP per window."""

    def __init__(self, redis) -> None:  # redis.asyncio.Redis
        self._redis = redis

    async def hit(self, key: str, window_seconds: int) -> int:
        async with self._redis.pipeline(transaction=True) as pipe:
            pipe.incr(key)
            pipe.expire(key, window_seconds, nx=True)
            count, _ = await pipe.execute()
        return int(count)


def _header(scope: Scope, name: bytes) -> str | None:
    for key, value in scope.get("headers", []):
        if key == name:
            return value.decode("latin-1")
    return None


class RateLimitMiddleware:
    def __init__(
        self,
        app: ASGIApp,
        *,
        counter: Counter | None,
        limit: int,
        trusted_proxies: list[Network],
        window_seconds: int = 60,
    ) -> None:
        self.app = app
        self.counter = counter
        self.limit = limit
        self.trusted = trusted_proxies
        self.window = window_seconds

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if (
            scope["type"] != "http"
            or self.counter is None
            or scope["path"].startswith(_EXEMPT_PREFIXES)
        ):
            await self.app(scope, receive, send)
            return

        client = scope.get("client")
        ip = resolve_client_ip(
            client[0] if client else None, _header(scope, b"x-forwarded-for"), self.trusted
        )
        now = time.time()
        window_start = int(now // self.window) * self.window
        reset_in = max(1, math.ceil(window_start + self.window - now))

        try:
            count = await self.counter.hit(f"ratelimit:{ip}:{window_start}", self.window)
        except Exception:
            # Fail open: Redis being down must not take the whole API down.
            logger.warning("rate limit: counter unavailable, request allowed", ip=ip)
            await self.app(scope, receive, send)
            return

        remaining = max(0, self.limit - count)
        limit_headers = [
            (b"x-ratelimit-limit", str(self.limit).encode()),
            (b"x-ratelimit-remaining", str(remaining).encode()),
            (b"x-ratelimit-reset", str(reset_in).encode()),
        ]

        if count > self.limit:
            request_id = _header(scope, b"x-request-id") or str(uuid.uuid4())
            body = json.dumps(
                {
                    "error": {
                        "code": "RATE_LIMITED",
                        "message": "Bạn gửi quá nhiều yêu cầu. Vui lòng thử lại sau ít phút.",
                        "details": None,
                        "request_id": request_id,
                    }
                }
            ).encode()
            await send(
                {
                    "type": "http.response.start",
                    "status": 429,
                    "headers": [
                        (b"content-type", b"application/json"),
                        (b"content-length", str(len(body)).encode()),
                        (b"retry-after", str(reset_in).encode()),
                        (b"x-request-id", request_id.encode()),
                        *limit_headers,
                    ],
                }
            )
            await send({"type": "http.response.body", "body": body})
            return

        async def send_with_headers(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                for key, value in limit_headers:
                    headers[key.decode()] = value.decode()
            await send(message)

        await self.app(scope, receive, send_with_headers)


# JSON API: nothing it returns should ever be rendered, framed or run.
_API_CSP = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
# Swagger UI at /docs loads its bundle from jsdelivr and runs an inline init script.
_DOCS_CSP = (
    "default-src 'none'; "
    "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; "
    "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; "
    "img-src 'self' data: https://fastapi.tiangolo.com; "
    "connect-src 'self'; frame-ancestors 'none'; base-uri 'none'"
)
_DOCS_PATHS = ("/docs", "/redoc")


class SecurityHeadersMiddleware:
    """What Helmet.js sets by default, adapted to a JSON API."""

    def __init__(self, app: ASGIApp, *, hsts: bool) -> None:
        self.app = app
        self.hsts = hsts

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        csp = _DOCS_CSP if scope["path"].startswith(_DOCS_PATHS) else _API_CSP

        async def send_with_headers(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                headers["Content-Security-Policy"] = csp
                headers["X-Content-Type-Options"] = "nosniff"
                headers["X-Frame-Options"] = "DENY"
                headers["Referrer-Policy"] = "no-referrer"
                headers["Cross-Origin-Opener-Policy"] = "same-origin"
                headers["Cross-Origin-Resource-Policy"] = "same-origin"
                headers["X-DNS-Prefetch-Control"] = "off"
                headers["X-Download-Options"] = "noopen"
                headers["X-Permitted-Cross-Domain-Policies"] = "none"
                headers["Origin-Agent-Cluster"] = "?1"
                if self.hsts:
                    headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
                if "x-powered-by" in headers:
                    del headers["x-powered-by"]
            await send(message)

        await self.app(scope, receive, send_with_headers)
