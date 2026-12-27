"""Internal API for other services, never routed by the gateway.

`GET /internal/content/lessons/{id}` lets Learning Service check a lesson's
status and access tier before it serves or scores that lesson's quiz, without
reading Content's database (database per service). `/catalog` and
`/lessons/{id}/text` feed its recommendations and study coach.
"""

import uuid

from fastapi import APIRouter, Depends
from pbl6_common.deps import verify_internal_secret
from pbl6_common.errors import NotFoundError
from pydantic import BaseModel

from content.deps import get_lesson_repo, get_lesson_service
from content.models.lesson import LessonAccess, LessonLevel, LessonStatus
from content.repositories.lesson_repository import LessonRepository
from content.services.lesson_service import LessonService

router = APIRouter(
    prefix="/internal/content",
    tags=["internal"],
    dependencies=[Depends(verify_internal_secret)],
)


class LessonAccessResponse(BaseModel):
    id: uuid.UUID
    status: LessonStatus
    access: LessonAccess


@router.get("/lessons/{lesson_id}", response_model=LessonAccessResponse)
async def get_lesson_access(
    lesson_id: uuid.UUID,
    service: LessonService = Depends(get_lesson_service),
) -> LessonAccessResponse:
    lesson = await service.get_lesson(lesson_id)
    if not lesson:
        raise NotFoundError("Không tìm thấy bài học.")
    return LessonAccessResponse.model_validate(lesson, from_attributes=True)


class CatalogItem(BaseModel):
    id: uuid.UUID
    title: str
    level: LessonLevel
    access: LessonAccess
    category_id: uuid.UUID
    category_name: str
    parent_category_id: uuid.UUID | None


@router.get("/catalog", response_model=list[CatalogItem])
async def get_catalog(repo: LessonRepository = Depends(get_lesson_repo)) -> list[CatalogItem]:
    """Every published lesson without its text, in study order."""
    return [CatalogItem.model_validate(row) for row in await repo.catalog()]


class LessonTextResponse(BaseModel):
    title: str
    body: str | None


@router.get("/lessons/{lesson_id}/text", response_model=LessonTextResponse)
async def get_lesson_text(
    lesson_id: uuid.UUID,
    service: LessonService = Depends(get_lesson_service),
) -> LessonTextResponse:
    lesson = await service.get_lesson(lesson_id)
    if not lesson or lesson.status != LessonStatus.PUBLISHED:
        raise NotFoundError("Không tìm thấy bài học.")
    return LessonTextResponse.model_validate(lesson, from_attributes=True)
