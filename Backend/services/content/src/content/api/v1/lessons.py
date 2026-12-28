import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from fastapi import status as http_status
from pbl6_common.deps import UserContext, get_optional_user, require_role
from pbl6_common.errors import NotFoundError
from pydantic import BaseModel

from content.deps import get_lesson_service
from content.models.lesson import LessonAccess, LessonStatus
from content.schemas.lesson import (
    LessonCreate,
    LessonResponse,
    LessonUpdate,
)
from content.services.lesson_service import LessonService

router = APIRouter(prefix="/lessons", tags=["Lessons"])

# Staff manage lessons in every state through these same endpoints (the admin
# console lists and edits drafts). Everyone else, signed in or not, only ever
# sees published lessons: drafts, pending and rejected ones are not public.
_STAFF_ROLES = {"ADMIN", "EDITOR"}


def _is_staff(user: UserContext | None) -> bool:
    return user is not None and bool(set(user.roles) & _STAFF_ROLES)


def _can_read_vip(user: UserContext | None) -> bool:
    # Staff need the real text: the editor form saves back what it was given.
    return _is_staff(user) or (user is not None and user.tier == "vip")


class LessonListResponse(BaseModel):
    items: list[LessonResponse]
    total: int
    page: int
    size: int


@router.get("", response_model=LessonListResponse)
async def list_lessons(
    category_id: uuid.UUID | None = None,
    level: str | None = None,
    q: str | None = None,
    status: LessonStatus | None = None,
    page: Annotated[int, Query(ge=1)] = 1,
    size: Annotated[int, Query(ge=1, le=100)] = 20,
    service: LessonService = Depends(get_lesson_service),
    user: UserContext | None = Depends(get_optional_user),
):
    offset = (page - 1) * size
    lessons = await service.get_lessons(
        category_id=category_id,
        level=level,
        q=q,
        status=status if _is_staff(user) else LessonStatus.PUBLISHED,
        limit=size,
        offset=offset,
    )

    response_items = []
    for lesson in lessons:
        resp = LessonResponse.model_validate(lesson)
        if resp.access == LessonAccess.VIP and not _can_read_vip(user):
            resp.body = (
                "Nội dung này dành riêng cho tài khoản VIP. "
                "Vui lòng nâng cấp để xem toàn bộ bài học."
            )
        response_items.append(resp)

    # TODO: Tích hợp query đếm tổng số lượng (total) nếu cần, tạm thời để total = len(items)
    return {
        "items": response_items,
        "total": len(lessons),
        "page": page,
        "size": size,
    }


@router.get("/{lesson_id}", response_model=LessonResponse)
async def get_lesson(
    lesson_id: uuid.UUID,
    service: LessonService = Depends(get_lesson_service),
    user: UserContext | None = Depends(get_optional_user),
):
    lesson = await service.get_lesson(lesson_id)
    # An unpublished lesson answers exactly like a missing one, so its id
    # reveals nothing to someone who is not staff.
    if not lesson or (lesson.status != LessonStatus.PUBLISHED and not _is_staff(user)):
        raise NotFoundError("Không tìm thấy bài học.")

    resp = LessonResponse.model_validate(lesson)
    if resp.access == LessonAccess.VIP and not _can_read_vip(user):
        resp.body = (
            "Nội dung này dành riêng cho tài khoản VIP. Vui lòng nâng cấp để xem toàn bộ bài học."
        )

    return resp


@router.post(
    "",
    response_model=LessonResponse,
    status_code=http_status.HTTP_201_CREATED,
    dependencies=[Depends(require_role("ADMIN", "EDITOR"))],
)
async def create_lesson(
    data: LessonCreate,
    service: LessonService = Depends(get_lesson_service),
):
    return await service.create_lesson(data)


@router.put(
    "/{lesson_id}",
    response_model=LessonResponse,
    dependencies=[Depends(require_role("ADMIN", "EDITOR"))],
)
async def update_lesson(
    lesson_id: uuid.UUID,
    data: LessonUpdate,
    service: LessonService = Depends(get_lesson_service),
):
    return await service.update_lesson(lesson_id, data)


@router.delete(
    "/{lesson_id}",
    status_code=http_status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_role("ADMIN", "EDITOR"))],
)
async def delete_lesson(
    lesson_id: uuid.UUID,
    service: LessonService = Depends(get_lesson_service),
):
    await service.delete_lesson(lesson_id)


@router.post(
    "/{lesson_id}/submit",
    response_model=LessonResponse,
    dependencies=[Depends(require_role("ADMIN", "EDITOR"))],
)
async def submit_lesson(
    lesson_id: uuid.UUID,
    service: LessonService = Depends(get_lesson_service),
):
    return await service.submit_lesson(lesson_id)


@router.post(
    "/{lesson_id}/approve",
    response_model=LessonResponse,
    dependencies=[Depends(require_role("ADMIN"))],
)
async def approve_lesson(
    lesson_id: uuid.UUID,
    service: LessonService = Depends(get_lesson_service),
):
    return await service.approve_lesson(lesson_id)


@router.post(
    "/{lesson_id}/reject",
    response_model=LessonResponse,
    dependencies=[Depends(require_role("ADMIN"))],
)
async def reject_lesson(
    lesson_id: uuid.UUID,
    service: LessonService = Depends(get_lesson_service),
):
    return await service.reject_lesson(lesson_id)
