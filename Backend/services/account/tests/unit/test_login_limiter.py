"""Unit tests for login brute-force protection (fake Redis, no network)."""

from __future__ import annotations

import pytest
from account.services.login_limiter import LoginAttemptLimiter
from pbl6_common.errors import TooManyRequestsError


class FakeStore:
    def __init__(self) -> None:
        self.values: dict[str, int] = {}
        self.ttls: dict[str, int] = {}

    async def get(self, name: str) -> str | None:
        return str(self.values[name]) if name in self.values else None

    async def incr(self, name: str) -> int:
        self.values[name] = self.values.get(name, 0) + 1
        return self.values[name]

    async def expire(self, name: str, time: int) -> bool:
        self.ttls[name] = time
        return True

    async def ttl(self, name: str) -> int:
        return self.ttls.get(name, -1)

    async def delete(self, *names: str) -> int:
        for n in names:
            self.values.pop(n, None)
        return len(names)


class BrokenStore(FakeStore):
    async def get(self, name: str) -> str | None:
        raise ConnectionError("redis down")

    async def incr(self, name: str) -> int:
        raise ConnectionError("redis down")


def make(store=None):
    store = store or FakeStore()
    return LoginAttemptLimiter(store, max_failures=3, window_seconds=900), store


async def test_allows_attempts_below_the_limit():
    limiter, _ = make()
    for _ in range(2):
        await limiter.record_failure("a@vidu.com")
    await limiter.ensure_allowed("a@vidu.com")  # does not raise


async def test_blocks_after_max_failures_with_retry_after():
    limiter, _ = make()
    for _ in range(3):
        await limiter.record_failure("a@vidu.com")

    with pytest.raises(TooManyRequestsError) as exc:
        await limiter.ensure_allowed("a@vidu.com")

    assert exc.value.status_code == 429
    assert exc.value.details == {"retry_after_seconds": 900}


async def test_window_starts_on_first_failure_only():
    limiter, store = make()
    await limiter.record_failure("a@vidu.com")
    store.ttls["login_failures:a@vidu.com"] = 100  # time passes
    await limiter.record_failure("a@vidu.com")
    assert store.ttls["login_failures:a@vidu.com"] == 100


async def test_counter_is_per_email_and_case_insensitive():
    limiter, _ = make()
    for _ in range(3):
        await limiter.record_failure("A@Vidu.com")

    with pytest.raises(TooManyRequestsError):
        await limiter.ensure_allowed("a@vidu.com")
    await limiter.ensure_allowed("other@vidu.com")  # does not raise


async def test_successful_login_resets_the_counter():
    limiter, _ = make()
    for _ in range(2):
        await limiter.record_failure("a@vidu.com")
    await limiter.reset("a@vidu.com")
    for _ in range(2):
        await limiter.record_failure("a@vidu.com")
    await limiter.ensure_allowed("a@vidu.com")  # does not raise


async def test_fails_open_when_redis_is_down():
    limiter, _ = make(BrokenStore())
    await limiter.record_failure("a@vidu.com")
    await limiter.ensure_allowed("a@vidu.com")  # does not raise
