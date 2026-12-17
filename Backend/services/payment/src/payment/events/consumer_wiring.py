"""Wires the generic consumer (pbl6_common.events) to `vip.grant_failed`, the
event that triggers the VIP saga's compensating transaction. Each message
gets its own DB session/transaction.
"""

from __future__ import annotations

import logging
import uuid

from pbl6_common.events import EventEnvelope
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from payment.repositories.transaction_repository import TransactionRepository
from payment.services.refund_service import RefundService

logger = logging.getLogger(__name__)

QUEUE_NAME = "payment.events"
ROUTING_KEYS = ["vip.grant_failed"]


def make_vip_grant_failed_handler(session_factory: async_sessionmaker[AsyncSession]):
    async def handle(envelope: EventEnvelope) -> None:
        if envelope.event_type != "vip.grant_failed":
            logger.info("payment.events: ignoring unrecognised event_type %s", envelope.event_type)
            return

        raw_txn = envelope.data.get("transaction_id")
        if not raw_txn:
            logger.warning("vip.grant_failed without transaction_id: %s", envelope.event_id)
            return

        async with session_factory() as session:
            service = RefundService(TransactionRepository(session))
            await service.handle_vip_grant_failed(
                transaction_id=uuid.UUID(str(raw_txn)),
                reason=str(envelope.data.get("reason", "")),
            )
            await session.commit()

    return handle
