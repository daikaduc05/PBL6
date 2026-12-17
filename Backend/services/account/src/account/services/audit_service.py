"""Records admin actions in the audit log (WHO / WHAT / WHEN / RESULT).

`run()` wraps one admin action:
- success: the SUCCESS row is written in the same database transaction as
  the action itself, so the log and the change commit (or roll back) together;
- business failure (AppError, e.g. user not found): the request's transaction
  rolls back, so the FAILED row is written through a separate session that
  commits on its own — a refused attempt is still on record.
"""

from __future__ import annotations

import logging
import uuid
from collections.abc import Awaitable, Callable
from typing import Any, Protocol, TypeVar

from pbl6_common.errors import AppError
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from account.repositories.audit_log_repository import AuditLogRepository

logger = logging.getLogger(__name__)

T = TypeVar("T")


class AuditRepositoryProtocol(Protocol):
    async def add(
        self,
        *,
        actor_id: uuid.UUID,
        action: str,
        target_type: str,
        target_id: str | None,
        details: dict[str, Any] | None,
        result: str,
        request_id: str | None,
    ) -> Any: ...


FailureWriter = Callable[[dict[str, Any]], Awaitable[None]]


def separate_session_writer(
    session_factory: async_sessionmaker[AsyncSession],
) -> FailureWriter:
    async def write(fields: dict[str, Any]) -> None:
        async with session_factory() as session:
            await AuditLogRepository(session).add(**fields)
            await session.commit()

    return write


class AuditService:
    def __init__(
        self,
        repo: AuditRepositoryProtocol,
        write_failure: FailureWriter,
        *,
        request_id: str | None = None,
    ):
        self._repo = repo
        self._write_failure = write_failure
        self._request_id = request_id

    async def run(
        self,
        *,
        actor_id: str | uuid.UUID,
        action: str,
        target_type: str,
        target_id: str | uuid.UUID | None,
        details: dict[str, Any] | None,
        operation: Callable[[], Awaitable[T]],
    ) -> T:
        fields: dict[str, Any] = {
            "actor_id": uuid.UUID(str(actor_id)),
            "action": action,
            "target_type": target_type,
            "target_id": str(target_id) if target_id is not None else None,
            "details": details,
            "request_id": self._request_id,
        }
        try:
            outcome = await operation()
        except AppError as exc:
            failed = {**fields, "result": "FAILED"}
            failed["details"] = {**(details or {}), "error_code": exc.code}
            try:
                await self._write_failure(failed)
            except Exception:
                logger.exception("audit: could not record FAILED %s", action)
            raise

        await self._repo.add(**fields, result="SUCCESS")
        return outcome
