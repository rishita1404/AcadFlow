"""
Academic Pressure Forecast Service — AcadFlow (PRD Module F)

Computes per-day academic pressure for a student over a given month:

    pressure(day) = sum(weight of deadlines due that day)
                  + lookahead_factor * sum(weight of deadlines due in D+1..D+lookahead_days)
                  + must_attend_points (if Must attend)
                  + heavy_day_points (if class_count >= heavy_day_class_threshold)

Default weights (configurable via PressureConfig):
  - exam: 4
  - review: 3
  - assignment: 2
  - lab file: 2
  - notice deadline: 1

Levels:
  - 0 (none): score == 0
  - 1 (low): 0 < score < 3
  - 2 (medium): 3 <= score < 6
  - 3 (high): score >= 6

Read-only service: never writes to risk_snapshots or clears dash:{student_id}.
"""

from __future__ import annotations

from calendar import monthrange
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone
from typing import Dict, List, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import (
    AssignmentModel,
    ClassSessionModel,
    CourseModel,
    EnrolmentModel,
    HolidayModel,
    SubmissionModel,
)
from app.models.course import CourseStaffModel
from app.models.notice import NoticeDeadlineModel, NoticeModel, NoticeRecipientModel
from app.models.timetable import TimetableSlotModel, TimetableVersionModel
from app.models.user import StudentModel, UserModel
from app.services.buffer import DEFAULT_THRESHOLD, compute_attendance_buffer
from app.services.risk_data import get_attendance_inputs, load_risk_config


# ─────────────────────────────────────────────────────────────────────────────
# Configuration (not hard-coded)
# ─────────────────────────────────────────────────────────────────────────────


@dataclass(frozen=True)
class PressureConfig:
    weights: Dict[str, float] = field(
        default_factory=lambda: {
            "exam": 4.0,
            "review": 3.0,
            "assignment": 2.0,
            "lab file": 2.0,
            "notice deadline": 1.0,
        }
    )
    lookahead_factor: float = 0.5
    lookahead_days: int = 3
    heavy_day_class_threshold: int = 4
    heavy_day_points: float = 1.0
    must_attend_points: float = 1.0
    level_medium_min: float = 3.0
    level_high_min: float = 6.0


DEFAULT_PRESSURE_CONFIG = PressureConfig()


def _format_points(val: float) -> str:
    return str(int(val)) if float(val).is_integer() else f"{val:g}"


def _classify_level(score: float, cfg: PressureConfig) -> tuple[int, str]:
    if score <= 0:
        return 0, "none"
    if score < cfg.level_medium_min:
        return 1, "low"
    if score < cfg.level_high_min:
        return 2, "medium"
    return 3, "high"


# ─────────────────────────────────────────────────────────────────────────────
# Internal item representation
# ─────────────────────────────────────────────────────────────────────────────


@dataclass
class _DeadlineItem:
    id: int
    course: Optional[str]
    course_id: Optional[int]
    title: str
    kind: str
    due_at: str
    due_date: date
    status: str
    source: str  # 'assignment' | 'notice'
    weight: float
    counts: bool


# ─────────────────────────────────────────────────────────────────────────────
# Core PRD Forecast Computation
# ─────────────────────────────────────────────────────────────────────────────


