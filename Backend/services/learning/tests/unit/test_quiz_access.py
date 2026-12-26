"""A quiz is available only when its lesson is published, and a VIP lesson's
quiz only to VIP accounts (staff excepted). Content is asked over HTTP."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

import httpx
import pytest
from httpx import ASGITransport, AsyncClient
from learning.main import app
from learning.models.quiz import Option, Question, Quiz
from learning.repositories.content_reader import (
    ContentReader,
    ContentUnavailableError,
    LessonInfo,
)


def _headers(tier: str = "normal", roles: str = "CUSTOMER") -> dict[str, str]:
    return {"X-User-Id": str(uuid.uuid4()), "X-User-Roles": roles, "X-User-Tier": tier}


@pytest.fixture
def quiz(fake_repos):
    quiz_repo, _ = fake_repos
    lesson_id = uuid.uuid4()
    q = Quiz(id=uuid.uuid4(), lesson_id=lesson_id, title="VIP quiz", created_at=datetime.now(UTC))
    question = Question(id=uuid.uuid4(), quiz_id=q.id, content="Pick", type="SINGLE_CHOICE")
    right = Option(id=uuid.uuid4(), question_id=question.id, content="yes", is_correct=True)
    question.options = [right]
    q.questions = [question]
    quiz_repo._by_id[q.id] = q
    quiz_repo._by_lesson[lesson_id] = q
    return q, right


async def _requests(quiz, headers):
    q, right = quiz
    body = {
        "answers": [
            {"question_id": str(q.questions[0].id), "selected_option_ids": [str(right.id)]}
        ],
        "duration_seconds": 5,
    }
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        return [
            await c.get(f"/api/v1/quizzes/lesson/{q.lesson_id}", headers=headers),
            await c.get(f"/api/v1/quizzes/{q.id}", headers=headers),
            await c.post(f"/api/v1/quizzes/{q.id}/submit", json=body, headers=headers),
        ]


@pytest.mark.asyncio
async def test_vip_quiz_refused_to_normal_account(quiz, fake_content):
    q, _ = quiz
    fake_content.lessons[q.lesson_id] = LessonInfo(q.lesson_id, "published", "vip")
    codes = [r.status_code for r in await _requests(quiz, _headers("normal"))]
    assert codes == [403, 403, 403]


@pytest.mark.asyncio
async def test_vip_quiz_open_to_vip_account(quiz, fake_content):
    q, _ = quiz
    fake_content.lessons[q.lesson_id] = LessonInfo(q.lesson_id, "published", "vip")
    codes = [r.status_code for r in await _requests(quiz, _headers("vip"))]
    assert codes == [200, 200, 200]


@pytest.mark.asyncio
@pytest.mark.parametrize("status", ["draft", "pending", "rejected"])
async def test_quiz_of_unpublished_lesson_is_404(quiz, fake_content, status):
    q, _ = quiz
    fake_content.lessons[q.lesson_id] = LessonInfo(q.lesson_id, status, "public")
    codes = [r.status_code for r in await _requests(quiz, _headers("vip"))]
    assert codes == [404, 404, 404]


@pytest.mark.asyncio
async def test_quiz_of_deleted_lesson_is_404(quiz, fake_content):
    q, _ = quiz
    fake_content.lessons[q.lesson_id] = None
    codes = [r.status_code for r in await _requests(quiz, _headers())]
    assert codes == [404, 404, 404]


@pytest.mark.asyncio
@pytest.mark.parametrize("roles", ["ADMIN", "EDITOR"])
async def test_staff_can_preview_any_quiz(quiz, fake_content, roles):
    q, _ = quiz
    fake_content.lessons[q.lesson_id] = LessonInfo(q.lesson_id, "draft", "vip")
    codes = [r.status_code for r in await _requests(quiz, _headers("normal", roles))]
    assert codes == [200, 200, 200]


@pytest.mark.asyncio
async def test_quiz_refused_when_content_is_unreachable(quiz, fake_content):
    fake_content.down = True
    codes = [r.status_code for r in await _requests(quiz, _headers("vip"))]
    assert codes == [503, 503, 503]


# ---- ContentReader against a mocked Content Service ----------------------------------


def _reader(handler) -> ContentReader:
    client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    return ContentReader("http://content:8002/", "s3cret", http_client=client)


@pytest.mark.asyncio
async def test_reader_sends_internal_secret_and_parses_lesson():
    lid = uuid.uuid4()
    seen = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["url"] = str(request.url)
        seen["secret"] = request.headers.get("X-Internal-Secret")
        return httpx.Response(200, json={"id": str(lid), "status": "published", "access": "vip"})

    info = await _reader(handler).lesson(lid)
    assert seen == {
        "url": f"http://content:8002/internal/content/lessons/{lid}",
        "secret": "s3cret",
    }
    assert info == LessonInfo(lid, "published", "vip")
    assert info.is_published and info.is_vip


@pytest.mark.asyncio
async def test_reader_returns_none_on_404():
    assert await _reader(lambda r: httpx.Response(404)).lesson(uuid.uuid4()) is None


@pytest.mark.asyncio
@pytest.mark.parametrize("code", [401, 500, 503])
async def test_reader_raises_unavailable_on_other_errors(code):
    with pytest.raises(ContentUnavailableError):
        await _reader(lambda r: httpx.Response(code)).lesson(uuid.uuid4())


@pytest.mark.asyncio
async def test_reader_raises_unavailable_when_connection_fails():
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("refused", request=request)

    with pytest.raises(ContentUnavailableError):
        await _reader(handler).lesson(uuid.uuid4())
