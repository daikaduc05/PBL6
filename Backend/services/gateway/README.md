# API Gateway (M1)

The single entry point in front of the five services. Nothing outside the
Docker network talks to a service directly — the Next.js app calls the
gateway, and the gateway calls the service.

```
browser ─cookie─> Next.js (BFF) ─Bearer─> gateway :8000 ─X-User-* + X-Internal-Secret─> service
mobile  ─Bearer─> Next.js (BFF) ────────┘
SePay webhook ──> Next.js /api/payments/webhook/sepay ──> gateway ──> payment
```

| Task | What | Where |
|---|---|---|
| T08 | Route `/api/v1/*` to the owning service; 8 s timeout; 503/504 in the shared error envelope | `routing.py`, `proxy.py` |
| T09 | Verify the access JWT once; forward `X-User-Id/Roles/Tier`, `X-Request-Id`, `X-Internal-Secret`; role pre-check | `auth.py`, `routing.py` (`_POLICIES`) |
| T10 | 100 req/min/IP (Redis, fixed window, fails open); Helmet-style headers + CSP; HSTS in production | `middleware.py`, `client_ip.py` |
| T11 | `GET /api/v1/admin/stats` — fan-out to content + account, merged, per-section degradation | `stats.py` |
| T07 | `GET /health/ready` aggregates every service's `/health` | `main.py` |

## Rules worth knowing

- **Identity headers are gateway-owned.** `Authorization`, `X-User-*`,
  `X-Internal-Secret`, `X-Request-Id` and `X-Forwarded-For` sent by a client
  are dropped and set by the gateway.
- **A bad token is a 401, never "anonymous".** Missing token → anonymous;
  invalid/expired/refresh token → 401. Exception: `/auth/*`, so a stale
  token never blocks logging in again.
- **Internal-only endpoints are not routable.** The gateway attaches the
  internal secret to everything, so an endpoint protected only by that
  secret (`/api/v1/learning/last-activity`) is listed in `_BLOCKED`. Add any
  new one there. `/internal/*` is outside `/api/v1` and never routed.
- **New endpoint?** Add its path to `_ROUTES` if the prefix is new, and a
  rule to `_POLICIES` if it needs a login or a role. The service must still
  check for itself — the gateway check is a pre-check.
- **Client IP** for rate limiting comes from `X-Forwarded-For` only when the
  peer is in `TRUSTED_PROXIES` (Docker/private ranges by default). The BFF
  forwards Cloudflare's `CF-Connecting-IP`.

## Run locally

```bash
cd Backend/services/gateway
cp .env.example .env          # JWT_SECRET must equal account's
uv run uvicorn gateway.main:app --port 8000 --reload
```

`start_all.sh` at the repo root starts it together with the other services.
Swagger UI: http://localhost:8000/docs (disabled when `ENV=production`).

## Test

```bash
cd Backend && uv run pytest services/gateway -q
```
