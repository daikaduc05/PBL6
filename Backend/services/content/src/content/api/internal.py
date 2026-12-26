"""Internal API for other services, never routed by the gateway.

`GET /internal/content/lessons/{id}` lets Learning Service check a lesson's
status and access tier before it serves or scores that lesson's quiz, without
reading Content's database (database per service).
"""

import uuid

from fastapi import APIRouter, Depends
from pbl6_common.deps import verify_internal_secret
from pbl6_common.errors import NotFoundError
from pydantic import BaseModel

from content.deps import get_lesson_service
from content.models.lesson import LessonAccess, LessonStatus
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
