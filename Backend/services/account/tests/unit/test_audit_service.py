"""Unit tests for the admin audit trail (fakes only — no DB)."""

from __future__ import annotations

import uuid

import pytest
from account.services.audit_service import AuditService
from pbl6_common.errors import NotFoundError


class FakeAuditRepo:
    def __init__(self) -> None:
        self.rows: list[dict] = []

    async def add(self, **fields) -> None:
        self.rows.append(fields)


def make():
    repo, failures = FakeAuditRepo(), []

    async def write_failure(fields: dict) -> None:
        failures.append(fields)

    return AuditService(repo, write_failure, request_id="req-1"), repo, failures


async def test_success_is_recorded_with_who_what_result():
    audit, repo, failures = make()
    admin, target = uuid.uuid4(), uuid.uuid4()

    async def op():
        return "done"

    result = await audit.run(
        actor_id=str(admin),
        action="STUDENT_STATUS_CHANGE",
        target_type="USER",
        target_id=target,
        details={"status": "LOCKED"},
        operation=op,
    )

    assert result == "done"
    assert failures == []
    assert repo.rows == [
        {
            "actor_id": admin,
            "action": "STUDENT_STATUS_CHANGE",
            "target_type": "USER",
            "target_id": str(target),
            "details": {"status": "LOCKED"},
            "request_id": "req-1",
            "result": "SUCCESS",
        }
    ]


async def test_business_failure_is_recorded_separately_and_reraised():
    audit, repo, failures = make()

    async def op():
        raise NotFoundError("no such user")

    with pytest.raises(NotFoundError):
        await audit.run(
            actor_id=uuid.uuid4(),
            action="STUDENT_DELETE",
            target_type="USER",
            target_id=uuid.uuid4(),
            details=None,
            operation=op,
        )

    assert repo.rows == []  # the request's own transaction is rolled back
    assert len(failures) == 1
    assert failures[0]["result"] == "FAILED"
    assert failures[0]["details"] == {"error_code": "NOT_FOUND"}


async def test_failure_writer_error_does_not_hide_the_original_error():
    repo = FakeAuditRepo()

    async def broken_writer(fields: dict) -> None:
        raise RuntimeError("db down")

    audit = AuditService(repo, broken_writer)

    async def op():
        raise NotFoundError("no such user")

    with pytest.raises(NotFoundError):
        await audit.run(
            actor_id=uuid.uuid4(),
            action="STUDENT_DELETE",
            target_type="USER",
            target_id=None,
            details=None,
            operation=op,
        )