def compute_forecast(
    db: Session,
    student_id: int,
    year: int,
    month: int,
    config: PressureConfig = DEFAULT_PRESSURE_CONFIG,
) -> dict:
    """
    Compute the PRD Module F monthly academic pressure forecast for a student.
    Returns a dict matching MonthlyForecastOut.
    """
    first_day = date(year, month, 1)
    last_day_num = monthrange(year, month)[1]
    last_day = date(year, month, last_day_num)
    look_ahead_end = last_day + timedelta(days=config.lookahead_days)

    # ── Enrolled courses (or staff courses fallback) ──────────────────────────
    enrolled_course_ids: list[int] = list(
        db.scalars(
            select(EnrolmentModel.course_id).where(
                EnrolmentModel.student_id == student_id
            )
        ).all()
    )
    if not enrolled_course_ids:
        enrolled_course_ids = list(
            db.scalars(
                select(CourseStaffModel.course_id).where(
                    CourseStaffModel.user_id == student_id
                )
            ).all()
        )
    if not enrolled_course_ids:
        enrolled_course_ids = list(db.scalars(select(CourseModel.id)).all())

    is_student = db.get(StudentModel, student_id) is not None

    courses: dict[int, CourseModel] = {}
    if enrolled_course_ids:
        for c in db.scalars(
            select(CourseModel).where(CourseModel.id.in_(enrolled_course_ids))
        ).all():
            courses[c.id] = c

    # ── Assignments in [first_day, look_ahead_end] ────────────────────────────
    assignments = (
        db.scalars(
            select(AssignmentModel).where(
                AssignmentModel.course_id.in_(enrolled_course_ids),
                AssignmentModel.is_published == True,  # noqa: E712
                AssignmentModel.due_at >= datetime(year, month, 1, tzinfo=timezone.utc) - timedelta(days=1),
                AssignmentModel.due_at <= datetime(look_ahead_end.year, look_ahead_end.month, look_ahead_end.day, 23, 59, 59, tzinfo=timezone.utc),
            )
        ).all()
        if enrolled_course_ids
        else []
    )

    asgn_ids = [a.id for a in assignments]
    submitted_map: dict[int, str] = {}
    if asgn_ids:
        for s in db.scalars(
            select(SubmissionModel).where(
                SubmissionModel.assignment_id.in_(asgn_ids),
                SubmissionModel.student_id == student_id,
            )
        ).all():
            submitted_map[s.assignment_id] = s.status

    deadline_items: list[_DeadlineItem] = []
    for a in assignments:
        due_dt = a.due_at
        if due_dt.tzinfo is None:
            due_dt = due_dt.replace(tzinfo=timezone.utc)
        due_d = due_dt.date()
        sub_status = submitted_map.get(a.id, "not_submitted")
        counts = sub_status not in ("on_time", "late", "excused")
        kind_key = (a.kind or "assignment").lower()
        weight = config.weights.get(kind_key, config.weights.get("assignment", 2.0))
        c_obj = courses.get(a.course_id)
        deadline_items.append(
            _DeadlineItem(
                id=a.id,
                course=c_obj.code if c_obj else None,
                course_id=a.course_id,
                title=a.title,
                kind=a.kind or "assignment",
                due_at=due_dt.isoformat(),
                due_date=due_d,
                status=sub_status,
                source="assignment",
                weight=weight,
                counts=counts,
            )
        )

    # ── Notice deadlines for this student ─────────────────────────────────────
    recipient_rows = db.scalars(
        select(NoticeRecipientModel).where(NoticeRecipientModel.user_id == student_id)
    ).all()
    rec_map = {r.notice_id: r for r in recipient_rows}
    if rec_map:
        notices_by_id = {
            n.id: n
            for n in db.scalars(
                select(NoticeModel).where(
                    NoticeModel.id.in_(list(rec_map.keys())),
                    NoticeModel.status != "archived",
                )
            ).all()
        }
        notice_deadlines = db.scalars(
            select(NoticeDeadlineModel).where(
                NoticeDeadlineModel.notice_id.in_(list(notices_by_id.keys()))
            )
        ).all()
        for nd in notice_deadlines:
            rec = rec_map.get(nd.notice_id)
            if not rec:
                continue
            try:
                nd_dt = datetime.fromisoformat(nd.at.replace("Z", "+00:00"))
                nd_date = nd_dt.date()
            except ValueError:
                try:
                    nd_date = date.fromisoformat(nd.at[:10])
                except ValueError:
                    continue
            if not (first_day <= nd_date <= look_ahead_end):
                continue
            is_done = rec.done_at is not None or (rec.reason or "").lower() == "not_relevant"
            status_str = "done" if is_done else "not_submitted"
            weight = config.weights.get("notice deadline", 1.0)
            deadline_items.append(
                _DeadlineItem(
                    id=nd.id,
                    course=None,
                    course_id=None,
                    title=nd.label,
                    kind="notice deadline",
                    due_at=nd.at,
                    due_date=nd_date,
                    status=status_str,
                    source="notice",
                    weight=weight,
                    counts=not is_done,
                )
            )

    # ── Timetable slot times (for enriching class start/end) ──────────────────
    user_obj = db.get(UserModel, student_id)
    user_dept_id = user_obj.department_id if user_obj else None
    slot_time_map: dict[tuple[int, int], list[dict]] = {}
    version_q = select(TimetableVersionModel).where(TimetableVersionModel.status == "published")
    if user_dept_id is not None:
        version_q = version_q.where(TimetableVersionModel.department_id == user_dept_id)
    pub_version = db.scalars(version_q.order_by(TimetableVersionModel.id.desc())).first()
    if pub_version and enrolled_course_ids:
        slots = db.scalars(
            select(TimetableSlotModel).where(
                TimetableSlotModel.version_id == pub_version.id,
                TimetableSlotModel.course_id.in_(enrolled_course_ids),
            )
        ).all()
        for sl in slots:
            slot_time_map.setdefault((sl.course_id, sl.day), []).append(
                {
                    "course_id": sl.course_id,
                    "course": courses[sl.course_id].code if sl.course_id in courses else f"C{sl.course_id}",
                    "start": sl.start_time or "09:00",
                    "end": sl.end_time or "10:00",
                }
            )

    # ── Class sessions this month ─────────────────────────────────────────────
    sessions = (
        db.scalars(
            select(ClassSessionModel).where(
                ClassSessionModel.course_id.in_(enrolled_course_ids),
                ClassSessionModel.held_on >= first_day,
                ClassSessionModel.held_on <= last_day,
                ClassSessionModel.is_cancelled == False,  # noqa: E712
            )
        ).all()
        if enrolled_course_ids
        else []
    )
    sessions_by_date: dict[date, list[ClassSessionModel]] = {}
    for s in sessions:
        sessions_by_date.setdefault(s.held_on, []).append(s)

    # ── Holidays this month (institutional only; leave plans do NOT affect forecast) ──
    inst_holidays = db.scalars(
        select(HolidayModel).where(
            HolidayModel.holiday_date >= first_day,
            HolidayModel.holiday_date <= last_day,
        )
    ).all()
    holiday_map: dict[date, str] = {h.holiday_date: h.label for h in inst_holidays}

    # ── Course buffers (reusing existing buffer function) ─────────────────────
    risk_cfg, _ = load_risk_config(db)
    course_buffers: dict[int, Optional[int]] = {}
    if is_student:
        for cid in enrolled_course_ids:
            try:
                att = get_attendance_inputs(db, student_id, cid)
                if att["total_classes"] <= 0:
                    course_buffers[cid] = None
                    continue
                buf = compute_attendance_buffer(
                    attended=att["attended"],
                    held=att["held"],
                    total_classes=att["total_classes"],
                    threshold=DEFAULT_THRESHOLD,
                    min_classes=risk_cfg.min_classes,
                    holiday_count=att["holiday_count"],
                )
                course_buffers[cid] = buf["buffer"]
            except Exception:
                course_buffers[cid] = None

    # ── Build per-day forecast ────────────────────────────────────────────────
    today = date.today()
    days_out: list[dict] = []
    total_month_deadlines = 0
    must_attend_dates: list[str] = []

    for day_num in range(1, last_day_num + 1):
        cur_date = date(year, month, day_num)
        is_weekend = cur_date.weekday() >= 5
        holiday_label = holiday_map.get(cur_date)
        is_holiday = holiday_label is not None

        if is_holiday:
            day_type = "holiday"
        elif is_weekend:
            day_type = "weekend"
        else:
            day_type = "working"

        # Classes on cur_date (use actual ClassSessionModel if present; else timetable slots for future working days)
        day_classes: list[dict] = []
        day_course_counts: dict[int, int] = {}
        day_sessions = sessions_by_date.get(cur_date, [])
        if day_sessions:
            # Group by course_id to match timetable slot times cleanly
            seen_per_course: dict[int, int] = {}
            for s in day_sessions:
                idx = seen_per_course.get(s.course_id, 0)
                seen_per_course[s.course_id] = idx + 1
                day_course_counts[s.course_id] = day_course_counts.get(s.course_id, 0) + 1
                slots_for_day = slot_time_map.get((s.course_id, cur_date.weekday()), [])
                if idx < len(slots_for_day):
                    day_classes.append(
                        {
                            "course": slots_for_day[idx]["course"],
                            "start": slots_for_day[idx]["start"],
                            "end": slots_for_day[idx]["end"],
                        }
                    )
                else:
                    c_obj = courses.get(s.course_id)
                    day_classes.append(
                        {
                            "course": c_obj.code if c_obj else f"C{s.course_id}",
                            "start": "09:00",
                            "end": "10:00",
                        }
                    )
        elif day_type == "working" and cur_date >= today and slot_time_map:
            for cid in enrolled_course_ids:
                for sl in slot_time_map.get((cid, cur_date.weekday()), []):
                    day_classes.append(
                        {
                            "course": sl["course"],
                            "start": sl["start"],
                            "end": sl["end"],
                        }
                    )
                    day_course_counts[cid] = day_course_counts.get(cid, 0) + 1

        day_classes.sort(key=lambda c: (c["start"], c["course"]))
        class_count = len(day_classes)

        # Deadlines due on cur_date (all courses, both submitted and unsubmitted for display)
        due_today_items = [item for item in deadline_items if item.due_date == cur_date]
        deadlines_out = [
            {
                "id": item.id,
                "course": item.course,
                "title": item.title,
                "kind": item.kind,
                "due_at": item.due_at,
                "status": item.status,
                "source": item.source,
            }
            for item in due_today_items
        ]
        deadline_count = len(deadlines_out)
        total_month_deadlines += deadline_count

        # Weekends, holidays, and days with no class and nothing due return level 0, no Must attend
        due_soon_items = [
            item
            for item in deadline_items
            if item.counts and 1 <= (item.due_date - cur_date).days <= config.lookahead_days
        ]

        if is_weekend or is_holiday or (class_count == 0 and deadline_count == 0 and len(due_soon_items) == 0):
            days_out.append(
                {
                    "date": cur_date.isoformat(),
                    "day_type": day_type,
                    "holiday_label": holiday_label,
                    "level": 0,
                    "level_label": "none",
                    "score": 0.0,
                    "must_attend": False,
                    "class_count": 0 if (is_weekend or is_holiday) else class_count,
                    "deadline_count": deadline_count,
                    "breakdown": [],
                    "classes": [] if (is_weekend or is_holiday) else day_classes,
                    "deadlines": deadlines_out,
                }
            )
            continue

        breakdown: list[dict] = []

        # 1. Deadlines due today
        for item in due_today_items:
            if not item.counts:
                continue
            pts = round(item.weight, 2)
            breakdown.append(
                {
                    "kind": "due_today",
                    "points": pts,
                    "label": f"{item.title} due today",
                    "course": item.course,
                }
            )

        # 2. Deadlines due soon (D+1..D+3)
        for item in due_soon_items:
            days_until = (item.due_date - cur_date).days
            pts = round(item.weight * config.lookahead_factor, 2)
            breakdown.append(
                {
                    "kind": "due_soon",
                    "points": pts,
                    "label": f"{item.title} due in {days_until} day{'s' if days_until > 1 else ''}",
                    "course": item.course,
                }
            )

        # 3. Must attend rule:
        #    - An exam or review is held or due that day (unsubmitted), OR
        #    - For any course, buffer - classes_that_day_in_that_course < 0
        must_attend = False
        must_attend_reason = None
        must_attend_course = None

        exam_or_review_due = next(
            (
                item
                for item in due_today_items
                if item.counts and item.kind.lower() in ("exam", "review")
            ),
            None,
        )
        if exam_or_review_due:
            must_attend = True
            must_attend_course = exam_or_review_due.course
            must_attend_reason = f"Must attend: {exam_or_review_due.title} ({exam_or_review_due.kind}) today"
        else:
            for cid, cnt in day_course_counts.items():
                if cnt <= 0:
                    continue
                buf = course_buffers.get(cid)
                if buf is not None and (buf - cnt) < 0:
                    must_attend = True
                    c_obj = courses.get(cid)
                    cname = c_obj.code if c_obj else f"Course {cid}"
                    must_attend_course = cname
                    must_attend_reason = f"Must attend: {cname} buffer is {buf} and {cnt} class{'es' if cnt > 1 else ''} today"
                    break

        if must_attend:
            must_attend_dates.append(cur_date.isoformat())
            breakdown.append(
                {
                    "kind": "must_attend",
                    "points": config.must_attend_points,
                    "label": must_attend_reason,
                    "course": must_attend_course,
                }
            )

        # 4. Heavy class day (>= 4 classes)
        if class_count >= config.heavy_day_class_threshold:
            breakdown.append(
                {
                    "kind": "heavy_day",
                    "points": config.heavy_day_points,
                    "label": f"{config.heavy_day_class_threshold} or more classes today",
                    "course": None,
                }
            )

        score = round(sum(b["points"] for b in breakdown), 2)
        level, level_label = _classify_level(score, config)

        days_out.append(
            {
                "date": cur_date.isoformat(),
                "day_type": day_type,
                "holiday_label": holiday_label,
                "level": level,
                "level_label": level_label,
                "score": score,
                "must_attend": must_attend,
                "class_count": class_count,
                "deadline_count": deadline_count,
                "breakdown": breakdown,
                "classes": day_classes,
                "deadlines": deadlines_out,
            }
        )

    # ── Heaviest 7-day window in the month ────────────────────────────────────
    heaviest_week = {"start": first_day.isoformat(), "end": min(last_day, first_day + timedelta(days=6)).isoformat(), "score": 0.0}
    if days_out:
        best_sum = -1.0
        window = min(7, len(days_out))
        for i in range(0, len(days_out) - window + 1):
            w_slice = days_out[i : i + window]
            w_sum = round(sum(d["score"] for d in w_slice), 2)
            if w_sum > best_sum:
                best_sum = w_sum
                heaviest_week = {
                    "start": w_slice[0]["date"],
                    "end": w_slice[-1]["date"],
                    "score": w_sum,
                }

    return {
        "month": f"{year:04d}-{month:02d}",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "days": days_out,
        "summary": {
            "deadline_count": total_month_deadlines,
            "heaviest_week": heaviest_week,
            "must_attend_days": must_attend_dates,
        },
    }


