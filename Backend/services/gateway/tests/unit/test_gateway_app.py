import os

# gateway.main builds a default app at import time, which needs a JWT secret.
os.environ.setdefault("JWT_SECRET", "test-secret-not-used-anywhere-real")

import httpx  # noqa: E402
import pytest  # noqa: E402
from gateway.config import GatewaySettings  # noqa: E402
from gateway.main import create_app  # noqa: E402
from pbl6_common.security import create_access_token, create_refresh_token  # noqa: E402

SECRET = "unit-test-jwt-secret-0123456789abcdef"
INTERNAL = "unit-test-internal-secret"


def make_settings(**overrides) -> GatewaySettings:
    values = {
        "env": "test",
        "jwt_secret": SECRET,
        "internal_api_secret": INTERNAL,
        "account_service_url": "http://account",
        "content_service_url": "http://content",
        "learning_service_url": "http://learning",
        "payment_service_url": "http://payment",
        "notification_service_url": "http://notification",
        "rate_limit_enabled": False,
        **overrides,
    }
    return GatewaySettings(**values)


def token(roles=("CUSTOMER",), tier="normal", secret=SECRET) -> str:
    return create_access_token(
        subject="user-1", roles=list(roles), tier=tier, secret=secret, algorithm="HS256", minutes=5
    )


class Recorder:
    """Fake upstream: records each request and answers with a handler."""

    def __init__(self, handler=None):
        self.requests: list[httpx.Request] = []
        self.handler = handler or (lambda req: httpx.Response(200, json={"ok": True}))

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        return self.handler(request)


class MemoryCounter:
    def __init__(self):
        self.counts: dict[str, int] = {}

    async def hit(self, key: str, window_seconds: int) -> int:
        self.counts[key] = self.counts.get(key, 0) + 1
        return self.counts[key]


class MemoryDenylist:
    """Stands in for account's LockedUserDenylist (Redis)."""

    def __init__(self):
        self.users: set[str] = set()
        self.broken = False

    async def add(self, user_id: str, *, ttl_seconds: int) -> None:
        self.users.add(user_id)

    async def remove(self, user_id: str) -> None:
        self.users.discard(user_id)

    async def contains(self, user_id: str) -> bool:
        if self.broken:
            raise ConnectionError("redis down")
        return user_id in self.users


@pytest.fixture(autouse=True)
def locked_users(monkeypatch):
    """Every app built in these tests reads locked users from memory, not Redis."""
    denylist = MemoryDenylist()
    monkeypatch.setattr("gateway.main.LockedUserDenylist", lambda _redis: denylist)
    return denylist


@pytest.fixture
def upstream():
    return Recorder()


def client_for(app) -> httpx.AsyncClient:
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://gw")


async def call(app, method, path, **kwargs) -> httpx.Response:
    async with app.router.lifespan_context(app):
        async with client_for(app) as client:
            return await client.request(method, path, **kwargs)


# --- routing + identity -----------------------------------------------------


async def test_forwards_to_owning_service_with_user_context(upstream):
    app = create_app(make_settings(), transport=httpx.MockTransport(upstream))
    res = await call(
        app,
        "GET",
        "/api/v1/lessons/abc/favorite?x=1",
        headers={"Authorization": f"Bearer {token(tier='vip')}"},
    )
    assert res.status_code == 200
    sent = upstream.requests[0]
    assert str(sent.url) == "http://learning/api/v1/lessons/abc/favorite?x=1"
    assert sent.headers["x-user-id"] == "user-1"
    assert sent.headers["x-user-roles"] == "CUSTOMER"
    assert sent.headers["x-user-tier"] == "vip"
    assert sent.headers["x-internal-secret"] == INTERNAL
    assert "authorization" not in sent.headers
    assert sent.headers["x-request-id"]


async def test_client_supplied_identity_headers_are_dropped(upstream):
    app = create_app(make_settings(), transport=httpx.MockTransport(upstream))
    await call(
        app,
        "GET",
        "/api/v1/lessons",
        headers={
            "X-User-Id": "attacker",
            "X-User-Roles": "ADMIN",
            "X-Internal-Secret": "guess",
        },
    )
    sent = upstream.requests[0]
    assert "x-user-id" not in sent.headers
    assert "x-user-roles" not in sent.headers
    assert sent.headers["x-internal-secret"] == INTERNAL


