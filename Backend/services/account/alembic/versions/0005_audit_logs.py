"""add account.audit_logs (append-only audit trail of admin actions)

The trigger makes the table append-only at the database level: UPDATE and
DELETE raise an error, so a recorded action cannot be edited or erased.

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-17
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "audit_logs",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column("actor_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("action", sa.Text(), nullable=False),
        sa.Column("target_type", sa.Text(), nullable=False),
        sa.Column("target_id", sa.Text(), nullable=True),
        sa.Column("details", postgresql.JSONB(), nullable=True),
        sa.Column("result", sa.Text(), nullable=False),
        sa.Column("request_id", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.CheckConstraint("result IN ('SUCCESS', 'FAILED')", name="audit_logs_result_check"),
        schema="account",
    )
    op.create_index("audit_logs_created_at_idx", "audit_logs", ["created_at"], schema="account")
    op.create_index("audit_logs_actor_idx", "audit_logs", ["actor_id"], schema="account")
    op.execute(
        """
        CREATE FUNCTION account.audit_logs_append_only() RETURNS trigger AS $$
        BEGIN
            RAISE EXCEPTION 'account.audit_logs is append-only';
        END
        $$ LANGUAGE plpgsql
        """
    )
    op.execute(
        """
        CREATE TRIGGER audit_logs_no_update_delete
        BEFORE UPDATE OR DELETE ON account.audit_logs
        FOR EACH ROW EXECUTE FUNCTION account.audit_logs_append_only()
        """
    )


def downgrade() -> None:
    op.execute("DROP TRIGGER IF EXISTS audit_logs_no_update_delete ON account.audit_logs")
    op.execute("DROP FUNCTION IF EXISTS account.audit_logs_append_only()")
    op.drop_table("audit_logs", schema="account")
