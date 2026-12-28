from datetime import datetime
from typing import Annotated
from uuid import UUID

from learning.services.roadmap import MAX_LESSONS
from pydantic import BaseModel, Field, StringConstraints, field_validator

Goal = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


class RoadmapSave(BaseModel):
    goal: Goal
    lesson_ids: list[UUID] = Field(min_length=1, max_length=MAX_LESSONS)

    @field_validator("lesson_ids")
    @classmethod
    def _no_repeats(cls, ids: list[UUID]) -> list[UUID]:
        return list(dict.fromkeys(ids))


class RoadmapStepResponse(BaseModel):
    lesson_id: UUID
    title: str
    level: str
    access: str
    category_name: str
    score: float | None
    done: bool


class RoadmapResponse(BaseModel):
    goal: str
    created_at: datetime
    completed: int
    current_lesson_id: UUID | None = Field(description="Null once every lesson is done")
    lessons: list[RoadmapStepResponse]
