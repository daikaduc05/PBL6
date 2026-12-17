"""Unit tests for the RabbitMQ startup retry (no real broker)."""

from __future__ import annotations

import pytest
from pbl6_common.events import connection as conn_module


async def test_retries_until_the_broker_accepts(monkeypatch):
    calls, sleeps = [], []

    async def fake_connect(url, timeout):
        calls.append(url)
        if len(calls) < 3:
            raise ConnectionRefusedError("not yet")
        return "connected"

    async def fake_sleep(seconds):
        sleeps.append(seconds)

    monkeypatch.setattr(conn_module.aio_pika, "connect_robust", fake_connect)
    monkeypatch.setattr(conn_module.asyncio, "sleep", fake_sleep)

    result = await conn_module.connect_with_retry("amqp://x", attempts=5)

    assert result == "connected"
    assert len(calls) == 3
    assert sleeps == [1.0, 2.0]  # exponential backoff


async def test_gives_up_after_the_last_attempt(monkeypatch):
    sleeps = []

    async def always_down(url, timeout):
        raise ConnectionRefusedError("down")

    async def fake_sleep(seconds):
        sleeps.append(seconds)

    monkeypatch.setattr(conn_module.aio_pika, "connect_robust", always_down)
    monkeypatch.setattr(conn_module.asyncio, "sleep", fake_sleep)

    with pytest.raises(ConnectionRefusedError):
        await conn_module.connect_with_retry("amqp://x", attempts=6, max_delay=4.0)

    assert sleeps == [1.0, 2.0, 4.0, 4.0, 4.0]  # capped at max_delay
