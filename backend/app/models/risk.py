from datetime import datetime
from decimal import Decimal
from typing import Optional

from sqlalchemy import Boolean, DateTime, ForeignKey, Index, Integer, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class RiskConfigModel(Base):
    __tablename__ = "risk_config"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    w_margin: Mapped[Decimal] = mapped_column(Numeric(5, 2))
    w_trend: Mapped[Decimal] = mapped_column(Numeric(5, 2))
    w_deadline: Mapped[Decimal] = mapped_column(Numeric(5, 2))
    w_missed: Mapped[Decimal] = mapped_column(Numeric(5, 2))
    t_watch: Mapped[Decimal] = mapped_column(Numeric(5, 2))
    t_risk: Mapped[Decimal] = mapped_column(Numeric(5, 2))
    t_critical: Mapped[Decimal] = mapped_column(Numeric(5, 2))
    min_classes: Mapped[int] = mapped_column(Integer, default=8)
    condonation_floor_pct: Mapped[Decimal] = mapped_column(
        Numeric(5, 2), default=Decimal("65.00"), nullable=True
    )
    require_recommendation: Mapped[bool] = mapped_column(
        Boolean, default=True, nullable=True
    )
    collision_warning_threshold: Mapped[int] = mapped_column(
        Integer, default=3, nullable=True
    )
    notice_reach_threshold: Mapped[int] = mapped_column(
        Integer, default=100, nullable=True
    )
    notice_daily_rate_limit: Mapped[int] = mapped_column(
        Integer, default=20, nullable=True
    )
    leave_dl_counts_as_present: Mapped[bool] = mapped_column(
        Boolean, default=True, nullable=True, server_default="1"
    )
    leave_ml_counts_as_present: Mapped[bool] = mapped_column(
        Boolean, default=True, nullable=True, server_default="1"
    )
    timetable_default_periods: Mapped[Optional[int]] = mapped_column(Integer, default=8, nullable=True)
    timetable_default_duration_min: Mapped[Optional[int]] = mapped_column(Integer, default=60, nullable=True)
    updated_by: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    change_reason: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    created_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    version: Mapped[str] = mapped_column(String(50))


class RiskSnapshotModel(Base):
    __tablename__ = "risk_snapshots"
    __table_args__ = (
        Index("ix_risk_snapshots_student_computed", "student_id", "computed_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    student_id: Mapped[int] = mapped_column(Integer, ForeignKey("students.user_id"))
    computed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    score: Mapped[Decimal] = mapped_column(Numeric(5, 2))
    band: Mapped[str] = mapped_column(String(20))
    worst_course_id: Mapped[int] = mapped_column(Integer, ForeignKey("courses.id"))
    config_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("risk_config.id")
    )
