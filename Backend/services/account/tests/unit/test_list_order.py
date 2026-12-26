"""Admin lists must come back in a total order.

Rows created in the same instant (seed scripts, a batch of audit entries) tie
on created_at. Sorted by that alone, Postgres may put one row on two offset
pages and skip another."""

from typing import Any

from account.repositories.audit_log_repository import AuditLogRepository
from account.repositories.user_repository import UserRepository


class _Rows:
    def scalars(self) -> "_Rows":
        return self

    def all(self) -> list[Any]:
        return []


class _CapturingSession:
    def __init__(self) -> None:
        self.statements: list[Any] = []

    async def scalar(self, statement: Any) -> int:
        return 0

    async def execute(self, statement: Any) -> _Rows:
        self.statements.append(statement)
        return _Rows()

    async def scalars(self, statement: Any) -> _Rows:
        self.statements.append(statement)
        return _Rows()


async def test_user_list_breaks_created_at_ties_by_id() -> None:
    session = _CapturingSession()

    await UserRepository(session).list_by_role(role="CUSTOMER", page=2, size=20)  # type: ignore[arg-type]

    assert "users.created_at DESC, account.users.id DESC" in str(session.statements[0])


async def test_audit_log_list_breaks_created_at_ties_by_id() -> None:
    session = _CapturingSession()

    await AuditLogRepository(session).list(page=2, size=20)  # type: ignore[arg-type]

    assert "audit_logs.created_at DESC, account.audit_logs.id DESC" in str(session.statements[0])
