"""Unit tests: repositories are fakes — no database, no network."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from account.models.user import User
from account.services.vip_grant_service import VipGrantService


class FakeUserRepository:
    def __init__(self) -> None:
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
        return matches[(page - 1) * size : (page - 1) * size + size], len(matches)

    def seed(self, **kwargs) -> User:
        user = User(
            id=kwargs.pop("id", uuid.uuid4()),
            email=kwargs.pop("email", f"{uuid.uuid4()}@vidu.com"),
            password_hash="x",
            full_name=kwargs.pop("full_name", "A B"),
            role=kwargs.pop("role", "CUSTOMER"),
            status=kwargs.pop("status", "ACTIVE"),
            is_vip=kwargs.pop("is_vip", False),
            vip_expired_at=kwargs.pop("vip_expired_at", None),
            created_at=kwargs.pop("created_at", datetime.now(UTC)),
        )
        self._by_id[user.id] = user
        return user


class FakeProcessedEventRepository:
    def __init__(self) -> None:
        self._seen: set[uuid.UUID] = set()

    async def already_processed(self, event_id: uuid.UUID) -> bool:
        return event_id in self._seen

    async def mark_processed(self, *, event_id: uuid.UUID, event_type: str) -> None:
        self._seen.add(event_id)


class FakeEventPublisher:
    def __init__(self) -> None:
        self.published: list[tuple[str, dict]] = []

    async def publish(self, event_type: str, data: dict) -> None:
        self.published.append((event_type, data))


def make_service() -> tuple[VipGrantService, FakeUserRepository, FakeProcessedEventRepository]:
    service, users, processed, _publisher = make_service_with_publisher()
    return service, users, processed


def make_service_with_publisher():
    users = FakeUserRepository()
    processed = FakeProcessedEventRepository()
    publisher = FakeEventPublisher()
    service = VipGrantService(users=users, processed_events=processed, publisher=publisher)
    return service, users, processed, publisher


@pytest.mark.asyncio
async def test_grants_vip_from_now_for_a_non_vip_user():
    service, users, _processed = make_service()
    user = users.seed(is_vip=False)
    before = datetime.now(UTC)

    await service.handle_payment_succeeded(
        event_id=uuid.uuid4(), event_type="payment.succeeded", user_id=user.id, duration_days=30
    )

    assert user.is_vip is True
    assert user.vip_expired_at is not None
    assert before + timedelta(days=29) < user.vip_expired_at < before + timedelta(days=31)


@pytest.mark.asyncio
async def test_extends_expiry_for_a_user_still_vip():
    service, users, _processed = make_service()
    current_expiry = datetime.now(UTC) + timedelta(days=10)
    user = users.seed(is_vip=True, vip_expired_at=current_expiry)

    await service.handle_payment_succeeded(
        event_id=uuid.uuid4(), event_type="payment.succeeded", user_id=user.id, duration_days=30
    )

    assert user.vip_expired_at == current_expiry + timedelta(days=30)


@pytest.mark.asyncio
async def test_treats_an_expired_vip_user_like_a_fresh_grant():
    service, users, _processed = make_service()
    lapsed_expiry = datetime.now(UTC) - timedelta(days=5)
    user = users.seed(is_vip=True, vip_expired_at=lapsed_expiry)
    before = datetime.now(UTC)

    await service.handle_payment_succeeded(
        event_id=uuid.uuid4(), event_type="payment.succeeded", user_id=user.id, duration_days=30
    )

    assert before + timedelta(days=29) < user.vip_expired_at < before + timedelta(days=31)


@pytest.mark.asyncio
async def test_redelivered_event_id_does_not_grant_twice():
    service, users, _processed = make_service()
    user = users.seed(is_vip=False)
    event_id = uuid.uuid4()

    await service.handle_payment_succeeded(
        event_id=event_id, event_type="payment.succeeded", user_id=user.id, duration_days=30
    )
    first_expiry = user.vip_expired_at

    await service.handle_payment_succeeded(
        event_id=event_id, event_type="payment.succeeded", user_id=user.id, duration_days=30
    )

    assert user.vip_expired_at == first_expiry  # unchanged by the redelivery


@pytest.mark.asyncio
async def test_unknown_user_publishes_compensation_instead_of_retrying_forever():
    service, _users, processed, publisher = make_service_with_publisher()
    event_id, user_id, txn_id = uuid.uuid4(), uuid.uuid4(), uuid.uuid4()

    await service.handle_payment_succeeded(
        event_id=event_id,
        event_type="payment.succeeded",
        user_id=user_id,
        duration_days=30,
        transaction_id=txn_id,
    )

    assert publisher.published == [
        (
            "vip.grant_failed",
            {"transaction_id": str(txn_id), "user_id": str(user_id), "reason": "USER_NOT_FOUND"},
        )
    ]
    assert await processed.already_processed(event_id)


@pytest.mark.asyncio
async def test_deleted_user_gets_no_vip_and_payment_is_compensated():
    service, users, _processed, publisher = make_service_with_publisher()
    user = users.seed(is_vip=False)
    user.deleted_at = datetime.now(UTC)

    await service.handle_payment_succeeded(
        event_id=uuid.uuid4(),
        event_type="payment.succeeded",
        user_id=user.id,
        duration_days=30,
        transaction_id=uuid.uuid4(),
    )

    assert user.is_vip is False
    assert [e for e, _ in publisher.published] == ["vip.grant_failed"]
    assert publisher.published[0][1]["reason"] == "USER_DELETED"


@pytest.mark.asyncio
async def test_compensation_is_not_published_twice_on_redelivery():
    service, _users, _processed, publisher = make_service_with_publisher()
    event_id = uuid.uuid4()
    for _ in range(2):
        await service.handle_payment_succeeded(
            event_id=event_id,
            event_type="payment.succeeded",
            user_id=uuid.uuid4(),
            duration_days=30,
        )

    assert len(publisher.published) == 1
