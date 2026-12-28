"""add roadmaps

Revision ID: c4e1f0a7d2b9
Revises: a9072b3502b4
Create Date: 2026-12-28 11:30:00

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "c4e1f0a7d2b9"
down_revision: str | Sequence[str] | None = "a9072b3502b4"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "roadmaps",
        sa.Column("user_id", sa.UUID(), primary_key=True),
        sa.Column("goal", sa.Text(), nullable=False),
        sa.Column("lesson_ids", postgresql.ARRAY(sa.UUID()), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        schema="learning",
    )


def downgrade() -> None:
    op.drop_table("roadmaps", schema="learning")