async def test_body_and_method_are_forwarded(upstream):
    app = create_app(make_settings(), transport=httpx.MockTransport(upstream))
    await call(app, "POST", "/api/v1/auth/login", json={"email": "a@b.c", "password": "x"})
    sent = upstream.requests[0]
    assert sent.method == "POST"
    assert str(sent.url) == "http://account/api/v1/auth/login"
    assert sent.content == b'{"email":"a@b.c","password":"x"}'


async def test_upstream_status_and_body_pass_through():
    upstream = Recorder(
        lambda req: httpx.Response(409, json={"error": {"code": "CONFLICT", "message": "dup"}})
    )
    app = create_app(make_settings(), transport=httpx.MockTransport(upstream))
    res = await call(app, "POST", "/api/v1/auth/register", json={})
    assert res.status_code == 409
    assert res.json()["error"]["code"] == "CONFLICT"


async def test_unknown_path_is_404(upstream):
    app = create_app(make_settings(), transport=httpx.MockTransport(upstream))
    res = await call(app, "GET", "/api/v1/learning/last-activity")
    assert res.status_code == 404
    assert res.json()["error"]["code"] == "NOT_FOUND"
    assert upstream.requests == []


# --- T09 auth pre-check -------------------------------------------------------


async def test_protected_route_without_token_is_401(upstream):
    app = create_app(make_settings(), transport=httpx.MockTransport(upstream))
    res = await call(app, "GET", "/api/v1/users/me")
    assert res.status_code == 401
    assert upstream.requests == []


async def test_invalid_token_is_401_even_on_public_route(upstream):
    app = create_app(make_settings(), transport=httpx.MockTransport(upstream))
    bad = token(secret="some-other-secret-0123456789abcdef")
    res = await call(app, "GET", "/api/v1/lessons", headers={"Authorization": f"Bearer {bad}"})
    assert res.status_code == 401


async def test_refresh_token_is_not_accepted_as_access(upstream):
    app = create_app(make_settings(), transport=httpx.MockTransport(upstream))
    refresh = create_refresh_token(subject="user-1", secret=SECRET, algorithm="HS256", days=1)
    res = await call(app, "GET", "/api/v1/users/me", headers={"Authorization": f"Bearer {refresh}"})
    assert res.status_code == 401


async def test_stale_token_does_not_block_login(upstream):
    app = create_app(make_settings(), transport=httpx.MockTransport(upstream))
    res = await call(
        app, "POST", "/api/v1/auth/login", json={}, headers={"Authorization": "Bearer junk"}
    )
    assert res.status_code == 200
    assert "x-user-id" not in upstream.requests[0].headers


async def test_customer_cannot_reach_admin_routes(upstream):
    app = create_app(make_settings(), transport=httpx.MockTransport(upstream))
    res = await call(
        app, "GET", "/api/v1/admin/users", headers={"Authorization": f"Bearer {token()}"}
    )
    assert res.status_code == 403
    assert upstream.requests == []


async def test_editor_cannot_approve_but_can_submit(upstream):
    app = create_app(make_settings(), transport=httpx.MockTransport(upstream))
    auth = {"Authorization": f"Bearer {token(roles=('EDITOR',))}"}
    assert (await call(app, "POST", "/api/v1/lessons/1/approve", headers=auth)).status_code == 403
    assert (await call(app, "POST", "/api/v1/lessons/1/submit", headers=auth)).status_code == 200


async def test_webhook_is_public(upstream):
    app = create_app(make_settings(), transport=httpx.MockTransport(upstream))
    res = await call(
        app,
        "POST",
        "/api/v1/payments/webhook/sepay",
        content=b'{"id":1}',
        headers={"x-sepay-signature": "sig", "content-type": "application/json"},
    )
    assert res.status_code == 200
    sent = upstream.requests[0]
    assert sent.headers["x-sepay-signature"] == "sig"
    assert sent.content == b'{"id":1}'


# --- T08 upstream failures ----------------------------------------------------


async def test_upstream_down_is_503():
    def boom(req):
        raise httpx.ConnectError("refused")

    app = create_app(make_settings(), transport=httpx.MockTransport(boom))
    res = await call(app, "GET", "/api/v1/categories")
    assert res.status_code == 503
    assert res.json()["error"]["code"] == "SERVICE_UNAVAILABLE"


async def test_upstream_timeout_is_504():
    def slow(req):
        raise httpx.ReadTimeout("slow")

    app = create_app(make_settings(), transport=httpx.MockTransport(slow))
    res = await call(app, "GET", "/api/v1/categories")
    assert res.status_code == 504
    assert res.json()["error"]["code"] == "GATEWAY_TIMEOUT"


