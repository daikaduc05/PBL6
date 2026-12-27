import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from content.models.category import Category
from content.models.lesson import Lesson, LessonStatus


class LessonRepository:
    def __init__(self, session: AsyncSession):
        self._session = session

    async def get_by_id(self, lesson_id: uuid.UUID) -> Lesson | None:
        return await self._session.get(Lesson, lesson_id)

    async def get_all(
        self,
        category_id: uuid.UUID | None = None,
        level: str | None = None,
        q: str | None = None,
        status: LessonStatus | None = None,
        limit: int = 20,
        offset: int = 0,
    ) -> list[Lesson]:
        query = select(Lesson)
        if status:
            query = query.where(Lesson.status == status)
        if category_id:
            query = query.where(Lesson.category_id == category_id)
        if level:
            query = query.where(Lesson.level == level)
        if q:
            # Full-text search using TSVECTOR @@ plainto_tsquery
            # Using plainto_tsquery so users don't have to write exact tsquery syntax
            from sqlalchemy import text

            query = query.where(
                Lesson.search_vector.op("@@")(text("plainto_tsquery('pg_catalog.english', :q)"))
            ).params(q=q)

        # id breaks ties: seeded lessons share a created_at, and without it
        # Postgres may return one lesson on two pages and skip another.
        query = (
            query.order_by(Lesson.created_at.desc(), Lesson.id.desc()).limit(limit).offset(offset)
        )
        result = await self._session.execute(query)
        return list(result.scalars().all())

    async def catalog(self) -> list[dict[str, Any]]:
        """Published lessons with their category, in study order: topics by
        sort_order, then oldest first. A course's lessons share a created_at
        and are numbered in the title ("... Bài 01 ..."), so title is next."""
        query = (
            select(
                Lesson.id,
                Lesson.title,
                Lesson.level,
                Lesson.access,
                Lesson.category_id,
                Category.name.label("category_name"),
                Category.parent_id.label("parent_category_id"),
            )
            .join(Category, Category.id == Lesson.category_id)
            .where(Lesson.status == LessonStatus.PUBLISHED)
            .order_by(
                Category.sort_order, Category.name, Lesson.created_at, Lesson.title, Lesson.id
            )
        )
        return [dict(row) for row in (await self._session.execute(query)).mappings()]

    async def create(self, **kwargs: Any) -> Lesson:
        lesson = Lesson(**kwargs)
        self._session.add(lesson)
        await self._session.flush()
        return lesson

    async def update(self, lesson: Lesson, update_data: dict[str, Any]) -> Lesson:
        for key, value in update_data.items():
            setattr(lesson, key, value)
        await self._session.flush()
        return lesson

    async def delete(self, lesson: Lesson) -> None:
        await self._session.delete(lesson)
        await self._session.flush()
