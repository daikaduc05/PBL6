from __future__ import annotations

from datetime import UTC, datetime
from uuid import UUID

from learning.models.roadmap import Roadmap
from sqlalchemy import delete
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession


class RoadmapRepository:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def get(self, user_id: UUID) -> Roadmap | None:
        return await self.db.get(Roadmap, user_id)

    async def save(self, user_id: UUID, goal: str, lesson_ids: list[UUID]) -> Roadmap:
        """Replaces the learner's roadmap, if there is one."""
        values = {"goal": goal, "lesson_ids": lesson_ids, "created_at": datetime.now(UTC)}
        result = await self.db.execute(
            insert(Roadmap)
            .values(user_id=user_id, **values)
            .on_conflict_do_update(index_elements=[Roadmap.user_id], set_=values)
            .returning(Roadmap)
            .execution_options(populate_existing=True)
        )
        roadmap = result.scalar_one()
        await self.db.commit()
        await self.db.refresh(roadmap)
        return roadmap

    async def delete(self, user_id: UUID) -> None:
        await self.db.execute(delete(Roadmap).where(Roadmap.user_id == user_id))
        await self.db.commit()
