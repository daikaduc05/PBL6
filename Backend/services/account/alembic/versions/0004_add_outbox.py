"""add account.outbox

Revision ID: 0004
Revises: 0003
Create Date: 2026-11-27
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Databases that ran Backend/db/06_roles_and_outbox.sql already have this
    # table while alembic_version still points at 0003, so skip the create
    # there instead of failing on "relation already exists".
    if sa.inspect(op.get_bind()).has_table("outbox", schema="account"):
        return
    op.create_table(
        "outbox",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column("aggregate_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("event_type", sa.Text(), nullable=False),
        sa.Column("payload", postgresql.JSONB(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=True),
        schema="account",
    )
    op.create_index(
        "account_outbox_unpublished_idx",
        "outbox",
        ["created_at"],
        schema="account",
        postgresql_where=sa.text("published_at IS NULL"),
    )


def downgrade() -> None:
    op.drop_index("account_outbox_unpublished_idx", table_name="outbox", schema="account")
    op.drop_table("outbox", schema="account")