# --- T10 rate limit + headers -------------------------------------------------


async def test_rate_limit_returns_429_after_limit(upstream):
    app = create_app(
        make_settings(rate_limit_enabled=True, rate_limit_per_minute=2),
        transport=httpx.MockTransport(upstream),
        counter=MemoryCounter(),
    )
    async with app.router.lifespan_context(app):
        async with client_for(app) as client:
            codes = [(await client.get("/api/v1/categories")).status_code for _ in range(3)]
            limited = await client.get("/api/v1/categories")
    assert codes == [200, 200, 429]
    assert limited.json()["error"]["code"] == "RATE_LIMITED"
    assert "retry-after" in limited.headers
    assert limited.headers["x-content-type-options"] == "nosniff"


async def test_rate_limit_is_per_forwarded_client(upstream):
    counter = MemoryCounter()
    app = create_app(
        make_settings(rate_limit_enabled=True, rate_limit_per_minute=1),
        transport=httpx.MockTransport(upstream),
        counter=counter,
    )
    async with app.router.lifespan_context(app):
        async with client_for(app) as client:
            # ASGITransport's peer is 127.0.0.1, a trusted proxy (the BFF).
            a = await client.get("/api/v1/categories", headers={"X-Forwarded-For": "198.51.100.1"})
            b = await client.get("/api/v1/categories", headers={"X-Forwarded-For": "198.51.100.2"})
    assert (a.status_code, b.status_code) == (200, 200)


async def test_rate_limit_fails_open_when_counter_breaks(upstream):
    class Broken:
        async def hit(self, key, window_seconds):
            raise ConnectionError("redis down")

    app = create_app(
        make_settings(rate_limit_enabled=True),
        transport=httpx.MockTransport(upstream),
        counter=Broken(),
    )
    res = await call(app, "GET", "/api/v1/categories")
    assert res.status_code == 200


async def test_security_headers_present(upstream):
    app = create_app(make_settings(), transport=httpx.MockTransport(upstream))
    res = await call(app, "GET", "/api/v1/categories")
    assert res.headers["content-security-policy"].startswith("default-src 'none'")
    assert res.headers["x-frame-options"] == "DENY"
    assert res.headers["referrer-policy"] == "no-referrer"
    assert "strict-transport-security" not in res.headers  # only in production


# --- T11 stats + health -------------------------------------------------------


def stats_upstream(req: httpx.Request) -> httpx.Response:
    path = req.url.path
    page = int(req.url.params.get("page", "1"))
    if path == "/api/v1/lessons":
        lessons = (
            [{"status": "PUBLISHED", "access": "vip"}] * 100
            if page == 1
            else [
                {"status": "DRAFT", "access": "public"},
                {"status": "PENDING", "access": "public"},
            ]
        )
        return httpx.Response(200, json={"items": lessons, "total": len(lessons)})
    if path == "/api/v1/categories":
        return httpx.Response(200, json=[{"id": 1, "children": [{"id": 2, "children": []}]}])
    if path == "/api/v1/admin/users":
        return httpx.Response(
            200,
            json={
                "items": [
                    {"is_vip": True, "status": "ACTIVE"},
                    {"is_vip": False, "status": "LOCKED"},
                ],
                "total": 2,
            },
        )
    if path == "/api/v1/admin/editors":
        return httpx.Response(503)
    return httpx.Response(404)


async def test_admin_stats_fans_out_and_tolerates_a_failing_section():
    upstream = Recorder(stats_upstream)
    app = create_app(make_settings(), transport=httpx.MockTransport(upstream))
    res = await call(
        app, "GET", "/api/v1/admin/stats", headers={"Authorization": f"Bearer {token(('ADMIN',))}"}
    )
    assert res.status_code == 200
    body = res.json()
    assert body["lessons"] == {
        "total": 102,
        "published": 100,
        "pending": 1,
        "draft": 1,
        "rejected": 0,
        "vip": 100,
    }
    assert body["categories"] == {"total": 2}
    assert body["students"] == {"total": 2, "vip": 1, "locked": 1}
    assert body["editors"] == {"total": 0}
    assert body["unavailable"] == ["editors"]
    assert all(r.headers["x-internal-secret"] == INTERNAL for r in upstream.requests)


async def test_admin_stats_for_editor_skips_account():
    upstream = Recorder(stats_upstream)
    app = create_app(make_settings(), transport=httpx.MockTransport(upstream))
    res = await call(
        app, "GET", "/api/v1/admin/stats", headers={"Authorization": f"Bearer {token(('EDITOR',))}"}
    )
    assert res.status_code == 200
    assert res.json()["students"]["total"] == 0
    assert not any(r.url.host == "account" for r in upstream.requests)


