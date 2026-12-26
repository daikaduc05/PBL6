import pytest
from pbl6_common.security import LockedUserDenylist


class FakeRedis:
    def __init__(self):
        self.data: dict[str, tuple[str, int | None]] = {}

    async def set(self, key, value, ex=None):
        self.data[key] = (value, ex)

    async def exists(self, key):
        return int(key in self.data)

    async def delete(self, key):
        self.data.pop(key, None)


@pytest.mark.asyncio
async def test_add_contains_remove():
    redis = FakeRedis()
    denylist = LockedUserDenylist(redis)  # type: ignore[arg-type]
    await denylist.add("u1", ttl_seconds=900)
    assert redis.data == {"locked_user:u1": ("1", 900)}
    assert await denylist.contains("u1")
    assert not await denylist.contains("u2")
    await denylist.remove("u1")
    assert not await denylist.contains("u1")


@pytest.mark.asyncio
async def test_zero_ttl_adds_nothing():
    redis = FakeRedis()
    await LockedUserDenylist(redis).add("u1", ttl_seconds=0)  # type: ignore[arg-type]
    assert redis.data == {}
