"""Startup connection to RabbitMQ with retry and exponential backoff.

Services used to try exactly once at startup; if the broker was still
booting (container started, AMQP port not open yet), the outbox relay and
consumers stayed disabled until someone restarted the service, so events
were silently not consumed. Retrying with growing delays (1s, 2s, 4s, ...)
lets the service wait out a slow broker start instead.
"""

from __future__ import annotations

import asyncio
import logging

import aio_pika

logger = logging.getLogger(__name__)


async def connect_with_retry(
    url: str,
    *,
    attempts: int = 6,
    first_delay: float = 1.0,
    max_delay: float = 16.0,
    timeout: float = 5.0,
) -> aio_pika.abc.AbstractRobustConnection:
    """Raises the last error if the broker is still unreachable after
    `attempts` tries (about half a minute with the defaults)."""
    delay = first_delay
    for attempt in range(1, attempts + 1):
        try:
            return await aio_pika.connect_robust(url, timeout=timeout)
        except Exception as exc:
            if attempt == attempts:
                raise
            logger.warning(
                "RabbitMQ not reachable (attempt %d/%d): %s — retrying in %.0fs",
                attempt,
                attempts,
                exc,
                delay,
            )
            await asyncio.sleep(delay)
            delay = min(delay * 2, max_delay)
    raise RuntimeError("unreachable")  # pragma: no cover
