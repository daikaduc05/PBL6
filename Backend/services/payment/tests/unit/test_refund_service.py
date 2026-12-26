"""Unit tests for the VIP saga's compensating transaction (no DB, no broker)."""

from __future__ import annotations

import uuid

import pytest
from payment.services.refund_service import RefundService
from payment_fakes import FakeTransactionRepository


@pytest.mark.asyncio
async def test_successful_payment_is_flagged_for_refund():
    repo = FakeTransactionRepository()
    txn = repo.seed(status="SUCCESS")

    moved = await RefundService(repo).handle_vip_grant_failed(
        transaction_id=txn.id, reason="USER_DELETED"
    )

    assert moved is True
    assert txn.status == "REFUND_PENDING"


@pytest.mark.asyncio
async def test_redelivered_event_does_nothing_the_second_time():
    repo = FakeTransactionRepository()
    txn = repo.seed(status="SUCCESS")
    service = RefundService(repo)

    await service.handle_vip_grant_failed(transaction_id=txn.id, reason="USER_DELETED")
    moved_again = await service.handle_vip_grant_failed(
        transaction_id=txn.id, reason="USER_DELETED"
    )

    assert moved_again is False
    assert txn.status == "REFUND_PENDING"


@pytest.mark.asyncio
@pytest.mark.parametrize("status", ["PENDING", "FAILED"])
async def test_only_successful_payments_are_compensated(status):
    repo = FakeTransactionRepository()
    txn = repo.seed(status=status)

    moved = await RefundService(repo).handle_vip_grant_failed(
        transaction_id=txn.id, reason="USER_DELETED"
    )

    assert moved is False
    assert txn.status == status


@pytest.mark.asyncio
async def test_unknown_transaction_is_ignored():
    moved = await RefundService(FakeTransactionRepository()).handle_vip_grant_failed(
        transaction_id=uuid.uuid4(), reason="USER_NOT_FOUND"
    )

    assert moved is False
