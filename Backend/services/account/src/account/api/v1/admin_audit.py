"""Audit trail of admin actions — read only.

GET /api/v1/admin/audit-logs   admin — newest first, paginated
                               ?action=&actor_id=&target_id= to filter
"""

import uuid
from datetime import datetime
from typing import Any

from fastapi import APIRouter, Depends, Query
from pbl6_common.deps import UserContext, require_role
from pbl6_common.pagination import Paginated
from pydantic import BaseModel, ConfigDict

from account.deps import get_audit_log_repository
from account.repositories.audit_log_repository import AuditLogRepository

router = APIRouter(prefix="/admin/audit-logs", tags=["admin"])


class AuditLogResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    actor_id: uuid.UUID
    action: str
    target_type: str
    target_id: str | None
    details: dict[str, Any] | None
    result: str
    request_id: str | None
    created_at: datetime


@router.get("", response_model=Paginated[AuditLogResponse])
async def list_audit_logs(
    page: int = Query(default=1, ge=1),
    size: int = Query(default=20, ge=1, le=100),
    action: str | None = Query(default=None, max_length=64),
    actor_id: uuid.UUID | None = None,
    target_id: str | None = Query(default=None, max_length=64),
    _: UserContext = Depends(require_role("ADMIN")),
    repo: AuditLogRepository = Depends(get_audit_log_repository),
):
    items, total = await repo.list(
        page=page, size=size, action=action, actor_id=actor_id, target_id=target_id
    )
    return Paginated(
        items=[AuditLogResponse.model_validate(i) for i in items],
        total=total,
        page=page,
        size=size,
    )
