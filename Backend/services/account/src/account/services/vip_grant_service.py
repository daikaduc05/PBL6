"""T26 — grants/extends VIP from a consumed `payment.succeeded` event.

Idempotent by construction: `already_processed` is checked first (cheap,
avoids re-granting on the common case), but the real guarantee is the
primary key on `processed_events.event_id` — if two deliveries of the same
event somehow race past that check, the loser's `mark_processed` insert
raises `IntegrityError`, the caller's transaction rolls back, and nothing
is double-applied. See ProcessedEventRepository's docstring.

VIP time stacks rather than resets: a user who is already VIP with time
left gets `duration_days` added on top of their current expiry; a
lapsed/non-VIP user gets `duration_days` from now. This matters for anyone
who buys a second plan before their first one runs out.

Saga compensation: this is the second local transaction of the VIP saga
(Payment SUCCESS -> Account grants VIP). The payment is already committed in
Payment's own database, so it cannot be rolled back. When the grant can
never succeed — the user no longer exists or was deleted after paying —
this step publishes `vip.grant_failed` instead, and Payment runs the
compensating transaction (SUCCESS -> REFUND_PENDING). Transient errors
(database down, ...) still raise so the consumer retries and, at worst,
dead-letters the message.
"""

from __future__ import annotations

import logging
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy.exc import IntegrityError

from account.events.publisher import EventPublisherProtocol
from account.repositories.protocols import (
    ProcessedEventRepositoryProtocol,
    UserRepositoryProtocol,
)

logger = logging.getLogger(__name__)


class VipGrantService:
    def __init__(
        self,
        users: UserRepositoryProtocol,
        processed_events: ProcessedEventRepositoryProtocol,
        publisher: EventPublisherProtocol,
    ):
        self._users = users
        self._processed_events = processed_events
        self._publisher = publisher

    async def handle_payment_succeeded(
        self,
        *,
        event_id: uuid.UUID,
        event_type: str,
        user_id: uuid.UUID,
        duration_days: int,
        transaction_id: uuid.UUID | None = None,
    ) -> None:
        if await self._processed_events.already_processed(event_id):
            return  # redelivery of an event we've already applied — no-op

        user = await self._users.get_by_id(user_id)
        if user is None or user.deleted_at is not None:
            reason = "USER_NOT_FOUND" if user is None else "USER_DELETED"
            logger.warning(
                "vip grant impossible (%s) for user_id=%s transaction_id=%s — compensating",
                reason,
                user_id,
                transaction_id,
            )
            await self._publisher.publish(
                "vip.grant_failed",
                {
                    "transaction_id": str(transaction_id) if transaction_id else None,
                    "user_id": str(user_id),
                    "reason": reason,
                },
            )
            await self._mark_processed(event_id, event_type)
            return

        now = datetime.now(UTC)
        base = now
        if user.is_vip and user.vip_expired_at is not None and user.vip_expired_at > now:
            base = user.vip_expired_at
        user.is_vip = True
        user.vip_expired_at = base + timedelta(days=duration_days)
        await self._users.save(user)
        await self._mark_processed(event_id, event_type)

    async def _mark_processed(self, event_id: uuid.UUID, event_type: str) -> None:
        try:
            await self._processed_events.mark_processed(event_id=event_id, event_type=event_type)
        except IntegrityError:
            # Lost a race with a concurrent delivery of the same event —
            # the caller's transaction rolls back, so the VIP mutation
            # above never persists either. Treat as already-handled.
            pass
