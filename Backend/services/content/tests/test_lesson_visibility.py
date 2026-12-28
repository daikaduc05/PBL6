"""Unpublished lessons (draft, pending, rejected) are visible to staff only."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

import pytest
from content.deps import get_lesson_service
from content.main import app
from content.models.lesson import Lesson, LessonAccess, LessonLevel, LessonStatus
from httpx import ASGITransport, AsyncClient


def _lesson(status: LessonStatus) -> Lesson:
    now = datetime.now(UTC)
    return Lesson(
        id=uuid.uuid4(),
        category_id=uuid.uuid4(),
        title=f"{status.value} lesson",
        body="body",
        level=LessonLevel.EASY,
        access=LessonAccess.PUBLIC,
        status=status,
        created_at=now,
        updated_at=now,
    )


class FakeLessonService:
    def __init__(self, lessons: list[Lesson]) -> None:
        self._lessons: dict[object, Lesson] = {x.id: x for x in lessons}
        self.list_status: list[LessonStatus | None] = []

    async def get_lesson(self, lesson_id: uuid.UUID) -> Lesson | None:
        return self._lessons.get(lesson_id)

    async def get_lessons(self, *, status: LessonStatus | None = None, **_: object) -> list[Lesson]:
        self.list_status.append(status)
        return [x for x in self._lessons.values() if status is None or x.status == status]


STUDENT = {"X-User-Id": str(uuid.uuid4()), "X-User-Roles": "CUSTOMER", "X-User-Tier": "normal"}
EDITOR = {"X-User-Id": str(uuid.uuid4()), "X-User-Roles": "EDITOR", "X-User-Tier": "normal"}
ADMIN = {"X-User-Id": str(uuid.uuid4()), "X-User-Roles": "ADMIN", "X-User-Tier": "normal"}


@pytest.fixture
def lessons():
    items = [_lesson(s) for s in LessonStatus]
    service = FakeLessonService(items)
    app.dependency_overrides[get_lesson_service] = lambda: service
    yield {x.status: x for x in items}, service
    app.dependency_overrides.clear()


async def _get(path: str, headers: dict[str, str] | None = None):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        return await client.get(path, headers=headers or {})


@pytest.mark.asyncio
@pytest.mark.parametrize("headers", [None, STUDENT], ids=["guest", "student"])
async def test_list_shows_only_published_to_non_staff(lessons, headers):
    _, service = lessons
    resp = await _get("/api/v1/lessons", headers)
    assert resp.status_code == 200
    assert {x["status"] for x in resp.json()["items"]} == {"published"}
    assert service.list_status == [LessonStatus.PUBLISHED]


@pytest.mark.asyncio
@pytest.mark.parametrize("headers", [EDITOR, ADMIN], ids=["editor", "admin"])
async def test_list_shows_every_status_to_staff(lessons, headers):
    resp = await _get("/api/v1/lessons", headers)
    assert {x["status"] for x in resp.json()["items"]} == {s.value for s in LessonStatus}


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("headers", "expected"),
    [(None, "published"), (STUDENT, "published"), (EDITOR, "pending"), (ADMIN, "pending")],
    ids=["guest", "student", "editor", "admin"],
)
async def test_only_staff_can_filter_by_status(lessons, headers, expected):
    resp = await _get("/api/v1/lessons?status=pending", headers)
    assert [x["status"] for x in resp.json()["items"]] == [expected]


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "status", [LessonStatus.DRAFT, LessonStatus.PENDING, LessonStatus.REJECTED]
)
@pytest.mark.parametrize("headers", [None, STUDENT], ids=["guest", "student"])
async def test_unpublished_detail_is_404_for_non_staff(lessons, status, headers):
    by_status, _ = lessons
    resp = await _get(f"/api/v1/lessons/{by_status[status].id}", headers)
    assert resp.status_code == 404


@pytest.mark.asyncio
@pytest.mark.parametrize("headers", [EDITOR, ADMIN], ids=["editor", "admin"])
async def test_unpublished_detail_is_visible_to_staff(lessons, headers):
    by_status, _ = lessons
    resp = await _get(f"/api/v1/lessons/{by_status[LessonStatus.DRAFT].id}", headers)
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_published_detail_is_public(lessons):
    by_status, _ = lessons
    resp = await _get(f"/api/v1/lessons/{by_status[LessonStatus.PUBLISHED].id}")
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_internal_lesson_access_returns_status_and_access(lessons):
    by_status, _ = lessons
    draft = by_status[LessonStatus.DRAFT]
    resp = await _get(f"/internal/content/lessons/{draft.id}")
    assert resp.status_code == 200
    assert resp.json() == {"id": str(draft.id), "status": "draft", "access": "public"}


@pytest.mark.asyncio
async def test_internal_lesson_access_404_for_unknown_lesson(lessons):
    resp = await _get(f"/internal/content/lessons/{uuid.uuid4()}")
    assert resp.status_code == 404


@pytest.mark.parametrize("status", list(LessonStatus))
async def test_lesson_text_for_other_services_needs_a_published_lesson(lessons, status):
    by_status, _ = lessons
    response = await _get(f"/internal/content/lessons/{by_status[status].id}/text")
    if status == LessonStatus.PUBLISHED:
        assert response.json() == {"title": "published lesson", "body": "body"}
    else:
        assert response.status_code == 404


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("headers", "readable"),
    [(None, False), (STUDENT, False), (EDITOR, True), (ADMIN, True)],
    ids=["guest", "student", "editor", "admin"],
)
async def test_vip_body_is_real_for_staff(lessons, headers, readable):
    """The editor form saves back the text it was given, so a masked body
    would overwrite the lesson."""
    by_status, _ = lessons
    lesson = by_status[LessonStatus.PUBLISHED]
    lesson.access = LessonAccess.VIP
    detail = (await _get(f"/api/v1/lessons/{lesson.id}", headers)).json()
    listed = (await _get("/api/v1/lessons", headers)).json()["items"]
    bodies = [detail["body"], *(x["body"] for x in listed if x["id"] == str(lesson.id))]
    assert [b == "body" for b in bodies] == [readable, readable]
