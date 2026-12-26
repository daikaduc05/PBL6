"""Database queries for account.audit_logs — insert and read only; the table
rejects UPDATE/DELETE at the database level (migration 0005)."""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from account.models.audit_log import AuditLog


class AuditLogRepository:
    def __init__(self, session: AsyncSession):
        self._session = session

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
    ) -> AuditLog:
        entry = AuditLog(
            actor_id=actor_id,
            action=action,
            target_type=target_type,
            target_id=target_id,
            details=details,
            result=result,
            request_id=request_id,
        )
        self._session.add(entry)
        await self._session.flush()
        return entry

    async def list(
        self,
        *,
        page: int,
        size: int,
        action: str | None = None,
        actor_id: uuid.UUID | None = None,
        target_id: str | None = None,
    ) -> tuple[Sequence[AuditLog], int]:
        conditions = []
        if action:
            conditions.append(AuditLog.action == action)
        if actor_id:
            conditions.append(AuditLog.actor_id == actor_id)
        if target_id:
            conditions.append(AuditLog.target_id == target_id)

        total = await self._session.scalar(
            select(func.count()).select_from(AuditLog).where(*conditions)
        )
        rows = await self._session.scalars(
            select(AuditLog)
            .where(*conditions)
            .order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
            .offset((page - 1) * size)
            .limit(size)
        )
        return rows.all(), int(total or 0)
