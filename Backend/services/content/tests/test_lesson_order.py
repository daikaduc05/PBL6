"""Lesson pages must come back in a total order.

Seeded lessons share one created_at. Sorted by created_at alone, Postgres may
return the same lesson on two offset pages and never return another, which the
apps showed as duplicate cards and missing lessons."""

from typing import Any

from content.repositories.lesson_repository import LessonRepository


class _Result:
    def scalars(self) -> "_Result":
        return self

    def all(self) -> list[Any]:
        return []


class _CapturingSession:
    def __init__(self) -> None:
        self.statements: list[Any] = []

    async def execute(self, statement: Any) -> _Result:
        self.statements.append(statement)
        return _Result()


async def test_lesson_list_breaks_created_at_ties_by_id() -> None:
    session = _CapturingSession()

    await LessonRepository(session).get_all(limit=20, offset=20)  # type: ignore[arg-type]

    sql = str(session.statements[0])
    assert "lessons.created_at DESC, content.lessons.id DESC" in sql
