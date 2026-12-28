from datetime import UTC, datetime
from typing import Any

from pbl6_common.db import Base
from sqlalchemy import Column, DateTime, Text
from sqlalchemy.dialects.postgresql import ARRAY, UUID


class Roadmap(Base):
    """A learner's goal and the lessons to reach it, in study order. One per
    learner. Progress is not stored: it comes from the quiz scores."""

    __tablename__ = "roadmaps"
    __table_args__ = {"schema": "learning"}

    user_id = Column(UUID(as_uuid=True), primary_key=True)
    goal = Column(Text, nullable=False)
    lesson_ids: Any = Column(ARRAY(UUID(as_uuid=True)), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=lambda: datetime.now(UTC))
