"""Add admin console columns to users, courses, and risk_config

Revision ID: 013_admin_console
Revises: 012_circulars
Create Date: 2026-12-08 21:05:00.000000
"""

from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op

revision: str = "013_admin_console"
down_revision: Union[str, None] = "012_circulars"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default="1"),
    )
    op.add_column(
        "users",
        sa.Column("must_change_password", sa.Boolean(), nullable=False, server_default="0"),
    )
    op.add_column(
        "courses",
        sa.Column("sections_json", sa.String(length=255), nullable=True),
    )
    op.add_column("risk_config", sa.Column("timetable_default_periods", sa.Integer(), nullable=True))
    op.add_column("risk_config", sa.Column("timetable_default_duration_min", sa.Integer(), nullable=True))
    op.add_column("risk_config", sa.Column("updated_by", sa.Integer(), nullable=True))
    op.add_column("risk_config", sa.Column("change_reason", sa.String(length=255), nullable=True))
    op.add_column("risk_config", sa.Column("created_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column("risk_config", "created_at")
    op.drop_column("risk_config", "change_reason")
    op.drop_column("risk_config", "updated_by")
    op.drop_column("risk_config", "timetable_default_duration_min")
    op.drop_column("risk_config", "timetable_default_periods")
    op.drop_column("courses", "sections_json")
    op.drop_column("users", "must_change_password")
    op.drop_column("users", "is_active")
