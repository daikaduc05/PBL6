"""Forward one request to its service (T08) and hand back the response."""

from __future__ import annotations

from collections.abc import AsyncIterator

import httpx
import structlog
from fastapi import Request
from fastapi.responses import Response, StreamingResponse
from pbl6_common.errors import AppError

from gateway.auth import GatewayUser

logger = structlog.get_logger(__name__)

# RFC 9110 §7.6.1 hop-by-hop headers, plus ones httpx recomputes.
_HOP_BY_HOP = {
    "connection",
    "keep-alive",
    "proxy-authenticate",
    "proxy-authorization",
    "te",
    "trailer",
    "transfer-encoding",
    "upgrade",
    "host",
    "content-length",
}

# Identity and trust headers only the gateway may set. Anything a client
# sends under these names is dropped before the request is forwarded.
_GATEWAY_OWNED = {
    "authorization",
    "x-user-id",
    "x-user-roles",
    "x-user-tier",
    "x-internal-secret",
    "x-request-id",
    "x-forwarded-for",
}

# httpx has already decoded the body, so its encoding/length no longer apply.
_RESPONSE_DROP = _HOP_BY_HOP | {"content-encoding", "server", "x-request-id"}


class GatewayTimeoutError(AppError):
    status_code = 504
    code = "GATEWAY_TIMEOUT"


class ServiceUnavailableError(AppError):
    status_code = 503
    code = "SERVICE_UNAVAILABLE"


def upstream_headers(
    request: Request,
    *,
    user: GatewayUser | None,
    internal_secret: str,
    request_id: str,
    client_ip: str,
) -> dict[str, str]:
    headers = {
        k: v
        for k, v in request.headers.items()
        if k.lower() not in _HOP_BY_HOP and k.lower() not in _GATEWAY_OWNED
    }
    headers["X-Internal-Secret"] = internal_secret
    headers["X-Request-Id"] = request_id
    headers["X-Forwarded-For"] = client_ip
    if user is not None:
        headers.update(user.headers())
    return headers


async def forward(
    client: httpx.AsyncClient,
    request: Request,
    *,
    service: str,
    base_url: str,
    headers: dict[str, str],
    timeout: float | None = None,
) -> Response:
    """`timeout` replaces the client's default for slow endpoints. A
    text/event-stream response is passed on as it arrives, anything else
    once it is complete."""
    url = f"{base_url}{request.url.path}"
    body = await request.body()
    try:
        upstream = await client.send(
            client.build_request(
                request.method,
                url,
                params=list(request.query_params.multi_items()),
                content=body or None,
                headers=headers,
                timeout=timeout if timeout is not None else httpx.USE_CLIENT_DEFAULT,
            ),
            stream=True,
        )
        is_event_stream = upstream.headers.get("content-type", "").startswith("text/event-stream")
        if not is_event_stream:
            try:
                await upstream.aread()
            finally:
                await upstream.aclose()
    except httpx.TimeoutException as exc:
        logger.warning("upstream timeout", service=service, path=request.url.path)
        raise GatewayTimeoutError(
            "Dịch vụ phản hồi quá thời gian quy định. Vui lòng thử lại sau."
        ) from exc
    except httpx.TransportError as exc:
        logger.warning("upstream unreachable", service=service, path=request.url.path)
        raise ServiceUnavailableError(
            "Không thể kết nối tới dịch vụ xử lý. Vui lòng thử lại sau."
        ) from exc

    response_headers = {
        k: v for k, v in upstream.headers.items() if k.lower() not in _RESPONSE_DROP
    }
    if is_event_stream:
        return StreamingResponse(
            _relay(upstream, service),
            status_code=upstream.status_code,
            headers=response_headers,
        )
    return Response(
        content=upstream.content,
        status_code=upstream.status_code,
        headers=response_headers,
    )


async def _relay(upstream: httpx.Response, service: str) -> AsyncIterator[bytes]:
    try:
        async for chunk in upstream.aiter_bytes():
            yield chunk
    except httpx.HTTPError:
        # Headers are long gone, so the status cannot change any more. The
        # client sees a stream without its closing event.
        logger.warning("upstream stream broke", service=service)
    finally:
        # Also runs when the client leaves, so the service stops working on
        # an answer nobody will read.
        await upstream.aclose()
