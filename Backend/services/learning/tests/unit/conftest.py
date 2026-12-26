"""Shared fakes for the learning API tests: in-memory repositories and a
Content Service stand-in, wired into the app through dependency overrides."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

import pytest
from learning.deps import get_content_reader, get_history_repo, get_quiz_repo
from learning.main import app
from learning.models.history import History
from learning.models.quiz import Option, Question, Quiz
from learning.repositories.content_reader import ContentUnavailableError, LessonInfo
from learning.schemas.quiz import QuizCreate


class FakeQuizRepository:
    def __init__(self):
        self._by_id: dict[uuid.UUID, Quiz] = {}
        self._by_lesson: dict[uuid.UUID, Quiz] = {}

    async def get_by_id(self, quiz_id: uuid.UUID) -> Quiz | None:
        return self._by_id.get(quiz_id)

    async def get_by_lesson_id(self, lesson_id: uuid.UUID) -> Quiz | None:
        return self._by_lesson.get(lesson_id)

    async def get_by_id_or_lesson_id(self, identifier: uuid.UUID) -> Quiz | None:
        return self._by_id.get(identifier) or self._by_lesson.get(identifier)

    async def create(self, data: QuizCreate) -> Quiz:
        quiz = Quiz(
            id=uuid.uuid4(),
            lesson_id=data.lesson_id,
            title=data.title,
            created_at=datetime.now(UTC),
        )
        for q_data in data.questions:
            q = Question(
                id=uuid.uuid4(),
                quiz_id=quiz.id,
                content=q_data.content,
                type=q_data.type,
            )
            for opt_data in q_data.options:
                opt = Option(
                    id=uuid.uuid4(),
                    question_id=q.id,
                    content=opt_data.content,
                    is_correct=opt_data.is_correct,
                )
                q.options.append(opt)
            quiz.questions.append(q)

        self._by_id[quiz.id] = quiz
        self._by_lesson[quiz.lesson_id] = quiz
        return quiz


class FakeHistoryRepository:
    def __init__(self):
        self._histories: dict[tuple[uuid.UUID, uuid.UUID], History] = {}

    async def get_by_user_and_lesson(
        self, user_id: uuid.UUID, lesson_id: uuid.UUID
    ) -> History | None:
        return self._histories.get((user_id, lesson_id))

    async def upsert(self, user_id: uuid.UUID, lesson_id: uuid.UUID, score: float) -> History:
        key = (user_id, lesson_id)
        existing = self._histories.get(key)
        now = datetime.now(UTC)
        if existing:
            existing.highest_score = max(existing.highest_score, score)
            existing.completed_at = now
            return existing

        hist = History(
            id=uuid.uuid4(),
            user_id=user_id,
            lesson_id=lesson_id,
            highest_score=score,
            completed_at=now,
        )
        self._histories[key] = hist
        return hist

    async def list_by_user(self, user_id: uuid.UUID) -> list[History]:
        return [h for h in self._histories.values() if h.user_id == user_id]

    async def get_last_activity_for_user(self, user_id: uuid.UUID) -> History | None:
        user_hists = [h for h in self._histories.values() if h.user_id == user_id]
        if not user_hists:
            return None
        return max(user_hists, key=lambda h: h.completed_at)

    async def get_last_activities(
        self, since: datetime | None = None, limit: int | None = 1000
    ) -> list[History]:
        results: dict[uuid.UUID, History] = {}
        for h in self._histories.values():
            if since and h.completed_at < since:
                continue
            if h.user_id not in results or results[h.user_id].completed_at < h.completed_at:
                results[h.user_id] = h
        items = list(results.values())
        return items[:limit] if limit is not None else items


class FakeContentReader:
    """Every lesson is published and public unless a test says otherwise."""

    def __init__(self):
        self.lessons: dict[uuid.UUID, LessonInfo | None] = {}
        self.down = False

    async def lesson(self, lesson_id: uuid.UUID) -> LessonInfo | None:
        if self.down:
            raise ContentUnavailableError("content down")
        return self.lessons.get(lesson_id, LessonInfo(lesson_id, "published", "public"))


@pytest.fixture
def fake_content():
    return FakeContentReader()


@pytest.fixture
def fake_repos(fake_content):
    quiz_repo = FakeQuizRepository()
    history_repo = FakeHistoryRepository()

    app.dependency_overrides[get_quiz_repo] = lambda: quiz_repo
    app.dependency_overrides[get_history_repo] = lambda: history_repo
    app.dependency_overrides[get_content_reader] = lambda: fake_content

    yield quiz_repo, history_repo

    app.dependency_overrides.clear()
