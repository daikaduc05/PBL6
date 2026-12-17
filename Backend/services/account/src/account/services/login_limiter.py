"""Brute-force protection for login (service policy: rate limiting).

Counts failed logins per email in Redis. After `max_failures` failures inside
`window_seconds`, further attempts for that email are refused with 429 until
the window ends, even with the right password, so a password cannot be
guessed by trying many times. A successful login clears the counter.

Fails open: if Redis is unreachable, logins still work (the limiter only
logs). Availability of login matters more than this one protection.
"""

from __future__ import annotations

import logging
from typing import Any

from pbl6_common.errors import TooManyRequestsError

logger = logging.getLogger(__name__)


class LoginAttemptLimiter:
    _PREFIX = "login_failures:"

    def __init__(self, store: Any, *, max_failures: int, window_seconds: int):
        """`store` is redis.asyncio.Redis (decode_responses=True) in
        production; only get/incr/expire/ttl/delete are used, so a unit test
        can pass any object with those async methods."""
        self._store = store
        self._max = max_failures
        self._window = window_seconds

    def _key(self, email: str) -> str:
        return self._PREFIX + email.strip().lower()

    async def ensure_allowed(self, email: str) -> None:
        key = self._key(email)
        try:
            count = int(await self._store.get(key) or 0)
            if count < self._max:
                return
            retry_after = max(await self._store.ttl(key), 1)
        except TooManyRequestsError:
            raise
        except Exception:
            logger.exception("login limiter unavailable, allowing attempt")
            return
        minutes = (retry_after + 59) // 60
        raise TooManyRequestsError(
            f"Bạn đã nhập sai quá {self._max} lần. Vui lòng thử lại sau {minutes} phút.",
            details={"retry_after_seconds": retry_after},
        )

    async def record_failure(self, email: str) -> None:
        key = self._key(email)
        try:
            count = await self._store.incr(key)
            if count == 1:
                await self._store.expire(key, self._window)
        except Exception:
            logger.exception("login limiter unavailable, failure not counted")

    async def reset(self, email: str) -> None:
        try:
            await self._store.delete(self._key(email))
        except Exception:
            logger.exception("login limiter unavailable, counter not cleared")
