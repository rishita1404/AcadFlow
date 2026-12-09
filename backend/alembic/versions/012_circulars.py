"""Add circulars, circular_departments, circular_recipients, circular_revisions tables

Revision ID: 012_circulars
Revises: 011_user_phone_token_version
Create Date: 2026-12-08 20:40:00.000000
"""

from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op

revision: str = "012_circulars"
down_revision: Union[str, None] = "011_user_phone_token_version"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "circulars",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("circular_number", sa.String(length=40), nullable=True),
        sa.Column("number_scope", sa.String(length=20), nullable=False),
        sa.Column("number_year", sa.Integer(), nullable=False),
        sa.Column("number_seq", sa.Integer(), nullable=True),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("category", sa.String(length=30), nullable=False),
        sa.Column("priority", sa.String(length=20), nullable=False),
        sa.Column("recipient_type", sa.String(length=20), nullable=False),
        sa.Column("is_all_departments", sa.Boolean(), nullable=False, server_default="0"),
        sa.Column("programme_filter", sa.String(length=100), nullable=True),
        sa.Column("batch_filter", sa.String(length=20), nullable=True),
        sa.Column("semester_id_filter", sa.Integer(), nullable=True),
        sa.Column("effective_date", sa.Date(), nullable=False),
        sa.Column("expires_at", sa.Date(), nullable=True),
        sa.Column("links_json", sa.Text(), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("revision_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_by", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("withdrawn_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"]),
        sa.ForeignKeyConstraint(["semester_id_filter"], ["semesters.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("circular_number", name="uq_circular_number"),
    )
    op.create_index("ix_circulars_circular_number", "circulars", ["circular_number"])
    op.create_index("ix_circulars_status", "circulars", ["status"])
    op.create_index("ix_circulars_created_by", "circulars", ["created_by"])

    op.create_table(
        "circular_departments",
        sa.Column("circular_id", sa.Integer(), nullable=False),
        sa.Column("department_id", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(["circular_id"], ["circulars.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["department_id"], ["departments.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("circular_id", "department_id"),
    )

    op.create_table(
        "circular_recipients",
        sa.Column("circular_id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("delivered_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["circular_id"], ["circulars.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("circular_id", "user_id"),
    )
    op.create_index("ix_circular_recipients_user", "circular_recipients", ["user_id"])

    op.create_table(
        "circular_revisions",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("circular_id", sa.Integer(), nullable=False),
        sa.Column("revision_no", sa.Integer(), nullable=False),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("category", sa.String(length=30), nullable=False),
        sa.Column("priority", sa.String(length=20), nullable=False),
        sa.Column("effective_date", sa.Date(), nullable=False),
        sa.Column("expires_at", sa.Date(), nullable=True),
        sa.Column("links_json", sa.Text(), nullable=True),
        sa.Column("edit_note", sa.String(length=255), nullable=True),
        sa.Column("edited_by", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["circular_id"], ["circulars.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["edited_by"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_circular_revisions_circular_id", "circular_revisions", ["circular_id"])


def downgrade() -> None:
    op.drop_table("circular_revisions")
    op.drop_table("circular_recipients")
    op.drop_table("circular_departments")
    op.drop_table("circulars")
