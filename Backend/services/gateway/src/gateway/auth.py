"""JWT verification (T09) — the one place in the system that does it.

Account issues the tokens (pbl6_common.security.create_access_token); the
gateway verifies them and turns the claims into the X-User-* headers that
every service's `get_current_user` reads.
"""

from __future__ import annotations

from dataclasses import dataclass

from pbl6_common.errors import ForbiddenError, UnauthorizedError
from pbl6_common.security import InvalidTokenError, decode_token

from gateway.routing import Access, Requirement


@dataclass(frozen=True)
class GatewayUser:
    user_id: str
    roles: tuple[str, ...]
    tier: str

    def headers(self) -> dict[str, str]:
        return {
            "X-User-Id": self.user_id,
            "X-User-Roles": ",".join(self.roles),
            "X-User-Tier": self.tier,
        }


def bearer_token(authorization: str | None) -> str | None:
    if not authorization:
        return None
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        return None
    return token.strip()


def authenticate(authorization: str | None, *, secret: str, algorithm: str) -> GatewayUser | None:
    """None when no token was sent. A token that was sent but does not
    verify is a 401 — never silently downgraded to an anonymous request."""
    token = bearer_token(authorization)
    if token is None:
        return None
    try:
        claims = decode_token(token, secret=secret, algorithm=algorithm, expected_type="access")
    except InvalidTokenError as exc:
        raise UnauthorizedError("Phiên đăng nhập không hợp lệ hoặc đã hết hạn.") from exc

    subject = claims.get("sub")
    if not isinstance(subject, str) or not subject:
        raise UnauthorizedError("Phiên đăng nhập không hợp lệ hoặc đã hết hạn.")
    raw_roles = claims.get("roles")
    roles = tuple(str(r) for r in raw_roles) if isinstance(raw_roles, list) else ()
    tier = claims.get("tier")
    return GatewayUser(
        user_id=subject,
        roles=roles,
        tier=tier if isinstance(tier, str) and tier else "normal",
    )


def enforce(requirement: Requirement, user: GatewayUser | None) -> None:
    if requirement.access is Access.PUBLIC:
        return
    if user is None:
        raise UnauthorizedError("Yêu cầu đăng nhập.")
    if requirement.roles and not requirement.roles & {r.upper() for r in user.roles}:
        raise ForbiddenError("Quyền truy cập bị từ chối.")
