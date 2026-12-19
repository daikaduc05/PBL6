"""Audit log of admin actions: WHO did WHAT to which target, WHEN, and the
RESULT. Append-only — migration 0005 adds a trigger that rejects UPDATE and
DELETE on this table, so a row cannot be changed or removed after the fact.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from pbl6_common.db import Base
from sqlalchemy import CheckConstraint, DateTime, Index, Text, func
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

RESULTS = ("SUCCESS", "FAILED")


class AuditLog(Base):
    __tablename__ = "audit_logs"
    __table_args__ = (
        CheckConstraint("result IN ('SUCCESS', 'FAILED')", name="audit_logs_result_check"),
        Index("audit_logs_created_at_idx", "created_at"),
        Index("audit_logs_actor_idx", "actor_id"),
        {"schema": "account"},
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=func.gen_random_uuid()
    )
    actor_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)  # WHO
    action: Mapped[str] = mapped_column(Text, nullable=False)  # WHAT
    target_type: Mapped[str] = mapped_column(Text, nullable=False)
    target_id: Mapped[str | None] = mapped_column(Text, nullable=True)
    details: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    result: Mapped[str] = mapped_column(Text, nullable=False)  # RESULT
    request_id: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(  # WHEN
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
