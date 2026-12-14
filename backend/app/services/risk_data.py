"""
Risk Data Service — AcadFlow Risk Engine (Member 3: Raghav)

Handles all database queries needed to feed the pure calculation functions.
Keeps DB I/O separate from math so calculation functions stay unit-testable.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from typing import Optional

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import (
    AssignmentModel,
    AttendanceRecordModel,
    ClassSessionModel,
    CourseModel,
    EnrolmentModel,
    RiskConfigModel,
    RiskSnapshotModel,
    SubmissionModel,
)
from app.services.buffer import (
    DEFAULT_THRESHOLD,
    compute_attendance_buffer,
)
from app.services.risk import (
    DEFAULT_RISK_CONFIG,
    RiskConfig,
    RiskScoreResult,
    compute_risk_score,
)

# ──────────────────────────────────────────────────────────────────────────────
# Load RiskConfig from DB (with fallback to defaults)
# ──────────────────────────────────────────────────────────────────────────────


def load_risk_config(db: Session) -> tuple[RiskConfig, Optional[int]]:
    """
    Load the latest risk_config row from the database.

    Returns (RiskConfig dataclass, config_id).
    Falls back to DEFAULT_RISK_CONFIG and None if no row exists.
    """
    row = db.scalars(
        select(RiskConfigModel).order_by(RiskConfigModel.id.desc()).limit(1)
    ).first()

    if row is None:
        return DEFAULT_RISK_CONFIG, None

    try:
        config = RiskConfig(
            w_margin=float(row.w_margin),
            w_trend=float(row.w_trend),
            w_deadline=float(row.w_deadline),
            w_missed=float(row.w_missed),
            t_watch=float(row.t_watch),
            t_risk=float(row.t_risk),
            t_critical=float(row.t_critical),
            min_classes=int(row.min_classes),
        )
        return config, row.id
    except (ValueError, TypeError):
        # Corrupt config row; use defaults and do not crash
        return DEFAULT_RISK_CONFIG, None


# ──────────────────────────────────────────────────────────────────────────────
# Attendance data retrieval
# ──────────────────────────────────────────────────────────────────────────────


def get_attendance_inputs(
    db: Session,
    student_id: int,
    course_id: int,
    enrolled_on: Optional[date] = None,
) -> dict:
    """
    Query the database for raw attendance counts for one student / course pair.

    Respects:
    - Mid-semester enrollment (only sessions on/after enrolled_on counted)
    - Cancelled sessions excluded from held count
    - Holidays excluded from remaining count (future sessions)
    - 'present' and 'late' both count as attended (PRD-aligned)

    Returns dict with: held, attended, total_classes, holiday_count, enrollment_date
    """
    # ── Total planned classes ───────────────────────────────────────────────
    course = db.get(CourseModel, course_id)
    if course is None:
        raise ValueError(f"Course {course_id} not found.")
    total_classes = course.total_classes

    # ── Enrollment date guard ───────────────────────────────────────────────
    if enrolled_on is None:
        enrolment = db.scalar(
            select(EnrolmentModel).where(
                EnrolmentModel.student_id == student_id,
                EnrolmentModel.course_id == course_id,
            )
        )
        enrolled_on = enrolment.enrolled_on if enrolment else None

    # ── Sessions held (not cancelled, on/after enrolled_on if set) ──────────
    held_query = select(func.count(ClassSessionModel.id)).where(
        ClassSessionModel.course_id == course_id,
        ClassSessionModel.is_cancelled.is_(False),
    )
    if enrolled_on:
        held_query = held_query.where(ClassSessionModel.held_on >= enrolled_on)
    held: int = db.scalar(held_query) or 0

    # ── Sessions attended (present, late, + approved DL/ML on absent sessions)
    attended_query = (
        select(func.count(AttendanceRecordModel.id))
        .join(
            ClassSessionModel,
            AttendanceRecordModel.session_id == ClassSessionModel.id,
        )
        .where(
            ClassSessionModel.course_id == course_id,
            ClassSessionModel.is_cancelled.is_(False),
            AttendanceRecordModel.student_id == student_id,
            AttendanceRecordModel.status.in_(["present", "late"]),
        )
    )
    if enrolled_on:
        attended_query = attended_query.where(ClassSessionModel.held_on >= enrolled_on)
    present_and_late: int = db.scalar(attended_query) or 0

    from app.services.attendance_stats import compute_leave_counts_for_course
    leave_info = compute_leave_counts_for_course(
        db=db, student_id=student_id, course_id=course_id, enrolled_on=enrolled_on
    )
    attended: int = present_and_late + leave_info["leave_counted"]

    # ── Holiday count (future sessions only — already-held holidays don't
    #    affect remaining).  Approximate: count holidays in semester after today.
    from app.models.course import HolidayModel  # avoid circular at module level

    today = date.today()
    holiday_count_q = select(func.count(HolidayModel.id)).where(
        HolidayModel.semester_id == course.semester_id,
        HolidayModel.holiday_date > today,
    )
    holiday_count: int = db.scalar(holiday_count_q) or 0

    return {
        "held": held,
        "attended": attended,
        "total_classes": total_classes,
        "holiday_count": holiday_count,
        "enrolled_on": enrolled_on,
    }


# ──────────────────────────────────────────────────────────────────────────────
# Attendance slope (trend)
# ──────────────────────────────────────────────────────────────────────────────


def get_attendance_slope(
    db: Session,
    student_id: int,
    course_id: int,
    weeks: int = 2,
) -> Optional[float]:
    """
    Compute the attendance % change per week over the last `weeks` weeks.

    Returns None when fewer than `weeks` weeks of data are available.
    """
    today = date.today()
    cutoff = today - timedelta(weeks=weeks)

    # Sessions in last N weeks
    recent_sessions = db.scalars(
        select(ClassSessionModel)
        .where(
            ClassSessionModel.course_id == course_id,
            ClassSessionModel.is_cancelled == False,  # noqa: E712
            ClassSessionModel.held_on >= cutoff,
            ClassSessionModel.held_on <= today,
        )
        .order_by(ClassSessionModel.held_on)
    ).all()

    if len(recent_sessions) < 2:
        return None

    # Build weekly attendance %
    weekly: dict[int, list[bool]] = {}
    session_ids = [s.id for s in recent_sessions]
    records = db.scalars(
        select(AttendanceRecordModel).where(
            AttendanceRecordModel.session_id.in_(session_ids),
            AttendanceRecordModel.student_id == student_id,
        )
    ).all()
    record_map = {r.session_id: r.status for r in records}

    for s in recent_sessions:
        week_num = (s.held_on - cutoff).days // 7
        weekly.setdefault(week_num, [])
        weekly[week_num].append(record_map.get(s.id, "absent") in ("present", "late"))

    week_keys = sorted(weekly.keys())
    if len(week_keys) < 2:
        return None

    pcts = [(sum(weekly[wk]) / len(weekly[wk])) * 100 for wk in week_keys]
    # Simple slope: (last_pct - first_pct) / num_intervals
    slope = (pcts[-1] - pcts[0]) / (len(pcts) - 1)
    return round(slope, 2)


# ──────────────────────────────────────────────────────────────────────────────
# Deadline and missed-submission counts
# ──────────────────────────────────────────────────────────────────────────────


def get_submission_inputs(
    db: Session,
    student_id: int,
    course_id: int,
) -> dict:
    """
    Return upcoming unsubmitted deadline count and missed submission stats.
    """
    now = datetime.now(timezone.utc)
    deadline_cutoff = now + timedelta(days=14)

    # Assignments for this course
    assignment_ids = db.scalars(
        select(AssignmentModel.id).where(
            AssignmentModel.course_id == course_id,
            AssignmentModel.is_published == True,  # noqa: E712
        )
    ).all()

    if not assignment_ids:
        return {
            "upcoming_deadline_count": 0,
            "missed_count": 0,
            "total_submissions": 0,
        }

    # Existing submissions for this student
    submissions = db.scalars(
        select(SubmissionModel).where(
            SubmissionModel.assignment_id.in_(assignment_ids),
            SubmissionModel.student_id == student_id,
        )
    ).all()
    submitted_assignment_ids = {s.assignment_id for s in submissions}

    # Upcoming unsubmitted: published, due within 14 days, not submitted
    upcoming = db.scalars(
        select(AssignmentModel).where(
            AssignmentModel.id.in_(assignment_ids),
            AssignmentModel.due_at > now,
            AssignmentModel.due_at <= deadline_cutoff,
        )
    ).all()
    upcoming_deadline_count = sum(
        1 for a in upcoming if a.id not in submitted_assignment_ids
    )

    # Missed submissions
    missed_count = sum(1 for s in submissions if s.status == "missed")
    total_submissions = len(submissions)

    return {
        "upcoming_deadline_count": upcoming_deadline_count,
        "missed_count": missed_count,
        "total_submissions": total_submissions,
    }


# ──────────────────────────────────────────────────────────────────────────────
# Full risk calculation for one student / course
# ──────────────────────────────────────────────────────────────────────────────


def calculate_student_course_risk(
    db: Session,
    student_id: int,
    course_id: int,
    config: Optional[RiskConfig] = None,
    config_id: Optional[int] = None,
) -> dict:
    """
    Orchestrate data retrieval + calculation for one student in one course.

    Returns a dict suitable for serialising to the API or persisting as a
    RiskSnapshotModel row.
    """
    if config is None:
        config, config_id = load_risk_config(db)

    # ── Attendance inputs ───────────────────────────────────────────────────
    att = get_attendance_inputs(db, student_id, course_id)
    buf_result = compute_attendance_buffer(
        attended=att["attended"],
        held=att["held"],
        total_classes=att["total_classes"],
        threshold=DEFAULT_THRESHOLD,
        min_classes=config.min_classes,
        holiday_count=att["holiday_count"],
    )

    # ── Trend ───────────────────────────────────────────────────────────────
    slope = get_attendance_slope(db, student_id, course_id)

    # ── Deadlines / missed subs ─────────────────────────────────────────────
    sub_inputs = get_submission_inputs(db, student_id, course_id)

    # ── Risk score ──────────────────────────────────────────────────────────
    result: RiskScoreResult = compute_risk_score(
        buffer=buf_result["buffer"],
        remaining=buf_result["remaining"] or 0,
        attendance_slope=slope,
        upcoming_deadline_count=sub_inputs["upcoming_deadline_count"],
        missed_count=sub_inputs["missed_count"],
        total_submissions=sub_inputs["total_submissions"],
        insufficient_data=buf_result["insufficient_data"],
        config=config,
    )

    return {
        "student_id": student_id,
        "course_id": course_id,
        "config_id": config_id,
        # buffer info
        "held": att["held"],
        "attended": att["attended"],
        "total_classes": att["total_classes"],
        "required": buf_result["required"],
        "still_need": buf_result["still_need"],
        "remaining": buf_result["remaining"],
        "buffer": buf_result["buffer"],
        "attendance_pct": buf_result["attendance_pct"],
        "holiday_count": att["holiday_count"],
        # status
        "insufficient_data": result.insufficient_data,
        "status_message": buf_result["status_message"],
        # risk score
        "score": result.score,
        "band": result.band,
        "margin_points": result.margin_points,
        "trend_points": result.trend_points,
        "deadline_points": result.deadline_points,
        "missed_points": result.missed_points,
        "factors": result.factors,
        "computed_at": datetime.now(timezone.utc),
    }


def calculate_students_courses_risk_batch(
    db: Session,
    pairs: list[tuple[int, int]],
    config: Optional[RiskConfig] = None,
    config_id: Optional[int] = None,
) -> dict[tuple[int, int], dict]:
    """
    Batch-compute calculate_student_course_risk() for multiple (student_id, course_id) pairs
    using ~9 bulk SQL queries instead of ~10 queries per pair.
    """
    if not pairs:
        return {}

    from app.models.course import HolidayModel
    from app.models.leave import LeaveRequestModel
    from app.services.attendance_stats import (
        _get_leave_count_flags,
        _leave_covers_session,
    )

    if config is None:
        config, config_id = load_risk_config(db)

    unique_pairs = list(dict.fromkeys(pairs))
    student_ids = list({sid for sid, _ in unique_pairs})
    course_ids = list({cid for _, cid in unique_pairs})

    courses_map = {
        c.id: c
        for c in db.scalars(select(CourseModel).where(CourseModel.id.in_(course_ids))).all()
    }
    enrolments_map = {
        (e.student_id, e.course_id): e.enrolled_on
        for e in db.scalars(
            select(EnrolmentModel).where(
                EnrolmentModel.student_id.in_(student_ids),
                EnrolmentModel.course_id.in_(course_ids),
            )
        ).all()
    }

    sessions = db.scalars(
        select(ClassSessionModel)
        .where(
            ClassSessionModel.course_id.in_(course_ids),
            ClassSessionModel.is_cancelled.is_(False),
        )
        .order_by(ClassSessionModel.held_on)
    ).all()
    sessions_by_course: dict[int, list[ClassSessionModel]] = {cid: [] for cid in course_ids}
    for s in sessions:
        sessions_by_course.setdefault(s.course_id, []).append(s)

    today = date.today()
    cutoff = today - timedelta(weeks=2)
    recent_session_ids = [
        s.id for s in sessions if cutoff <= s.held_on <= today
    ]

    dl_enabled, ml_enabled = _get_leave_count_flags(db)

    # Fetch attendance records for all (student_ids, course_ids)
    att_rows = db.execute(
        select(
            ClassSessionModel.course_id,
            AttendanceRecordModel.student_id,
            AttendanceRecordModel.session_id,
            ClassSessionModel.held_on,
            ClassSessionModel.lecture_no,
            AttendanceRecordModel.status,
        )
        .join(ClassSessionModel, AttendanceRecordModel.session_id == ClassSessionModel.id)
        .where(
            ClassSessionModel.course_id.in_(course_ids),
            ClassSessionModel.is_cancelled.is_(False),
            AttendanceRecordModel.student_id.in_(student_ids),
        )
    ).all()

    present_count_by_pair: dict[tuple[int, int], int] = {}
    absent_by_pair: dict[tuple[int, int], list[tuple[date, int]]] = {}
    status_by_student_session: dict[tuple[int, int], str] = {}
    recent_set = set(recent_session_ids)

    for cid, sid, sess_id, held_on, lec_no, status_val in att_rows:
        if sess_id in recent_set:
            status_by_student_session[(sid, sess_id)] = status_val
        e_on = enrolments_map.get((sid, cid))
        if e_on and held_on < e_on:
            continue
        pair = (sid, cid)
        if status_val in ("present", "late"):
            present_count_by_pair[pair] = present_count_by_pair.get(pair, 0) + 1
        elif status_val == "absent" and (dl_enabled or ml_enabled):
            absent_by_pair.setdefault(pair, []).append((held_on, int(lec_no or 1)))

    leaves_by_student: dict[int, list[LeaveRequestModel]] = {}
    if (dl_enabled or ml_enabled) and absent_by_pair:
        for lv in db.scalars(
            select(LeaveRequestModel).where(
                LeaveRequestModel.student_id.in_(student_ids),
                LeaveRequestModel.status == "approved",
            )
        ).all():
            leaves_by_student.setdefault(lv.student_id, []).append(lv)

    semester_ids = list({c.semester_id for c in courses_map.values() if c.semester_id is not None})
    holidays_by_sem: dict[int, int] = {}
    if semester_ids:
        for sem_id, cnt in db.execute(
            select(HolidayModel.semester_id, func.count(HolidayModel.id))
            .where(
                HolidayModel.semester_id.in_(semester_ids),
                HolidayModel.holiday_date > today,
            )
            .group_by(HolidayModel.semester_id)
        ).all():
            holidays_by_sem[sem_id] = int(cnt or 0)

    now = datetime.now(timezone.utc)
    deadline_cutoff = now + timedelta(days=14)
    assignments = db.scalars(
        select(AssignmentModel).where(
            AssignmentModel.course_id.in_(course_ids),
            AssignmentModel.is_published.is_(True),
        )
    ).all()
    assignments_by_course: dict[int, list[AssignmentModel]] = {cid: [] for cid in course_ids}
    all_assignment_ids: list[int] = []
    for a in assignments:
        assignments_by_course.setdefault(a.course_id, []).append(a)
        all_assignment_ids.append(a.id)

    subs_by_pair: dict[tuple[int, int], list[SubmissionModel]] = {}
    if all_assignment_ids:
        asgn_course_map = {a.id: a.course_id for a in assignments}
        for sub in db.scalars(
            select(SubmissionModel).where(
                SubmissionModel.assignment_id.in_(all_assignment_ids),
                SubmissionModel.student_id.in_(student_ids),
            )
        ).all():
            c_id = asgn_course_map.get(sub.assignment_id)
            if c_id is not None:
                subs_by_pair.setdefault((sub.student_id, c_id), []).append(sub)

    computed_at = datetime.now(timezone.utc)
    results: dict[tuple[int, int], dict] = {}

    for sid, cid in unique_pairs:
        course = courses_map.get(cid)
        if course is None:
            raise ValueError(f"Course {cid} not found.")
        total_classes = course.total_classes
        enrolled_on = enrolments_map.get((sid, cid))
        c_sessions = sessions_by_course.get(cid, [])

        if enrolled_on:
            held = sum(1 for s in c_sessions if s.held_on >= enrolled_on)
        else:
            held = len(c_sessions)

        present_and_late = present_count_by_pair.get((sid, cid), 0)
        leave_counted = 0
        if dl_enabled or ml_enabled:
            st_leaves = leaves_by_student.get(sid)
            if st_leaves:
                for held_on, lec in absent_by_pair.get((sid, cid), ()):
                    for lv in st_leaves:
                        if lv.type == "duty" and not dl_enabled:
                            continue
                        if lv.type == "medical" and not ml_enabled:
                            continue
                        if _leave_covers_session(lv, held_on, lec):
                            leave_counted += 1
                            break

        attended = present_and_late + leave_counted
        holiday_count = holidays_by_sem.get(course.semester_id, 0) if course.semester_id is not None else 0

        buf_result = compute_attendance_buffer(
            attended=attended,
            held=held,
            total_classes=total_classes,
            threshold=DEFAULT_THRESHOLD,
            min_classes=config.min_classes,
            holiday_count=holiday_count,
        )

        # Slope
        recent_c_sessions = [s for s in c_sessions if cutoff <= s.held_on <= today]
        slope: Optional[float] = None
        if len(recent_c_sessions) >= 2:
            weekly: dict[int, list[bool]] = {}
            for s in recent_c_sessions:
                week_num = (s.held_on - cutoff).days // 7
                weekly.setdefault(week_num, []).append(
                    status_by_student_session.get((sid, s.id), "absent") in ("present", "late")
                )
            week_keys = sorted(weekly.keys())
            if len(week_keys) >= 2:
                pcts = [(sum(weekly[wk]) / len(weekly[wk])) * 100 for wk in week_keys]
                slope = round((pcts[-1] - pcts[0]) / (len(pcts) - 1), 2)

        # Submissions
        c_assignments = assignments_by_course.get(cid, [])
        if not c_assignments:
            upcoming_deadline_count = 0
            missed_count = 0
            total_submissions = 0
        else:
            st_subs = subs_by_pair.get((sid, cid), [])
            submitted_ids = {s.assignment_id for s in st_subs}
            upcoming_deadline_count = 0
            for a in c_assignments:
                if a.id in submitted_ids or not a.due_at:
                    continue
                due_at = a.due_at if a.due_at.tzinfo is not None else a.due_at.replace(tzinfo=timezone.utc)
                if now < due_at <= deadline_cutoff:
                    upcoming_deadline_count += 1
            missed_count = sum(1 for s in st_subs if s.status == "missed")
            total_submissions = len(st_subs)

        result: RiskScoreResult = compute_risk_score(
            buffer=buf_result["buffer"],
            remaining=buf_result["remaining"] or 0,
            attendance_slope=slope,
            upcoming_deadline_count=upcoming_deadline_count,
            missed_count=missed_count,
            total_submissions=total_submissions,
            insufficient_data=buf_result["insufficient_data"],
            config=config,
        )

        results[(sid, cid)] = {
            "student_id": sid,
            "course_id": cid,
            "config_id": config_id,
            "held": held,
            "attended": attended,
            "total_classes": total_classes,
            "required": buf_result["required"],
            "still_need": buf_result["still_need"],
            "remaining": buf_result["remaining"],
            "buffer": buf_result["buffer"],
            "attendance_pct": buf_result["attendance_pct"],
            "holiday_count": holiday_count,
            "insufficient_data": result.insufficient_data,
            "status_message": buf_result["status_message"],
            "score": result.score,
            "band": result.band,
            "margin_points": result.margin_points,
            "trend_points": result.trend_points,
            "deadline_points": result.deadline_points,
            "missed_points": result.missed_points,
            "factors": result.factors,
            "computed_at": computed_at,
        }

    return results


# ──────────────────────────────────────────────────────────────────────────────
# Persist snapshot
# ──────────────────────────────────────────────────────────────────────────────


def persist_risk_snapshot(
    db: Session,
    student_id: int,
    course_id: int,
) -> dict:
    """
    Recalculate risk for a student/course and save a RiskSnapshotModel row.

    Used by the attendance update endpoint and the risk worker.
    Returns the full calculation dict.
    """
    config, config_id = load_risk_config(db)
    data = calculate_student_course_risk(
        db, student_id, course_id, config=config, config_id=config_id
    )

    if not data["insufficient_data"] and data["score"] is not None:
        from decimal import Decimal

        snapshot = RiskSnapshotModel(
            student_id=student_id,
            computed_at=data["computed_at"],
            score=Decimal(str(data["score"])),
            band=data["band"],
            worst_course_id=course_id,
            config_id=config_id,
        )
        db.add(snapshot)
        db.commit()

    return data