# ─────────────────────────────────────────────────────────────────────────────
# Backward-compatible wrapper for legacy /me/pressure-forecast/{year}/{month}
# ─────────────────────────────────────────────────────────────────────────────


@dataclass
class DayPressure:
    date: str
    pressure_score: float
    deadline_pressure: float
    attendance_pressure: float
    exam_pressure: float
    day_type: str
    must_attend: bool
    assignments_due: List[Dict]
    has_class: bool
    attendance_record: Optional[str]
    is_student_holiday: bool
    is_institution_holiday: bool
    warnings: List[str]
    level: int = 0
    level_label: str = "none"
    breakdown: List[Dict] = field(default_factory=list)
    classes: List[Dict] = field(default_factory=list)


@dataclass
class MonthlyPressureSummary:
    year: int
    month: int
    avg_pressure_score: float
    max_pressure_score: float
    max_pressure_date: str
    high_pressure_days: int
    critical_days: int
    total_deadlines: int
    total_exams: int
    must_attend_days: int
    days: List[DayPressure]


def compute_monthly_pressure(
    db: Session,
    student_id: int,
    year: int,
    month: int,
) -> MonthlyPressureSummary:
    """Wrapper preserving legacy MonthlyPressureSummary while using PRD Module F scoring."""
    forecast = compute_forecast(db, student_id, year, month)
    days_output: list[DayPressure] = []
    for d in forecast["days"]:
        warnings = [b["label"] for b in d["breakdown"] if b["kind"] in ("must_attend", "due_today")]
        days_output.append(
            DayPressure(
                date=d["date"],
                pressure_score=d["score"],
                deadline_pressure=round(sum(b["points"] for b in d["breakdown"] if b["kind"] in ("due_today", "due_soon")), 2),
                attendance_pressure=round(sum(b["points"] for b in d["breakdown"] if b["kind"] in ("must_attend", "heavy_day")), 2),
                exam_pressure=0.0,
                day_type=d["day_type"],
                must_attend=d["must_attend"],
                assignments_due=d["deadlines"],
                has_class=d["class_count"] > 0,
                attendance_record=None,
                is_student_holiday=False,
                is_institution_holiday=d["day_type"] == "holiday",
                warnings=warnings,
                level=d["level"],
                level_label=d["level_label"],
                breakdown=d["breakdown"],
                classes=d["classes"],
            )
        )

    all_scores = [d.pressure_score for d in days_output]
    max_score = max(all_scores) if all_scores else 0.0
    max_day = next((d.date for d in days_output if d.pressure_score == max_score), "")
    avg_score = round(sum(all_scores) / len(all_scores), 2) if all_scores else 0.0
    return MonthlyPressureSummary(
        year=year,
        month=month,
        avg_pressure_score=avg_score,
        max_pressure_score=max_score,
        max_pressure_date=max_day,
        high_pressure_days=sum(1 for d in days_output if d.level >= 2),
        critical_days=sum(1 for d in days_output if d.level == 3),
        total_deadlines=forecast["summary"]["deadline_count"],
        total_exams=sum(1 for d in days_output for dl in d.assignments_due if dl["kind"].lower() == "exam"),
        must_attend_days=len(forecast["summary"]["must_attend_days"]),
        days=days_output,
    )
