"""T23 — HTTP layer only, no business logic (backend.md §3 layering rule).

    GET    /api/v1/admin/users                 admin  — list students, paginated
                                                         ?status=&q= to filter/search (T25)
    GET    /api/v1/admin/users/{id}             admin  — one student
    PATCH  /api/v1/admin/users/{id}             admin  — edit full_name
    PATCH  /api/v1/admin/users/{id}/status      admin  — ACTIVE / INACTIVE / LOCKED
    PATCH  /api/v1/admin/users/{id}/vip         admin  — grant/revoke VIP manually
    DELETE /api/v1/admin/users/{id}             admin  — soft delete

"admin" means the gateway forwarded X-User-Roles containing ADMIN
(pbl6_common.require_role) — same interim gap as T22 until the gateway
(T08/T09) exists: set the header by hand when testing directly.
"""

import uuid
from typing import Literal

from fastapi import APIRouter, Depends, Query, status
from pbl6_common.deps import UserContext, require_role
from pbl6_common.pagination import Paginated

from account.deps import get_admin_user_service, get_audit_service
from account.schemas.admin import (
    UpdateStatusRequest,
    UpdateStudentRequest,
    UpdateStudentVipRequest,
)
from account.schemas.user import UserProfileResponse
from account.services.admin_user_service import AdminUserService
from account.services.audit_service import AuditService

router = APIRouter(prefix="/admin/users", tags=["admin"])

_require_admin = require_role("ADMIN")


@router.get("", response_model=Paginated[UserProfileResponse])
async def list_students(
    page: int = Query(default=1, ge=1),
    size: int = Query(default=20, ge=1, le=100),
    status_filter: Literal["ACTIVE", "INACTIVE", "LOCKED"] | None = Query(
        default=None, alias="status"
    ),
    q: str | None = Query(default=None, min_length=1, max_length=200),
    _: UserContext = Depends(_require_admin),
    svc: AdminUserService = Depends(get_admin_user_service),
):
    items, total = await svc.list_students(page=page, size=size, status=status_filter, q=q)
    return Paginated(items=list(items), total=total, page=page, size=size)


@router.get("/{user_id}", response_model=UserProfileResponse)
async def get_student(
    user_id: uuid.UUID,
    _: UserContext = Depends(_require_admin),
    svc: AdminUserService = Depends(get_admin_user_service),
):
    return await svc.get_student(user_id)


@router.patch("/{user_id}", response_model=UserProfileResponse)
async def update_student(
    user_id: uuid.UUID,
    body: UpdateStudentRequest,
    admin: UserContext = Depends(_require_admin),
    svc: AdminUserService = Depends(get_admin_user_service),
    audit: AuditService = Depends(get_audit_service),
):
    return await audit.run(
        actor_id=admin.user_id,
        action="STUDENT_UPDATE",
        target_type="USER",
        target_id=user_id,
        details={"full_name": body.full_name},
        operation=lambda: svc.update_student(user_id, full_name=body.full_name),
    )


@router.patch("/{user_id}/status", response_model=UserProfileResponse)
async def update_student_status(
    user_id: uuid.UUID,
    body: UpdateStatusRequest,
    admin: UserContext = Depends(_require_admin),
    svc: AdminUserService = Depends(get_admin_user_service),
    audit: AuditService = Depends(get_audit_service),
):
    return await audit.run(
        actor_id=admin.user_id,
        action="STUDENT_STATUS_CHANGE",
        target_type="USER",
        target_id=user_id,
        details={"status": body.status, "reason": body.reason},
        operation=lambda: svc.set_status(
            user_id, status=body.status, locked_by=uuid.UUID(admin.user_id), reason=body.reason
        ),
    )


@router.patch("/{user_id}/vip", response_model=UserProfileResponse)
async def update_student_vip(
    user_id: uuid.UUID,
    body: UpdateStudentVipRequest,
    admin: UserContext = Depends(_require_admin),
    svc: AdminUserService = Depends(get_admin_user_service),
    audit: AuditService = Depends(get_audit_service),
):
    return await audit.run(
        actor_id=admin.user_id,
        action="STUDENT_VIP_CHANGE",
        target_type="USER",
        target_id=user_id,
        details={
            "is_vip": body.is_vip,
            "vip_expired_at": body.vip_expired_at.isoformat() if body.vip_expired_at else None,
        },
        operation=lambda: svc.set_vip(
            user_id, is_vip=body.is_vip, vip_expired_at=body.vip_expired_at
        ),
    )


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_student(
    user_id: uuid.UUID,
    admin: UserContext = Depends(_require_admin),
    svc: AdminUserService = Depends(get_admin_user_service),
    audit: AuditService = Depends(get_audit_service),
):
    await audit.run(
        actor_id=admin.user_id,
        action="STUDENT_DELETE",
        target_type="USER",
        target_id=user_id,
        details=None,
        operation=lambda: svc.delete_student(user_id),
    )
