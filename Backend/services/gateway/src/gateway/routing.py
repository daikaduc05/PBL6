"""Which service owns a path (T08), and what a caller needs to reach it (T09).

Paths here are relative to /api/v1. Both tables are ordered: the first
matching rule wins, so a more specific path has to come before the prefix
that would otherwise swallow it (`/lessons/{id}/favorite` belongs to
learning, every other `/lessons...` to content).
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from enum import Enum

API_PREFIX = "/api/v1"

ADMIN = "ADMIN"
EDITOR = "EDITOR"

_ID = r"[^/]+"


def _rule(pattern: str) -> re.Pattern[str]:
    return re.compile(rf"^{pattern}/?$")


# --- T08: routing -----------------------------------------------------------

_ROUTES: list[tuple[re.Pattern[str], str]] = [
    # account
    (_rule(r"/auth(/.*)?"), "account"),
    (_rule(r"/users(/.*)?"), "account"),
    (_rule(r"/admin/users(/.*)?"), "account"),
    (_rule(r"/admin/editors(/.*)?"), "account"),
    (_rule(r"/admin/audit-logs(/.*)?"), "account"),
    # learning — before content's /lessons prefix
    (_rule(rf"/lessons/{_ID}/(comments|favorite)(/.*)?"), "learning"),
    (_rule(r"/quizzes(/.*)?"), "learning"),
    (_rule(r"/learning(/.*)?"), "learning"),
    (_rule(r"/me(/.*)?"), "learning"),
    (_rule(r"/comments(/.*)?"), "learning"),
    # content
    (_rule(r"/categories(/.*)?"), "content"),
    (_rule(r"/lessons(/.*)?"), "content"),
    (_rule(r"/media(/.*)?"), "content"),
    # payment
    (_rule(r"/payments(/.*)?"), "payment"),
    # notification
    (_rule(r"/notifications(/.*)?"), "notification"),
]

# Endpoints that a service protects only with the internal secret, because
# they exist for service-to-service calls. The gateway attaches that secret
# to every request it forwards, so these must never be routed from outside.
_BLOCKED: list[re.Pattern[str]] = [
    _rule(r"/learning/last-activity"),
]


# The study coach waits on an AI model, which may think for a while before its
# first word.
_SLOW = _rule(r"/me/assistant/chat")
SLOW_TIMEOUT_SECONDS = 60.0


def timeout_for(path: str) -> float | None:
    """Upstream timeout for a path, or None for the default."""
    return SLOW_TIMEOUT_SECONDS if _SLOW.match(path) else None


def resolve_service(path: str) -> str | None:
    """Service name for a path relative to /api/v1, or None if no service
    serves it from outside (unknown or internal-only)."""
    if any(p.match(path) for p in _BLOCKED):
        return None
    for pattern, service in _ROUTES:
        if pattern.match(path):
            return service
    return None


# --- T09: access pre-check --------------------------------------------------


class Access(Enum):
    PUBLIC = "public"
    AUTHENTICATED = "authenticated"


@dataclass(frozen=True)
class Requirement:
    """`roles` empty = any logged-in user (or anyone, when access is PUBLIC)."""

    access: Access
    roles: frozenset[str] = frozenset()


PUBLIC = Requirement(Access.PUBLIC)
LOGGED_IN = Requirement(Access.AUTHENTICATED)
STAFF = Requirement(Access.AUTHENTICATED, frozenset({ADMIN, EDITOR}))
ADMIN_ONLY = Requirement(Access.AUTHENTICATED, frozenset({ADMIN}))

_WRITE = {"POST", "PUT", "PATCH", "DELETE"}
_ANY = {"GET", "HEAD", "OPTIONS"} | _WRITE

# Mirrors each service's own require_role / get_current_user, so a request
# that is bound to be refused is refused here without a round trip. The
# services still check for themselves — this is a pre-check, not the only one.
_POLICIES: list[tuple[set[str], re.Pattern[str], Requirement]] = [
    # account
    (_ANY, _rule(r"/auth(/.*)?"), PUBLIC),
    (_ANY, _rule(r"/users/me(/.*)?"), LOGGED_IN),
    (_ANY, _rule(r"/admin/users(/.*)?"), ADMIN_ONLY),
    (_ANY, _rule(r"/admin/editors(/.*)?"), ADMIN_ONLY),
    (_ANY, _rule(r"/admin/audit-logs(/.*)?"), ADMIN_ONLY),
    # gateway's own aggregate (T11)
    (_ANY, _rule(r"/admin/stats"), STAFF),
    # content — moderation
    ({"POST"}, _rule(rf"/lessons/{_ID}/(approve|reject)"), ADMIN_ONLY),
    ({"POST"}, _rule(rf"/lessons/{_ID}/submit"), STAFF),
    # learning
    (_ANY, _rule(rf"/lessons/{_ID}/favorite"), LOGGED_IN),
    (_WRITE, _rule(rf"/lessons/{_ID}/comments"), LOGGED_IN),
    (_WRITE, _rule(r"/comments(/.*)?"), LOGGED_IN),
    ({"POST"}, _rule(r"/quizzes"), STAFF),
    (_ANY, _rule(r"/quizzes/.+"), LOGGED_IN),
    (_ANY, _rule(r"/me(/.*)?"), LOGGED_IN),
    (_ANY, _rule(r"/learning/me(/.*)?"), LOGGED_IN),
    # content — authoring
    (_WRITE, _rule(r"/categories(/.*)?"), STAFF),
    (_WRITE, _rule(r"/lessons(/.*)?"), STAFF),
    (_WRITE, _rule(r"/media(/.*)?"), STAFF),
    # payment — SePay calls the webhook itself and signs it with HMAC
    ({"POST"}, _rule(r"/payments/webhook(/.*)?"), PUBLIC),
    (_ANY, _rule(r"/payments(/.*)?"), LOGGED_IN),
    # notification
    (_ANY, _rule(r"/notifications(/.*)?"), LOGGED_IN),
]


def requirement_for(method: str, path: str) -> Requirement:
    method = method.upper()
    for methods, pattern, requirement in _POLICIES:
        if method in methods and pattern.match(path):
            return requirement
    # Reads of the public catalogue (categories, lessons, media, comments).
    # Services that personalise them (VIP body masking) still get the user
    # context whenever a valid token was sent.
    return PUBLIC
