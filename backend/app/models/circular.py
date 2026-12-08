from datetime import date, datetime, timezone
from typing import Optional

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class CircularModel(Base):
    __tablename__ = "circulars"
    __table_args__ = (
        CheckConstraint(
            "category IN ('academic', 'examination', 'event', 'administrative', 'holiday')",
            name="check_circular_category",
        ),
        CheckConstraint(
            "priority IN ('normal', 'important')",
            name="check_circular_priority",
        ),
        CheckConstraint(
            "recipient_type IN ('students', 'faculty', 'both')",
            name="check_circular_recipient_type",
        ),
        CheckConstraint(
            "status IN ('draft', 'published', 'withdrawn')",
            name="check_circular_status",
        ),
        UniqueConstraint("circular_number", name="uq_circular_number"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    circular_number: Mapped[Optional[str]] = mapped_column(String(40), nullable=True, index=True)
    number_scope: Mapped[str] = mapped_column(String(20), nullable=False)
    number_year: Mapped[int] = mapped_column(Integer, nullable=False)
    number_seq: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)

    title: Mapped[str] = mapped_column(String(255), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    category: Mapped[str] = mapped_column(String(30), nullable=False, default="academic")
    priority: Mapped[str] = mapped_column(String(20), nullable=False, default="normal")
    recipient_type: Mapped[str] = mapped_column(String(20), nullable=False, default="both")
    is_all_departments: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    programme_filter: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    batch_filter: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    semester_id_filter: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("semesters.id"), nullable=True
    )

    effective_date: Mapped[date] = mapped_column(Date, nullable=False)
    expires_at: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    links_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="draft", index=True)

    revision_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_by: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )
    published_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    withdrawn_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)


class CircularDepartmentModel(Base):
    __tablename__ = "circular_departments"

    circular_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("circulars.id", ondelete="CASCADE"), primary_key=True
    )
    department_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("departments.id", ondelete="CASCADE"), primary_key=True
    )


class CircularRecipientModel(Base):
    __tablename__ = "circular_recipients"
    __table_args__ = (Index("ix_circular_recipients_user", "user_id"),)

    circular_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("circulars.id", ondelete="CASCADE"), primary_key=True
    )
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    delivered_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    read_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)


class CircularRevisionModel(Base):
    __tablename__ = "circular_revisions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    circular_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("circulars.id", ondelete="CASCADE"), nullable=False, index=True
    )
    revision_no: Mapped[int] = mapped_column(Integer, nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    category: Mapped[str] = mapped_column(String(30), nullable=False)
    priority: Mapped[str] = mapped_column(String(20), nullable=False)
    effective_date: Mapped[date] = mapped_column(Date, nullable=False)
    expires_at: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    links_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    edit_note: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    edited_by: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )
