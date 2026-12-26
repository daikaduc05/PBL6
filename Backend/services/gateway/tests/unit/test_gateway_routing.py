import pytest
from gateway.routing import ADMIN_ONLY, LOGGED_IN, PUBLIC, STAFF, requirement_for, resolve_service


@pytest.mark.parametrize(
    ("path", "service"),
    [
        ("/auth/login", "account"),
        ("/users/me", "account"),
        ("/users/me/change-password", "account"),
        ("/admin/users", "account"),
        ("/admin/users/123/vip", "account"),
        ("/admin/editors/9/status", "account"),
        ("/admin/audit-logs", "account"),
        ("/categories", "content"),
        ("/categories/abc", "content"),
        ("/lessons", "content"),
        ("/lessons/abc", "content"),
        ("/lessons/abc/approve", "content"),
        ("/media/lessons/abc", "content"),
        ("/media/presigned-url", "content"),
        ("/lessons/abc/favorite", "learning"),
        ("/lessons/abc/comments", "learning"),
        ("/comments/1", "learning"),
        ("/quizzes/lesson/abc", "learning"),
        ("/quizzes/1/submit", "learning"),
        ("/me/favorites", "learning"),
        ("/learning/me/attempts", "learning"),
        ("/payments/checkout", "payment"),
        ("/payments/webhook/sepay", "payment"),
        ("/notifications", "notification"),
        ("/notifications/1/read", "notification"),
        ("/notifications/settings", "notification"),
    ],
)
def test_resolve_service(path, service):
    assert resolve_service(path) == service


@pytest.mark.parametrize(
    "path",
    [
        "/learning/last-activity",  # internal-secret-only endpoint
        "/internal/account/users/1",
        "/unknown",
        "/admin/stats",  # served by the gateway itself, never proxied
        "/usersx",
    ],
)
def test_unroutable_paths(path):
    assert resolve_service(path) is None


@pytest.mark.parametrize(
    ("method", "path", "requirement"),
    [
        ("POST", "/auth/login", PUBLIC),
        ("GET", "/categories", PUBLIC),
        ("GET", "/lessons", PUBLIC),
        ("GET", "/lessons/abc", PUBLIC),
        ("GET", "/lessons/abc/comments", PUBLIC),
        ("GET", "/media/lessons/abc", PUBLIC),
        ("POST", "/payments/webhook/sepay", PUBLIC),
        ("GET", "/users/me", LOGGED_IN),
        ("POST", "/lessons/abc/comments", LOGGED_IN),
        ("GET", "/lessons/abc/favorite", LOGGED_IN),
        ("GET", "/quizzes/lesson/abc", LOGGED_IN),
        ("POST", "/quizzes/1/submit", LOGGED_IN),
        ("POST", "/payments/checkout", LOGGED_IN),
        ("GET", "/notifications", LOGGED_IN),
        ("GET", "/me/attempts", LOGGED_IN),
        ("POST", "/lessons", STAFF),
        ("PUT", "/lessons/abc", STAFF),
        ("POST", "/lessons/abc/submit", STAFF),
        ("DELETE", "/categories/abc", STAFF),
        ("POST", "/quizzes", STAFF),
        ("POST", "/media/presigned-url", STAFF),
        ("GET", "/admin/stats", STAFF),
        ("POST", "/lessons/abc/approve", ADMIN_ONLY),
        ("POST", "/lessons/abc/reject", ADMIN_ONLY),
        ("GET", "/admin/users", ADMIN_ONLY),
        ("PATCH", "/admin/editors/1/status", ADMIN_ONLY),
        ("GET", "/admin/audit-logs", ADMIN_ONLY),
    ],
)
def test_requirement_for(method, path, requirement):
    assert requirement_for(method, path) == requirement
