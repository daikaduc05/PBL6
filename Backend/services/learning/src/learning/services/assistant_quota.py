"""How many messages each learner may still send the study coach today.

Every message costs money at the AI provider, so when Redis cannot be asked
the message is refused rather than let through uncounted.
"""

from __future__ import annotations

from datetime import datetime
from uuid import UUID
from zoneinfo import ZoneInfo

from pbl6_common.errors import AppError
from redis.asyncio import Redis
from redis.exceptions import RedisError

_TZ = ZoneInfo("Asia/Ho_Chi_Minh")
_KEY_TTL_SECONDS = 2 * 24 * 60 * 60


class AssistantLimitError(AppError):
    status_code = 429
    code = "ASSISTANT_LIMIT"


class AssistantUnavailableError(AppError):
    status_code = 503
    code = "ASSISTANT_UNAVAILABLE"


class AssistantQuota:
    def __init__(self, redis: Redis, daily_limit: int) -> None:
        self._redis = redis
        self.daily_limit = daily_limit

    @staticmethod
    def _key(user_id: UUID) -> str:
        return f"assistant:{user_id}:{datetime.now(_TZ):%Y-%m-%d}"

    async def remaining(self, user_id: UUID) -> int:
        try:
            used = int(await self._redis.get(self._key(user_id)) or 0)
        except RedisError as exc:
            raise AssistantUnavailableError("Trợ lý học tập đang tạm gián đoạn.") from exc
        return max(0, self.daily_limit - used)

    async def take(self, user_id: UUID) -> tuple[str, int]:
        """Count one message. Returns the key to refund and what is left."""
        key = self._key(user_id)
        try:
            used = int(await self._redis.incr(key))
            await self._redis.expire(key, _KEY_TTL_SECONDS)
            if used > self.daily_limit:
                await self._redis.decr(key)
        except RedisError as exc:
            raise AssistantUnavailableError("Trợ lý học tập đang tạm gián đoạn.") from exc
        if used > self.daily_limit:
            raise AssistantLimitError(
                f"Bạn đã dùng hết {self.daily_limit} tin nhắn hôm nay. Mai quay lại nhé."
            )
        return key, self.daily_limit - used

    async def refund(self, key: str) -> None:
        """Give a message back when the learner got no answer for it."""
        try:
            await self._redis.decr(key)
        except RedisError:
            pass
