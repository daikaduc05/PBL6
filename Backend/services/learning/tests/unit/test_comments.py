from __future__ import annotations

import uuid
from datetime import UTC, datetime

import httpx
import pytest
from httpx import ASGITransport, AsyncClient
from learning.deps import get_account_reader, get_comment_repo, get_content_reader
from learning.main import app
from learning.models.comment import Comment
from learning.repositories.account_reader import AccountReader
from learning.repositories.content_reader import LessonInfo


class FakeCommentRepository:
    def __init__(self):
        self._comments: dict[uuid.UUID, Comment] = {}

    async def get_by_id(self, comment_id: uuid.UUID) -> Comment | None:
        return self._comments.get(comment_id)

    async def list_by_lesson(self, lesson_id: uuid.UUID) -> list[Comment]:
        return [c for c in self._comments.values() if c.lesson_id == lesson_id]

    async def create(self, comment: Comment) -> Comment:
        if not comment.id:
            comment.id = uuid.uuid4()
        if not comment.created_at:
            comment.created_at = datetime.now(UTC)
        self._comments[comment.id] = comment
        return comment

    async def delete(self, comment: Comment) -> None:
        self._comments.pop(comment.id, None)


@pytest.fixture
def fake_comment_repo():
    return FakeCommentRepository()


class FakeAccount:
    async def display_names(self, user_ids):
        return {i: "Lan Anh" for i in user_ids}


@pytest.fixture
def client(fake_comment_repo, fake_content):
    app.dependency_overrides[get_account_reader] = FakeAccount
    app.dependency_overrides[get_content_reader] = lambda: fake_content
    app.dependency_overrides[get_comment_repo] = lambda: fake_comment_repo
    yield AsyncClient(transport=ASGITransport(app=app), base_url="http://test")
    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_create_comment_and_replies(client, fake_comment_repo):
    user_id = str(uuid.uuid4())
    lesson_id = str(uuid.uuid4())
    headers = {"X-User-Id": user_id, "X-User-Roles": "student"}

    # 1. Post a top-level comment
    res = await client.post(
        f"/api/v1/lessons/{lesson_id}/comments",
        headers=headers,
        json={"content": "Bài học rất hay và dễ hiểu!"},
    )
    assert res.status_code == 201
    comment_data = res.json()
    assert comment_data["content"] == "Bài học rất hay và dễ hiểu!"
    assert comment_data["user_id"] == user_id
    assert comment_data["parent_id"] is None
    assert comment_data["author_name"] == "Lan Anh"
    comment_id = comment_data["id"]

    # 2. Post a reply to this comment
    reply_user_id = str(uuid.uuid4())
    reply_headers = {"X-User-Id": reply_user_id, "X-User-Roles": "student"}
    res_reply = await client.post(
        f"/api/v1/lessons/{lesson_id}/comments",
        headers=reply_headers,
        json={"content": "Đồng quan điểm với bạn!", "parent_id": comment_id},
    )
    assert res_reply.status_code == 201
    reply_data = res_reply.json()
    assert reply_data["parent_id"] == comment_id

    # 3. List comments for this lesson
    res_list = await client.get(f"/api/v1/lessons/{lesson_id}/comments")
    assert res_list.status_code == 200
    tree = res_list.json()
    assert len(tree) == 1
    assert tree[0]["id"] == comment_id
    assert tree[0]["author_name"] == "Lan Anh"
    assert len(tree[0]["replies"]) == 1
    assert tree[0]["replies"][0]["id"] == reply_data["id"]


@pytest.mark.asyncio
async def test_delete_comment_permissions(client, fake_comment_repo):
    user_id = str(uuid.uuid4())
    other_user_id = str(uuid.uuid4())
    lesson_id = str(uuid.uuid4())

    # Create comment
    c = Comment(
        id=uuid.uuid4(),
        lesson_id=uuid.UUID(lesson_id),
        user_id=uuid.UUID(user_id),
        content="Test delete permission",
        created_at=datetime.now(UTC),
    )
    await fake_comment_repo.create(c)

    # 1. Another student attempts to delete -> 403 Forbidden
    res = await client.delete(
        f"/api/v1/comments/{c.id}",
        headers={"X-User-Id": other_user_id, "X-User-Roles": "student"},
    )
    assert res.status_code == 403

    # 2. Admin can delete any comment -> 204
    admin_id = str(uuid.uuid4())
    res_admin = await client.delete(
        f"/api/v1/comments/{c.id}",
        headers={"X-User-Id": admin_id, "X-User-Roles": "admin"},
    )
    assert res_admin.status_code == 204
    assert await fake_comment_repo.get_by_id(c.id) is None


@pytest.mark.asyncio
async def test_editor_can_delete_a_learners_comment(client, fake_comment_repo):
    comment = await fake_comment_repo.create(
        Comment(lesson_id=uuid.uuid4(), user_id=uuid.uuid4(), content="spam")
    )
    res = await client.delete(
        f"/api/v1/comments/{comment.id}",
        headers={"X-User-Id": str(uuid.uuid4()), "X-User-Roles": "EDITOR"},
    )
    assert res.status_code == 204
    assert await fake_comment_repo.get_by_id(comment.id) is None


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("status", "access", "role", "tier", "expected"),
    [
        ("draft", "public", "CUSTOMER", "normal", 404),
        ("published", "vip", "CUSTOMER", "normal", 403),
        ("published", "vip", "CUSTOMER", "vip", 201),
        ("published", "vip", "EDITOR", "normal", 201),
    ],
)
async def test_commenting_needs_a_readable_lesson(
    client, fake_content, status, access, role, tier, expected
):
    lesson_id = uuid.uuid4()
    fake_content.lessons[lesson_id] = LessonInfo(lesson_id, status, access)
    res = await client.post(
        f"/api/v1/lessons/{lesson_id}/comments",
        headers={"X-User-Id": str(uuid.uuid4()), "X-User-Roles": role, "X-User-Tier": tier},
        json={"content": "Hay quá"},
    )
    assert res.status_code == expected


@pytest.mark.asyncio
async def test_names_are_read_from_account_and_optional():
    user_id = uuid.uuid4()

    def reader(status: int) -> AccountReader:
        def handler(request: httpx.Request) -> httpx.Response:
            assert request.headers["X-Internal-Secret"] == "s3cret"
            return httpx.Response(status, json={str(user_id): "Lan Anh"})

        client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
        return AccountReader("http://account:8001", "s3cret", http_client=client)

    assert await reader(200).display_names({user_id}) == {user_id: "Lan Anh"}
    assert await reader(500).display_names({user_id}) == {}
