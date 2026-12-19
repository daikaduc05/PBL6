"""Compensating transaction of the VIP saga.

The saga is two local transactions in two services' own databases:
  1. Payment: PENDING -> SUCCESS, publishes `payment.succeeded`
  2. Account: grants VIP
Step 1 is already committed when step 2 runs, so it cannot be rolled back.
When step 2 can never succeed, Account publishes `vip.grant_failed` and this
service undoes step 1's business effect: SUCCESS -> REFUND_PENDING, i.e. the
money is flagged to be returned to the customer.

Idempotent by state: only a SUCCESS transaction moves, so a redelivered
event finds REFUND_PENDING and does nothing.
"""

from __future__ import annotations

import logging
import uuid

from payment.repositories.protocols import TransactionRepositoryProtocol

logger = logging.getLogger(__name__)


class RefundService:
    def __init__(self, transactions: TransactionRepositoryProtocol):
        self._transactions = transactions

    async def handle_vip_grant_failed(self, *, transaction_id: uuid.UUID, reason: str) -> bool:
        """Returns True when the transaction was moved to REFUND_PENDING."""
        transaction = await self._transactions.get_by_id(transaction_id)
        if transaction is None:
            logger.warning("vip.grant_failed for unknown transaction_id=%s", transaction_id)
            return False
        if transaction.status != "SUCCESS":
            return False  # already compensated, or never succeeded

        transaction.status = "REFUND_PENDING"
        await self._transactions.save(transaction)
        logger.warning(
            "saga compensation: transaction %s -> REFUND_PENDING (%s), amount=%s",
            transaction_id,
            reason,
            transaction.amount,
        )
        return True