async def test_admin_stats_forbidden_for_customer(upstream):
    app = create_app(make_settings(), transport=httpx.MockTransport(upstream))
    res = await call(
        app, "GET", "/api/v1/admin/stats", headers={"Authorization": f"Bearer {token()}"}
    )
    assert res.status_code == 403


async def test_health_ready_reports_each_service():
    def health(req):
        return httpx.Response(503 if req.url.host == "payment" else 200, json={"status": "ok"})

    app = create_app(make_settings(), transport=httpx.MockTransport(health))
    res = await call(app, "GET", "/health/ready")
    assert res.status_code == 503
    services = res.json()["services"]
    assert services["payment"] == "http 503"
    assert services["account"] == "ok"


def test_production_refuses_placeholder_secrets():
    with pytest.raises(RuntimeError):
        create_app(
            make_settings(env="production", internal_api_secret="pbl6-internal-gateway-secret")
        )
    with pytest.raises(RuntimeError):
        create_app(
            make_settings(env="production", jwt_secret="change-me-to-a-random-32-byte-string")
        )


# --- locked users -------------------------------------------------------------


async def test_token_of_locked_user_is_refused(upstream, locked_users):
    locked_users.users.add("user-1")
    app = create_app(make_settings(), transport=httpx.MockTransport(upstream))
    resp = await call(
        app, "GET", "/api/v1/users/me", headers={"Authorization": f"Bearer {token()}"}
    )
    assert resp.status_code == 401
    assert upstream.requests == []


async def test_locked_user_is_refused_on_admin_stats(upstream, locked_users):
    locked_users.users.add("user-1")
    app = create_app(make_settings(), transport=httpx.MockTransport(upstream))
    resp = await call(
        app, "GET", "/api/v1/admin/stats", headers={"Authorization": f"Bearer {token(('ADMIN',))}"}
    )
    assert resp.status_code == 401


async def test_other_users_are_not_affected(upstream, locked_users):
    locked_users.users.add("someone-else")
    app = create_app(make_settings(), transport=httpx.MockTransport(upstream))
    resp = await call(
        app, "GET", "/api/v1/users/me", headers={"Authorization": f"Bearer {token()}"}
    )
    assert resp.status_code == 200


async def test_locked_user_can_still_reach_login(upstream, locked_users):
    locked_users.users.add("user-1")
    app = create_app(make_settings(), transport=httpx.MockTransport(upstream))
    resp = await call(
        app,
        "POST",
        "/api/v1/auth/login",
        json={"email": "a@b.c", "password": "x"},
        headers={"Authorization": f"Bearer {token()}"},
    )
    assert resp.status_code == 200  # account itself answers for the LOCKED status


async def test_denylist_outage_lets_requests_through(upstream, locked_users):
    locked_users.broken = True
    app = create_app(make_settings(), transport=httpx.MockTransport(upstream))
    resp = await call(
        app, "GET", "/api/v1/users/me", headers={"Authorization": f"Bearer {token()}"}
    )
    assert resp.status_code == 200


class ChunkStream(httpx.AsyncByteStream):
    def __init__(self, chunks, error=None):
        self.chunks, self.error, self.closed = chunks, error, False

    async def __aiter__(self):
        for chunk in self.chunks:
            yield chunk
        if self.error:
            raise self.error

    async def aclose(self):
        self.closed = True


@pytest.mark.parametrize("error", [None, httpx.ReadError("cut")])
async def test_event_stream_is_relayed_and_closed(error):
    stream = ChunkStream([b"data: 1\n\n", b"data: 2\n\n"], error)
    upstream = Recorder(
        lambda req: httpx.Response(
            200, headers={"content-type": "text/event-stream; charset=utf-8"}, stream=stream
        )
    )
    app = create_app(make_settings(), transport=httpx.MockTransport(upstream))
    async with app.router.lifespan_context(app):
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://gw"
        ) as client:
            res = await client.post(
                "/api/v1/me/assistant/chat",
                json={},
                headers={"Authorization": f"Bearer {token(tier='vip')}"},
            )
    assert res.content == b"data: 1\n\ndata: 2\n\n"
    assert stream.closed
    # The AI may think longer than the default upstream timeout.
    assert upstream.requests[0].extensions["timeout"]["read"] == 60.0
