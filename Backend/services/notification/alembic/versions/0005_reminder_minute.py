"""add notification.settings.reminder_minute — remind at HH:MM, not just HH:00

Default 0 keeps every existing row reminding at the hour it already chose.

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-26
"""

import sqlalchemy as sa
from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None

SCHEMA = "notification"
INDEX_WHERE = sa.text("enable_daily_reminder = true")


def upgrade() -> None:
    op.add_column(
        "settings",
        sa.Column(
            "reminder_minute", sa.SmallInteger(), nullable=False, server_default=sa.text("0")
        ),
        schema=SCHEMA,
    )
    op.create_check_constraint(
        "settings_reminder_minute_check",
        "settings",
        "reminder_minute >= 0 AND reminder_minute <= 59",
        schema=SCHEMA,
    )
    # The scheduler now looks people up by (hour, minute).
    op.drop_index("settings_reminder_hour_idx", table_name="settings", schema=SCHEMA)
    op.create_index(
        "settings_reminder_time_idx",
        "settings",
        ["reminder_hour", "reminder_minute"],
        unique=False,
        schema=SCHEMA,
        postgresql_where=INDEX_WHERE,
    )


def downgrade() -> None:
    op.drop_index("settings_reminder_time_idx", table_name="settings", schema=SCHEMA)
    op.create_index(
        "settings_reminder_hour_idx",
        "settings",
        ["reminder_hour"],
        unique=False,
        schema=SCHEMA,
        postgresql_where=INDEX_WHERE,
    )
    op.drop_constraint("settings_reminder_minute_check", "settings", schema=SCHEMA)
    op.drop_column("settings", "reminder_minute", schema=SCHEMA)
