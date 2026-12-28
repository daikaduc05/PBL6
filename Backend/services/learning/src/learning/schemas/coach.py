from typing import Annotated, Literal
from uuid import UUID

from learning.services.recommendation import Reason
from pydantic import BaseModel, Field, StringConstraints, model_validator

MAX_TURNS = 12


class RecommendationResponse(BaseModel):
    lesson_id: UUID
    title: str
    level: str
    category_name: str
    reason: Reason
    message: str


class AssistantStatusResponse(BaseModel):
    enabled: bool
    daily_limit: int
    remaining: int


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=8000)]


class ChatRequest(BaseModel):
    """The recent conversation, oldest first, ending with the new question."""

    messages: list[ChatMessage] = Field(min_length=1, max_length=MAX_TURNS)
    lesson_id: UUID | None = Field(default=None, description="The lesson open on screen")
    roadmaps: bool = Field(
        default=False, description="The client can show a `roadmap` event, so one may be proposed"
    )

    @model_validator(mode="after")
    def _check_turns(self) -> "ChatRequest":
        if self.messages[-1].role != "user":
            raise ValueError("the last message must come from the user")
        if any(m.role == "user" and len(m.content) > 2000 for m in self.messages):
            raise ValueError("a question may have at most 2000 characters")
        return self
