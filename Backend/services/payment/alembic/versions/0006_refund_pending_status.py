"""payment.transactions.status: allow REFUND_PENDING

Compensating transaction of the VIP saga: when Account cannot grant VIP for
a payment that already succeeded (the user was deleted in the meantime), it
publishes `vip.grant_failed` and Payment moves the transaction from SUCCESS
to REFUND_PENDING, so the money is flagged to be returned instead of being
silently kept.

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-17
"""

from alembic import op

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None

SCHEMA = "payment"


def upgrade() -> None:
    op.drop_constraint("transactions_status_check", "transactions", schema=SCHEMA)
    op.create_check_constraint(
        "transactions_status_check",
        "transactions",
        "status IN ('PENDING', 'SUCCESS', 'FAILED', 'REFUND_PENDING')",
        schema=SCHEMA,
    )


def downgrade() -> None:
    op.drop_constraint("transactions_status_check", "transactions", schema=SCHEMA)
    op.create_check_constraint(
        "transactions_status_check",
        "transactions",
        "status IN ('PENDING', 'SUCCESS', 'FAILED')",
        schema=SCHEMA,
    )
