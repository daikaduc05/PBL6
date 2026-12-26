"""Unit tests: repository is a fake — no database, no network."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

import pytest
from account.models.user import User
from account.services.admin_editor_service import AdminEditorService
from account.services.session_cutoff import SessionCutoff
from pbl6_common.errors import ConflictError, NotFoundError
from pbl6_common.security import verify_password


class FakeUserRepository:
    def __init__(self):
        self._by_id: dict[uuid.UUID, User] = {}

    async def get_by_email(self, email: str) -> User | None:
        return next((u for u in self._by_id.values() if u.email.lower() == email.lower()), None)

    async def get_by_id(self, user_id: uuid.UUID) -> User | None:
        return self._by_id.get(user_id)

    async def create(
        self, *, email: str, password_hash: str, full_name: str, role: str = "CUSTOMER"
    ) -> User:
        user = User(
            id=uuid.uuid4(),
            email=email,
            password_hash=password_hash,
            full_name=full_name,
            role=role,
            status="ACTIVE",
            is_vip=False,
            created_at=datetime.now(UTC),
        )
        self._by_id[user.id] = user
        return user

    async def save(self, user: User) -> None:
        self._by_id[user.id] = user

    async def list_by_role(
        self,
        *,
        role: str,
        page: int,
        size: int,
        status: str | None = None,
        q: str | None = None,
    ) -> tuple[list[User], int]:
        matches = [u for u in self._by_id.values() if u.role == role and not u.deleted_at]
        if status is not None:
            matches = [u for u in matches if u.status == status]
        if q:
            needle = q.lower()
            matches = [
                u for u in matches if needle in u.full_name.lower() or needle in u.email.lower()
            ]
        matches.sort(key=lambda u: u.created_at, reverse=True)
        start = (page - 1) * size
        return matches[start : start + size], len(matches)

    def seed(self, **kwargs) -> User:
        user = User(
            id=uuid.uuid4(),
            email=kwargs.pop("email", f"{uuid.uuid4()}@vidu.com"),
            password_hash=kwargs.pop("password_hash", "x"),
            full_name=kwargs.pop("full_name", "A B"),
            role=kwargs.pop("role", "CUSTOMER"),
            status=kwargs.pop("status", "ACTIVE"),
            is_vip=kwargs.pop("is_vip", False),
            created_at=kwargs.pop("created_at", datetime.now(UTC)),
        )
        self._by_id[user.id] = user
        return user


class FakeEventPublisher:
    def __init__(self) -> None:
        self.published: list[tuple[str, dict]] = []

    async def publish(self, event_type: str, data: dict) -> None:
        self.published.append((event_type, data))


def make_service() -> tuple[AdminEditorService, FakeUserRepository, FakeEventPublisher]:
    users = FakeUserRepository()
    publisher = FakeEventPublisher()
    return AdminEditorService(users=users, publisher=publisher), users, publisher


@pytest.mark.asyncio
async def test_create_editor_sets_role_and_hashes_password():
    service, users, _publisher = make_service()
    editor = await service.create_editor(
        email="editor@vidu.com", password="password123", full_name="Editor One"
    )
    assert editor.role == "EDITOR"
    assert editor.password_hash != "password123"
    assert verify_password("password123", editor.password_hash)


@pytest.mark.asyncio
async def test_create_editor_rejects_duplicate_email():
    service, users, _publisher = make_service()
    users.seed(email="dup@vidu.com", role="CUSTOMER")
    with pytest.raises(ConflictError):
        await service.create_editor(email="Dup@vidu.com", password="password123", full_name="X")


@pytest.mark.asyncio
async def test_list_editors_excludes_customers_and_deleted():
    service, users, _publisher = make_service()
    users.seed(role="EDITOR")
    users.seed(role="CUSTOMER")
    deleted = users.seed(role="EDITOR")
    deleted.deleted_at = datetime.now(UTC)

    items, total = await service.list_editors(page=1, size=20)
    assert total == 1
    assert all(u.role == "EDITOR" for u in items)


@pytest.mark.asyncio
async def test_get_editor_404_for_customer():
    service, users, _publisher = make_service()
    student = users.seed(role="CUSTOMER")
    with pytest.raises(NotFoundError):
        await service.get_editor(student.id)


@pytest.mark.asyncio
async def test_update_editor_changes_full_name():
    service, users, _publisher = make_service()
    editor = users.seed(role="EDITOR", full_name="Old")
    updated = await service.update_editor(editor.id, full_name="New")
    assert updated.full_name == "New"


@pytest.mark.asyncio
async def test_set_status_locks_editor():
    service, users, publisher = make_service()
    editor = users.seed(role="EDITOR", status="ACTIVE")
    admin_id = uuid.uuid4()

    updated = await service.set_status(editor.id, status="LOCKED", locked_by=admin_id)

    assert updated.status == "LOCKED"
    assert publisher.published == [
        (
            "account.locked",
            {
                "user_id": str(editor.id),
                "email": editor.email,
                "full_name": editor.full_name,
                "locked_by": str(admin_id),
                "reason": None,
            },
        )
    ]


@pytest.mark.asyncio
async def test_set_status_unlocks_editor_publishes_account_unlocked():
    service, users, publisher = make_service()
    editor = users.seed(role="EDITOR", status="LOCKED")

    await service.set_status(editor.id, status="ACTIVE")

    assert publisher.published == [
        (
            "account.unlocked",
            {
                "user_id": str(editor.id),
                "email": editor.email,
                "full_name": editor.full_name,
            },
        )
    ]


@pytest.mark.asyncio
async def test_list_editors_filters_by_status():
    service, users, _publisher = make_service()
    users.seed(role="EDITOR", full_name="Active Editor", status="ACTIVE")
    users.seed(role="EDITOR", full_name="Locked Editor", status="LOCKED")

    items, total = await service.list_editors(page=1, size=20, status="LOCKED")
    assert total == 1
    assert items[0].full_name == "Locked Editor"


@pytest.mark.asyncio
async def test_list_editors_search_matches_name_or_email():
    service, users, _publisher = make_service()
    users.seed(role="EDITOR", full_name="Nguyen Van A", email="a@vidu.com")
    users.seed(role="EDITOR", full_name="Tran Thi B", email="b@vidu.com")

    items, total = await service.list_editors(page=1, size=20, q="tran")
    assert total == 1
    assert items[0].full_name == "Tran Thi B"


@pytest.mark.asyncio
async def test_delete_editor_soft_deletes():
    service, users, _publisher = make_service()
    editor = users.seed(role="EDITOR")
    await service.delete_editor(editor.id)
    with pytest.raises(NotFoundError):
        await service.get_editor(editor.id)


# --- session cutoff: a locked or deleted user's live access tokens stop working


class MemoryDenylist:
    def __init__(self, broken: bool = False):
        self.entries: dict[str, int] = {}
        self.broken = broken

    async def add(self, user_id: str, *, ttl_seconds: int) -> None:
        if self.broken:
            raise ConnectionError("redis down")
        self.entries[user_id] = ttl_seconds

    async def remove(self, user_id: str) -> None:
        if self.broken:
            raise ConnectionError("redis down")
        self.entries.pop(user_id, None)

    async def contains(self, user_id: str) -> bool:
        return user_id in self.entries


def make_service_with_cutoff(broken: bool = False):
    users, publisher = FakeUserRepository(), FakeEventPublisher()
    denylist = MemoryDenylist(broken)
    service = AdminEditorService(
        users=users, publisher=publisher, cutoff=SessionCutoff(denylist, ttl_seconds=900)
    )
    return service, users, denylist


@pytest.mark.asyncio
async def test_locking_cuts_off_live_sessions():
    service, users, denylist = make_service_with_cutoff()
    user = users.seed(role="EDITOR", status="ACTIVE")
    await service.set_status(user.id, status="LOCKED")
    assert denylist.entries == {str(user.id): 900}


@pytest.mark.asyncio
async def test_unlocking_restores_access():
    service, users, denylist = make_service_with_cutoff()
    user = users.seed(role="EDITOR", status="ACTIVE")
    await service.set_status(user.id, status="LOCKED")
    await service.set_status(user.id, status="ACTIVE")
    assert denylist.entries == {}


@pytest.mark.asyncio
async def test_plain_active_inactive_toggle_leaves_sessions_alone():
    service, users, denylist = make_service_with_cutoff()
    user = users.seed(role="EDITOR", status="ACTIVE")
    await service.set_status(user.id, status="INACTIVE")
    assert denylist.entries == {}


@pytest.mark.asyncio
async def test_deleting_cuts_off_live_sessions():
    service, users, denylist = make_service_with_cutoff()
    user = users.seed(role="EDITOR")
    await service.delete_editor(user.id)
    assert str(user.id) in denylist.entries


@pytest.mark.asyncio
async def test_lock_still_saved_when_denylist_is_down():
    service, users, _ = make_service_with_cutoff(broken=True)
    user = users.seed(role="EDITOR", status="ACTIVE")
    updated = await service.set_status(user.id, status="LOCKED")
    assert updated.status == "LOCKED"
