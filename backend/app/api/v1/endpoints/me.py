"""
Personal Student & User Dashboard Endpoints (/me) — AcadFlow.

Implements PRD Section 9:
  GET  /me                     — current user profile
  GET  /me/permissions         — user duties and scope matrix for the UI role switcher
  GET  /me/dashboard           — student personalized dashboard (course cards, buffers, risk bands)
  POST /me/simulate            — what-if attendance simulation ("what if I miss N classes?")
  GET  /me/deadlines           — weekly assignment deadlines for calendar/heatmap view
  GET  /me/warnings            — active warning signals (buffer + risk alerts)
  GET  /me/calendar/{year}/{month}   — full monthly attendance calendar view
  POST /me/holidays            — mark a date as a planned absence
  DELETE /me/holidays/{date}   — unmark a planned absence
  GET  /me/holidays            — list all planned absences
  GET  /me/pressure-forecast/{year}/{month} — academic pressure heatmap for the month
  POST /me/check-reminders     — on-demand deadline reminder dispatch
"""

from datetime import date, datetime, timedelta, timezone
from datetime import date as _dt_date
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.deps import get_db
from app.core.errors import ConflictError, NotFoundError, UnauthorizedError
from app.models import (
    AssignmentModel,
    AttendanceRecordModel,
    ClassSessionModel,
    CourseModel,
    CourseStaffModel,
    EnrolmentModel,
    MentorAssignmentModel,
    RiskSnapshotModel,
    StudentHolidayModel,
    StudentModel,
    SubmissionModel,
    UserModel,
)
from app.schemas.forecast import MonthlyForecastOut
from app.services.attendance_stats import get_courses_attendance_summary_batch
from app.services.buffer import compute_attendance_buffer
from app.services.calendar_service import build_attendance_calendar
from app.services.pressure_forecast import compute_forecast, compute_monthly_pressure
from app.services.reminders import dispatch_deadline_reminders
from app.services.risk_data import (
    calculate_student_course_risk,
    get_attendance_inputs,
    load_risk_config,
)

router = APIRouter()


# ──────────────────────────────────────────────────────────────────────────────
# Schemas
# ──────────────────────────────────────────────────────────────────────────────


class UserProfileOut(BaseModel):
    id: int
    name: str
    email: str
    role: str
    department_id: Optional[int] = None
    roll_no: Optional[str] = None
    batch: Optional[str] = None
    must_change_password: bool = False


class UserPermissionsOut(BaseModel):
    primary_role: str
    duties: List[str]
    allowed_roles: List[str]
    department_id: Optional[int] = None


class WarningSignal(BaseModel):
    """A single active warning signal for the student."""
    kind: str          # 'buffer_critical' | 'buffer_warning' | 'deadline' | 'risk_band' | 'missed_sub'
    severity: str      # 'critical' | 'high' | 'medium' | 'low'
    title: str
    message: str
    course_id: Optional[int] = None
    course_code: Optional[str] = None
    assignment_id: Optional[int] = None
    value: Optional[float] = None  # The numeric trigger value (e.g. buffer=1, pct=68.5)


class CourseCardOut(BaseModel):
    course_id: int
    code: str
    name: str
    short_name: Optional[str] = None
    total_classes: int
    held: int
    attended: int
    present_count: int = 0
    dl_counted: int = 0
    ml_counted: int = 0
    leave_counted: int = 0
    required: Optional[int] = None
    still_need: Optional[int] = None
    remaining: Optional[int] = None
    buffer: Optional[int] = None
    attendance_pct: Optional[float] = None
    avg_attendance: Optional[float] = None
    enrolled_count: Optional[int] = None
    insufficient_data: bool
    risk_band: str
    risk_score: Optional[float] = None
    status_message: str
    # Warning signals for this course
    has_warning: bool = False
    warning_level: str = "safe"  # safe | watch | danger | critical
    enrolled_students: Optional[List[dict]] = None


class StudentDashboardOut(BaseModel):
    student_id: int
    name: str
    roll_no: Optional[str] = None
    overall_attendance_pct: Optional[float] = None
    total_courses: int
    at_risk_courses_count: int
    critical_courses_count: int
    active_warnings: int
    courses: List[CourseCardOut]


class SimulateRequest(BaseModel):
    course_id: int
    miss_count: int = Field(
        ge=0, le=100, description="Number of additional upcoming classes to miss"
    )


class SimulateResponse(BaseModel):
    course_id: int
    miss_count: int
    current_buffer: Optional[int]
    simulated_buffer: Optional[int]
    current_attendance_pct: Optional[float]
    simulated_attendance_pct: Optional[float]
    is_recoverable: bool
    status_message: str
    impact_description: str


class DeadlineItemOut(BaseModel):
    assignment_id: int
    course_id: int
    course_code: str
    title: str
    kind: str
    due_at: datetime
    grace_hours: int
    hard_deadline: datetime
    status: str             # pending | submitted | missed | late
    days_remaining: int     # negative if overdue
    urgency: str            # normal | soon | urgent | overdue


class StudentHolidayIn(BaseModel):
    holiday_date: Optional[_dt_date] = None
    date: Optional[_dt_date] = None
    reason: Optional[str] = Field(None, max_length=200)
    label: Optional[str] = Field(None, max_length=200)

    @model_validator(mode="after")
    def resolve_fields(self):
        if self.holiday_date is None and self.date is not None:
            self.holiday_date = self.date
        if self.holiday_date is None:
            raise ValueError("holiday_date or date is required")
        if self.reason is None and self.label is not None:
            self.reason = self.label
        return self


class StudentHolidayOut(BaseModel):
    id: int
    holiday_date: _dt_date
    reason: Optional[str] = None
    is_future_plan: bool
    created_at: datetime
    date: Optional[_dt_date] = None
    label: Optional[str] = None


# ──────────────────────────────────────────────────────────────────────────────
# Helper: resolve user and optional student from JWT
# ──────────────────────────────────────────────────────────────────────────────


def _get_user_and_student(current_user: dict, db: Session) -> tuple[UserModel, Optional[StudentModel]]:
    user_id = int(current_user.get("sub", 0))
    user = db.get(UserModel, user_id)
    if not user:
        raise UnauthorizedError("User not found.")
    student = db.get(StudentModel, user_id)
    return user, student


def _get_student_id(current_user: dict, db: Session) -> int:
    user, student = _get_user_and_student(current_user, db)
    if not student:
        raise UnauthorizedError("This endpoint is only available to students.")
    return user.id


# ──────────────────────────────────────────────────────────────────────────────
# Profile & Permissions
# ──────────────────────────────────────────────────────────────────────────────


@router.get("", response_model=UserProfileOut, summary="Get current user profile")
def get_me(
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user_id = int(current_user.get("sub", 0))
    user = db.get(UserModel, user_id)
    if not user:
        raise NotFoundError("User not found.")

    roll_no = None
    if user.role == "student":
        student = db.get(StudentModel, user_id)
        if student:
            roll_no = student.roll_no

    return UserProfileOut(
        id=user.id,
        name=user.name,
        email=user.email,
        role=user.role,
        department_id=user.department_id,
        roll_no=roll_no,
        must_change_password=bool(getattr(user, "must_change_password", False)),
    )


@router.get(
    "/permissions",
    response_model=UserPermissionsOut,
    summary="Get user permissions and duties",
)
def get_my_permissions(
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user_id = int(current_user.get("sub", 0))
    user = db.get(UserModel, user_id)
    if not user:
        raise NotFoundError("User not found.")

    duties: List[str] = []
    allowed_roles: List[str] = []

    if user.role == "student":
        duties = ["student"]
        allowed_roles = ["student"]
    elif user.role == "faculty":
        staff_roles = db.scalars(
            select(CourseStaffModel.role).where(CourseStaffModel.user_id == user_id)
        ).all()
        for r in staff_roles:
            if r and r not in duties:
                duties.append(r)
        
        mentee_count = db.scalar(
            select(func.count()).select_from(MentorAssignmentModel).where(
                MentorAssignmentModel.mentor_id == user_id
            )
        ) or 0
        if mentee_count > 0 and "mentor" not in duties:
            duties.append("mentor")
            
        if not duties:
            duties = ["instructor"]

        allowed_roles = ["faculty"]
        if "mentor" in duties:
            allowed_roles.append("mentor")
        if "course_coordinator" in duties:
            allowed_roles.append("coordinator")
    elif user.role == "coordinator":
        duties = ["coordinator"]
        allowed_roles = ["coordinator"]
    elif user.role == "admin":
        duties = ["admin"]
        allowed_roles = ["admin"]
    else:
        duties = [user.role]
        allowed_roles = [user.role]

    return UserPermissionsOut(
        primary_role=user.role,
        duties=duties,
        allowed_roles=allowed_roles,
        department_id=user.department_id,
    )


# ──────────────────────────────────────────────────────────────────────────────
# Student Dashboard
# ──────────────────────────────────────────────────────────────────────────────


@router.get(
    "/dashboard",
    response_model=StudentDashboardOut,
    summary="Personalized dashboard for student or teaching staff",
)
def get_dashboard(
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Return a comprehensive dashboard:
    - For students: enrolled courses with buffer, attendance %, risk band, risk score
    - For faculty/staff: assigned courses with enrollment, attendance rate, at-risk count
    """
    user, student = _get_user_and_student(current_user, db)
    user_id = user.id

    if student:
        roll_no = student.roll_no
        enrolled = list(
            db.scalars(
                select(EnrolmentModel.course_id).where(EnrolmentModel.student_id == user_id)
            ).all()
        )

        course_cards: list[CourseCardOut] = []
        total_held = 0
        total_attended = 0
        at_risk_count = 0
        critical_count = 0
        active_warnings = 0

        # Preload risk config and courses once for all enrolled courses to avoid N redundant queries
        from app.services.attendance_stats import get_student_course_attendance
        from app.services.risk_data import load_risk_config
        config, config_id = load_risk_config(db)
        courses_map = (
            {c.id: c for c in db.scalars(select(CourseModel).where(CourseModel.id.in_(enrolled))).all()}
            if enrolled else {}
        )

        for cid in enrolled:
            course = courses_map.get(cid)
            if not course:
                continue

            try:
                risk_data = calculate_student_course_risk(
                    db, user_id, cid, config=config, config_id=config_id
                )
                att_breakdown = get_student_course_attendance(db, user_id, cid)
            except Exception:
                continue

            att_pct = risk_data.get("attendance_pct")
            buf = risk_data.get("buffer")
            band = risk_data.get("band", "Safe")
            score = risk_data.get("score")
            held = risk_data.get("held", 0)
            attended = risk_data.get("attended", 0)
            present_count = int(att_breakdown.get("present_count", 0) or 0)
            dl_counted = int(att_breakdown.get("dl_counted", 0) or 0)
            ml_counted = int(att_breakdown.get("ml_counted", 0) or 0)
            leave_counted = int(att_breakdown.get("leave_counted", 0) or 0)

            total_held += held
            total_attended += attended

            # Determine warning level and count
            warning_level = "safe"
            has_warning = False
            if band in ("Critical",):
                critical_count += 1
                at_risk_count += 1
                warning_level = "critical"
                has_warning = True
                active_warnings += 1
            elif band in ("At risk",):
                at_risk_count += 1
                warning_level = "danger"
                has_warning = True
                active_warnings += 1
            elif band == "Watch" or (buf is not None and buf <= 2):
                warning_level = "watch"
                has_warning = True

            course_cards.append(
                CourseCardOut(
                    course_id=cid,
                    code=course.code,
                    name=course.name,
                    short_name=getattr(course, "short_name", None) or course.code,
                    total_classes=risk_data.get("total_classes", course.total_classes),
                    held=held,
                    attended=attended,
                    present_count=present_count,
                    dl_counted=dl_counted,
                    ml_counted=ml_counted,
                    leave_counted=leave_counted,
                    required=risk_data.get("required"),
                    still_need=risk_data.get("still_need"),
                    remaining=risk_data.get("remaining"),
                    buffer=buf,
                    attendance_pct=att_pct,
                    insufficient_data=risk_data.get("insufficient_data", False),
                    risk_band=band,
                    risk_score=score,
                    status_message=risk_data.get("status_message", ""),
                    has_warning=has_warning,
                    warning_level=warning_level,
                )
            )

        overall_pct = (
            round((total_attended / total_held) * 100, 1) if total_held > 0 else None
        )

        return StudentDashboardOut(
            student_id=user_id,
            name=user.name,
            roll_no=roll_no,
            overall_attendance_pct=overall_pct,
            total_courses=len(course_cards),
            at_risk_courses_count=at_risk_count,
            critical_courses_count=critical_count,
            active_warnings=active_warnings,
            courses=course_cards,
        )
    else:
        # Faculty / Staff Teaching Overview
        taught_course_ids = list(
            db.scalars(
                select(CourseStaffModel.course_id).where(CourseStaffModel.user_id == user.id)
            ).all()
        )
        if not taught_course_ids:
            taught_course_ids = list(db.scalars(select(CourseModel.id)).all())

        course_cards: list[CourseCardOut] = []
        total_held = 0
        total_attended = 0
        at_risk_count = 0
        critical_count = 0
        active_warnings = 0

        if taught_course_ids:
            courses_map = {
                c.id: c
                for c in db.scalars(
                    select(CourseModel).where(CourseModel.id.in_(taught_course_ids))
                ).all()
            }
            held_session_rows = db.execute(
                select(ClassSessionModel.id, ClassSessionModel.course_id).where(
                    ClassSessionModel.course_id.in_(taught_course_ids),
                    ClassSessionModel.is_cancelled.is_(False),
                    ClassSessionModel.held_on <= date.today(),
                )
            ).all()
            held_sessions_by_course: dict[int, list[int]] = {}
            all_held_session_ids: list[int] = []
            for sess_id, c_id in held_session_rows:
                held_sessions_by_course.setdefault(c_id, []).append(sess_id)
                all_held_session_ids.append(sess_id)

            enrolment_rows = db.scalars(
                select(EnrolmentModel).where(EnrolmentModel.course_id.in_(taught_course_ids))
            ).all()
            enrolments_by_course: dict[int, list[EnrolmentModel]] = {}
            all_enrolled_student_ids: set[int] = set()
            for enr in enrolment_rows:
                enrolments_by_course.setdefault(enr.course_id, []).append(enr)
                all_enrolled_student_ids.add(enr.student_id)

            course_summaries = get_courses_attendance_summary_batch(db, taught_course_ids)

            snaps_by_student: dict[int, list[RiskSnapshotModel]] = {}
            users_map: dict[int, UserModel] = {}
            students_map: dict[int, StudentModel] = {}
            present_by_course_student: dict[tuple[int, int], int] = {}

            if all_enrolled_student_ids:
                for snap in db.scalars(
                    select(RiskSnapshotModel).where(
                        RiskSnapshotModel.student_id.in_(all_enrolled_student_ids)
                    )
                ).all():
                    snaps_by_student.setdefault(snap.student_id, []).append(snap)

                users_map = {
                    u.id: u
                    for u in db.scalars(
                        select(UserModel).where(UserModel.id.in_(all_enrolled_student_ids))
                    ).all()
                }
                students_map = {
                    s.user_id: s
                    for s in db.scalars(
                        select(StudentModel).where(StudentModel.user_id.in_(all_enrolled_student_ids))
                    ).all()
                }

                if all_held_session_ids:
                    present_rows = db.execute(
                        select(
                            ClassSessionModel.course_id,
                            AttendanceRecordModel.student_id,
                            func.count(AttendanceRecordModel.id),
                        )
                        .join(
                            ClassSessionModel,
                            ClassSessionModel.id == AttendanceRecordModel.session_id,
                        )
                        .where(
                            AttendanceRecordModel.session_id.in_(all_held_session_ids),
                            AttendanceRecordModel.student_id.in_(all_enrolled_student_ids),
                            AttendanceRecordModel.status == "present",
                        )
                        .group_by(ClassSessionModel.course_id, AttendanceRecordModel.student_id)
                    ).all()
                    for c_id, s_id, cnt in present_rows:
                        present_by_course_student[(c_id, s_id)] = int(cnt or 0)
        else:
            courses_map = {}
            held_sessions_by_course = {}
            enrolments_by_course = {}
            course_summaries = {}
            snaps_by_student = {}
            users_map = {}
            students_map = {}
            present_by_course_student = {}

        for cid in taught_course_ids:
            course = courses_map.get(cid)
            if not course:
                continue

            total_classes = course.total_classes or 45
            held_sessions = held_sessions_by_course.get(cid, [])
            held = len(held_sessions)

            enrolment_recs = enrolments_by_course.get(cid, [])
            enrolled_students = [enr.student_id for enr in enrolment_recs]

            c_summary = course_summaries.get(
                cid, {"avg_attendance_pct": None, "enrolled": len(enrolled_students)}
            )
            att_pct = c_summary["avg_attendance_pct"]
            enrolled_count = c_summary["enrolled"]
            avg_attended = round(held * (att_pct / 100.0)) if (held > 0 and att_pct is not None) else 0
            if held > 0 and enrolled_count > 0:
                total_held += held
                total_attended += avg_attended

            # Find at-risk students enrolled in this course
            latest_band_by_student: dict[int, str] = {}
            for sid in enrolled_students:
                for s in snaps_by_student.get(sid, ()):
                    if s.student_id not in latest_band_by_student:
                        latest_band_by_student[s.student_id] = s.band

            crit_students = sum(1 for b in latest_band_by_student.values() if b == "Critical")
            risk_students = sum(1 for b in latest_band_by_student.values() if b in ("At risk", "Critical"))

            if crit_students > 0:
                band = "Critical"
                warning_level = "critical"
                has_warning = True
                critical_count += 1
                at_risk_count += 1
                active_warnings += crit_students
            elif risk_students > 0:
                band = "At risk"
                warning_level = "danger"
                has_warning = True
                at_risk_count += 1
                active_warnings += risk_students
            else:
                band = "Safe"
                warning_level = "safe"
                has_warning = False

            status_msg = f"{enrolled_count} students enrolled • {held} sessions held • {risk_students} at risk"

            enrolled_student_objs = []
            for enr in enrolment_recs:
                su = users_map.get(enr.student_id)
                sp = students_map.get(enr.student_id)
                if su:
                    st_att = present_by_course_student.get((cid, su.id), 0) if held > 0 else 0
                    st_pct = round((st_att / held) * 100.0, 1) if held > 0 else 100.0
                    st_band = "Safe" if st_pct >= 75.0 else ("Watch" if st_pct >= 65.0 else "At risk")
                    enrolled_student_objs.append({
                        "id": su.id,
                        "name": su.name,
                        "email": su.email,
                        "roll_no": sp.roll_no if sp else "",
                        "batch": sp.batch if sp else "",
                        "attended": st_att,
                        "held": held,
                        "attendance_pct": st_pct,
                        "band": st_band,
                    })

            course_cards.append(
                CourseCardOut(
                    course_id=cid,
                    code=course.code,
                    name=course.name,
                    short_name=getattr(course, "short_name", None) or course.code,
                    total_classes=total_classes,
                    held=held,
                    attended=avg_attended,
                    required=int(total_classes * 0.75),
                    still_need=max(0, int(total_classes * 0.75) - held),
                    remaining=max(0, total_classes - held),
                    buffer=None,
                    attendance_pct=att_pct,
                    avg_attendance=att_pct,
                    enrolled_count=enrolled_count,
                    insufficient_data=(held == 0),
                    risk_band=band,
                    risk_score=att_pct,
                    status_message=status_msg,
                    has_warning=has_warning,
                    warning_level=warning_level,
                    enrolled_students=enrolled_student_objs,
                )
            )

        overall_pct = (
            round((total_attended / total_held) * 100, 1) if total_held > 0 else None
        )

        return StudentDashboardOut(
            student_id=user_id,
            name=user.name,
            roll_no=f"FACULTY-{user.role.upper()}",
            overall_attendance_pct=overall_pct,
            total_courses=len(course_cards),
            at_risk_courses_count=at_risk_count,
            critical_courses_count=critical_count,
            active_warnings=active_warnings,
            courses=course_cards,
        )


# ──────────────────────────────────────────────────────────────────────────────
# Warning Signals
# ──────────────────────────────────────────────────────────────────────────────


@router.get(
    "/warnings",
    response_model=List[WarningSignal],
    summary="Active warning signals for the current user",
)
def get_my_warnings(
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Return all active warning signals:
    - For students: buffer warnings, overdue/near deadlines, risk band alerts
    - For faculty/staff: at-risk/critical students enrolled in taught courses, assignment deadlines
    """
    user, student = _get_user_and_student(current_user, db)
    user_id = user.id
    warnings: list[WarningSignal] = []
    now = datetime.now(timezone.utc)

    if student:
        from app.services.risk_data import load_risk_config
        config, config_id = load_risk_config(db)
        enrolled = list(
            db.scalars(
                select(EnrolmentModel.course_id).where(EnrolmentModel.student_id == user_id)
            ).all()
        )
        courses_map = (
            {c.id: c for c in db.scalars(select(CourseModel).where(CourseModel.id.in_(enrolled))).all()}
            if enrolled else {}
        )

        for cid in enrolled:
            course = courses_map.get(cid)
            if not course:
                continue

            try:
                risk_data = calculate_student_course_risk(
                    db, user_id, cid, config=config, config_id=config_id
                )
            except Exception:
                continue

            buf = risk_data.get("buffer")
            att_pct = risk_data.get("attendance_pct")
            band = risk_data.get("band", "Safe")
            score = risk_data.get("score")
            rem = risk_data.get("remaining")
            need = risk_data.get("still_need")

            # Buffer & target warnings — ONLY buffer < 0 is unrecoverable
            if buf is not None:
                if buf < 0:
                    warnings.append(WarningSignal(
                        kind="buffer_critical",
                        severity="critical",
                        title=f"Can't reach 75% — {course.code}",
                        message=(
                            f"Attendance in {course.code} is {att_pct:.1f}% "
                            f"with {rem} classes left. Can't reach 75% this semester."
                        ),
                        course_id=cid,
                        course_code=course.code,
                        value=att_pct,
                    ))
                elif buf == 0:
                    warnings.append(WarningSignal(
                        kind="buffer_critical",
                        severity="high",
                        title=f"No classes to miss — {course.code}",
                        message=f"Attend all {rem} classes left in {course.code} ({att_pct:.1f}%).",
                        course_id=cid,
                        course_code=course.code,
                        value=0.0,
                    ))
                elif att_pct is not None and att_pct < 75.0:
                    warnings.append(WarningSignal(
                        kind="below_target",
                        severity="medium",
                        title=f"Below 75% (recoverable) — {course.code}",
                        message=f"Attendance in {course.code} is {att_pct:.1f}%. Attend {need} of the {rem} classes left.",
                        course_id=cid,
                        course_code=course.code,
                        value=att_pct,
                    ))
                elif buf <= 2:
                    warnings.append(WarningSignal(
                        kind="buffer_warning",
                        severity="medium",
                        title=f"Low reserve — {course.code}",
                        message=f"Can miss {buf} of the {rem} classes left in {course.code} ({att_pct:.1f}%).",
                        course_id=cid,
                        course_code=course.code,
                        value=float(buf),
                    ))

            # Risk band warnings
            if band in ("At risk", "Critical"):
                severity = "critical" if band == "Critical" else "high"
                warnings.append(WarningSignal(
                    kind="risk_band",
                    severity=severity,
                    title=f"Risk Band: {band} — {course.code}",
                    message=f"Risk score {score:.1f}/100 in {course.code}. {', '.join(risk_data.get('factors', [])[:2])}",
                    course_id=cid,
                    course_code=course.code,
                    value=score,
                ))

        # Deadline warnings (overdue or due within 24h)
        if enrolled:
            urgent_assignments = db.scalars(
                select(AssignmentModel).where(
                    AssignmentModel.course_id.in_(enrolled),
                    AssignmentModel.is_published == True,  # noqa: E712
                    AssignmentModel.due_at >= now - timedelta(hours=1),
                    AssignmentModel.due_at <= now + timedelta(hours=24),
                )
            ).all()

            for asgn in urgent_assignments:
                existing_sub = db.scalar(
                    select(SubmissionModel).where(
                        SubmissionModel.assignment_id == asgn.id,
                        SubmissionModel.student_id == user_id,
                        SubmissionModel.status.in_(["on_time", "late", "excused"]),
                    )
                )
                if existing_sub:
                    continue

                course = db.get(CourseModel, asgn.course_id)
                due = asgn.due_at
                if due.tzinfo is None:
                    due = due.replace(tzinfo=timezone.utc)

                hours_left = (due - now).total_seconds() / 3600
                if hours_left < 0:
                    msg = f"'{asgn.title}' was due {abs(int(hours_left))}h ago! Grace period active."
                    severity = "high"
                else:
                    msg = f"'{asgn.title}' is due in {int(hours_left)}h!"
                    severity = "critical" if hours_left < 2 else "high"

                warnings.append(WarningSignal(
                    kind="deadline",
                    severity=severity,
                    title=f"⏰ Deadline — {asgn.title[:40]}",
                    message=msg,
                    course_id=asgn.course_id,
                    course_code=course.code if course else "",
                    assignment_id=asgn.id,
                    value=max(0.0, hours_left),
                ))
    else:
        # Faculty / Staff: alert on students at risk in their courses + assignment deadlines
        taught_course_ids = list(
            db.scalars(
                select(CourseStaffModel.course_id).where(CourseStaffModel.user_id == user.id)
            ).all()
        )
        if not taught_course_ids:
            taught_course_ids = list(db.scalars(select(CourseModel.id)).all())

        if taught_course_ids:
            courses_map = {
                c.id: c
                for c in db.scalars(
                    select(CourseModel).where(CourseModel.id.in_(taught_course_ids))
                ).all()
            }
            enrol_rows = db.execute(
                select(EnrolmentModel.course_id, EnrolmentModel.student_id).where(
                    EnrolmentModel.course_id.in_(taught_course_ids)
                )
            ).all()
            enrolled_by_course: dict[int, list[int]] = {}
            all_student_ids: set[int] = set()
            for c_id, s_id in enrol_rows:
                enrolled_by_course.setdefault(c_id, []).append(s_id)
                all_student_ids.add(s_id)

            snaps_by_student: dict[int, list[RiskSnapshotModel]] = {}
            users_map: dict[int, UserModel] = {}
            students_map: dict[int, StudentModel] = {}
            if all_student_ids:
                for s in db.scalars(
                    select(RiskSnapshotModel)
                    .where(RiskSnapshotModel.student_id.in_(all_student_ids))
                    .order_by(RiskSnapshotModel.computed_at.desc())
                ).all():
                    snaps_by_student.setdefault(s.student_id, []).append(s)

                users_map = {
                    u.id: u
                    for u in db.scalars(
                        select(UserModel).where(UserModel.id.in_(all_student_ids))
                    ).all()
                }
                students_map = {
                    st.user_id: st
                    for st in db.scalars(
                        select(StudentModel).where(StudentModel.user_id.in_(all_student_ids))
                    ).all()
                }

            for cid in taught_course_ids:
                course = courses_map.get(cid)
                if not course:
                    continue

                enrolled_student_ids = enrolled_by_course.get(cid, [])
                if not enrolled_student_ids:
                    continue

                for sid in enrolled_student_ids:
                    st_snaps = snaps_by_student.get(sid)
                    if not st_snaps:
                        continue
                    s = st_snaps[0]
                    if s.band in ("Critical", "At risk"):
                        st_user = users_map.get(sid)
                        st_model = students_map.get(sid)
                        s_name = st_user.name if st_user else f"Student #{sid}"
                        roll = f" ({st_model.roll_no})" if st_model and st_model.roll_no else ""
                        warnings.append(
                            WarningSignal(
                                kind="risk_band",
                                severity="critical" if s.band == "Critical" else "high",
                                title=f"{'🆘' if s.band == 'Critical' else '⚠️'} Student {s.band} — {course.code}",
                                message=f"{s_name}{roll} is in {s.band} band (Risk score: {float(s.score):.1f}).",
                                course_id=cid,
                                course_code=course.code,
                                value=float(s.score),
                            )
                        )

            urgent_assignments = list(
                db.scalars(
                    select(AssignmentModel).where(
                        AssignmentModel.course_id.in_(taught_course_ids),
                        AssignmentModel.is_published.is_(True),
                        AssignmentModel.due_at >= now - timedelta(hours=1),
                        AssignmentModel.due_at <= now + timedelta(hours=48),
                    )
                ).all()
            )
            for asgn in urgent_assignments:
                course = courses_map.get(asgn.course_id)
                due = asgn.due_at
                if due.tzinfo is None:
                    due = due.replace(tzinfo=timezone.utc)
                hours_left = (due - now).total_seconds() / 3600
                warnings.append(
                    WarningSignal(
                        kind="deadline",
                        severity="high" if hours_left < 12 else "medium",
                        title=f"⏰ Assignment Due — {asgn.title[:40]}",
                        message=f"Submissions closing in {int(max(0, hours_left))}h for {course.code if course else ''}.",
                        course_id=asgn.course_id,
                        course_code=course.code if course else "",
                        assignment_id=asgn.id,
                        value=max(0.0, hours_left),
                    )
                )

    return warnings[:25]


# ──────────────────────────────────────────────────────────────────────────────
# What-if Simulation
# ──────────────────────────────────────────────────────────────────────────────


@router.post(
    "/simulate",
    response_model=SimulateResponse,
    summary="Impact preview attendance simulation",
)
def simulate_attendance(
    payload: SimulateRequest,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Preview the impact of hypothetical absences on attendance eligibility and reserve cushion.
    Returns current vs. simulated cushion and attendance percentage.
    """
    user, student = _get_user_and_student(current_user, db)
    user_id = user.id
    course = db.get(CourseModel, payload.course_id)
    if not course:
        raise NotFoundError(f"Course {payload.course_id} not found.")

    config, _ = load_risk_config(db)

    if student:
        att = get_attendance_inputs(db, user_id, payload.course_id)
        attended = att["attended"]
        held = att["held"]
        total_classes = att["total_classes"]
        holiday_count = att["holiday_count"]
    else:
        # For faculty testing what-if simulator on this course:
        total_classes = course.total_classes or 45
        held_count = len(
            list(
                db.scalars(
                    select(ClassSessionModel.id).where(
                        ClassSessionModel.course_id == payload.course_id,
                        ClassSessionModel.is_cancelled.is_(False),
                        ClassSessionModel.held_on <= date.today(),
                    )
                ).all()
            )
        )
        held = held_count if held_count > 0 else 15
        attended = int(held * 0.75)
        holiday_count = 0

    curr = compute_attendance_buffer(
        attended=attended,
        held=held,
        total_classes=total_classes,
        min_classes=config.min_classes,
        holiday_count=holiday_count,
    )

    n_missed = payload.miss_count
    sim_held = min(total_classes, held + n_missed)

    sim = compute_attendance_buffer(
        attended=attended,
        held=sim_held,
        total_classes=total_classes,
        min_classes=config.min_classes,
        holiday_count=holiday_count,
    )

    is_recoverable = (sim["buffer"] is not None and sim["buffer"] >= 0) or (
        attended + (sim["remaining"] or 0) >= (sim["required"] or 0)
    )

    curr_pct = curr.get("attendance_pct")
    sim_pct = sim.get("attendance_pct")
    curr_buf = curr.get("buffer")
    sim_buf = sim.get("buffer")

    if not is_recoverable:
        impact = (
            f"With {n_missed} absence(s), attendance would drop to {sim_pct}%, "
            f"making eligibility not recoverable by attendance alone."
        )
        msg = impact
    elif sim_buf is not None and sim_buf == 0:
        impact = f"With {n_missed} absence(s), your reserve cushion reaches 0 classes. Attendance would be {sim_pct}%."
        msg = impact
    else:
        pct_diff = round((sim_pct or 0) - (curr_pct or 0), 1)
        impact = (
            f"With {n_missed} absence(s): attendance changes from {curr_pct}% to {sim_pct}% "
            f"({pct_diff}%), reserve cushion from {curr_buf} to {sim_buf} classes."
        )
        msg = f"Reserve cushion would become {sim_buf} classes with {sim_pct}% attendance."

    return SimulateResponse(
        course_id=payload.course_id,
        miss_count=n_missed,
        current_buffer=curr_buf,
        simulated_buffer=sim_buf,
        current_attendance_pct=curr_pct,
        simulated_attendance_pct=sim_pct,
        is_recoverable=is_recoverable,
        status_message=msg,
        impact_description=impact,
    )


# ──────────────────────────────────────────────────────────────────────────────
# Deadlines
# ──────────────────────────────────────────────────────────────────────────────


@router.get(
    "/deadlines",
    response_model=List[DeadlineItemOut],
    summary="Upcoming deadlines with urgency for calendar/heatmap view",
)
def get_my_deadlines(
    days: int = Query(30, ge=1, le=120, description="Lookahead window in days"),
    include_past: bool = Query(False, description="Include recently past deadlines (last 7 days)"),
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user, student = _get_user_and_student(current_user, db)
    user_id = user.id

    if student:
        enrolled_courses = list(
            db.scalars(
                select(EnrolmentModel.course_id).where(EnrolmentModel.student_id == user_id)
            ).all()
        )
    else:
        enrolled_courses = list(
            db.scalars(
                select(CourseStaffModel.course_id).where(CourseStaffModel.user_id == user_id)
            ).all()
        )
        if not enrolled_courses:
            enrolled_courses = list(db.scalars(select(CourseModel.id)).all())

    if not enrolled_courses:
        return []

    now = datetime.now(timezone.utc)
    cutoff = now + timedelta(days=days)
    lookback = now - timedelta(days=7) if include_past else now - timedelta(hours=1)

    assignments = list(
        db.scalars(
            select(AssignmentModel)
            .where(
                AssignmentModel.course_id.in_(enrolled_courses),
                AssignmentModel.is_published == True,  # noqa: E712
                AssignmentModel.due_at >= lookback,
                AssignmentModel.due_at <= cutoff,
            )
            .order_by(AssignmentModel.due_at.asc())
        ).all()
    )

    asgn_ids = [a.id for a in assignments]
    submissions = (
        list(
            db.scalars(
                select(SubmissionModel).where(
                    SubmissionModel.assignment_id.in_(asgn_ids),
                    SubmissionModel.student_id == user_id,
                )
            ).all()
        )
        if student
        else []
    )
    sub_map = {s.assignment_id: s.status for s in submissions}

    items: list[DeadlineItemOut] = []
    course_cache: dict[int, CourseModel] = {}

    for a in assignments:
        if a.course_id not in course_cache:
            course_cache[a.course_id] = db.get(CourseModel, a.course_id)
        c = course_cache[a.course_id]

        due = a.due_at
        if due.tzinfo is None:
            due = due.replace(tzinfo=timezone.utc)

        hard_deadline = due + timedelta(hours=a.grace_hours)
        days_remaining = (due.date() - now.date()).days

        if student:
            sub_status = sub_map.get(a.id, "pending")
            if sub_status == "pending" and due < now:
                if hard_deadline < now:
                    sub_status = "missed"
                else:
                    sub_status = "pending"  # In grace period

            # Urgency classification
            if sub_status in ("on_time", "late", "excused"):
                urgency = "submitted"
            elif days_remaining < 0:
                urgency = "overdue"
            elif days_remaining == 0:
                urgency = "urgent"
            elif days_remaining <= 2:
                urgency = "soon"
            else:
                urgency = "normal"
        else:
            sub_status = "active" if hard_deadline >= now else "closed"
            if days_remaining < 0:
                urgency = "overdue"
            elif days_remaining == 0:
                urgency = "urgent"
            elif days_remaining <= 2:
                urgency = "soon"
            else:
                urgency = "normal"

        items.append(
            DeadlineItemOut(
                assignment_id=a.id,
                course_id=a.course_id,
                course_code=c.code if c else "",
                title=a.title,
                kind=a.kind,
                due_at=due,
                grace_hours=a.grace_hours,
                hard_deadline=hard_deadline,
                status=sub_status,
                days_remaining=days_remaining,
                urgency=urgency,
            )
        )

    return items


# ──────────────────────────────────────────────────────────────────────────────
# Attendance Calendar
# ──────────────────────────────────────────────────────────────────────────────


@router.get(
    "/calendar/{year}/{month}",
    summary="Monthly attendance calendar view",
)
def get_attendance_calendar(
    year: int,
    month: int,
    course_id: Optional[int] = Query(None, description="Optional course ID to filter calendar by"),
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Return a day-by-day calendar view for the user for a given month.

    Each day shows:
    - Actual attendance status (past days): present / absent / late (or conducted for faculty)
    - Future class schedule + student's planned holiday status
    - Whether the day is an institution holiday or weekend
    - Running attendance percentage up to that day

    Use POST /me/holidays to mark future dates as planned absences.
    """
    if not (1 <= month <= 12):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Month must be between 1 and 12.",
        )
    if year < 2020 or year > 2100:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Year must be between 2020 and 2100.",
        )

    user, _ = _get_user_and_student(current_user, db)
    calendar = build_attendance_calendar(db, user.id, year, month, course_id=course_id)

    # Preload approved leaves for this student to attach DL/ML badges & lecture marks
    from app.models.attendance import ClassSessionModel
    from app.models.leave import LeaveRequestModel
    from app.services.attendance_stats import (
        _leave_covers_session,
        _parse_leave_lectures,
    )

    approved_leaves = db.scalars(
        select(LeaveRequestModel).where(
            LeaveRequestModel.student_id == user.id,
            LeaveRequestModel.status == "approved",
        )
    ).all()

    session_lec_map: dict[int, int] = {}
    all_sess_ids = [
        s.get("session_id")
        for d in calendar.days
        for s in d.sessions
        if s.get("session_id")
    ]
    if all_sess_ids:
        for sid, lno in db.execute(
            select(ClassSessionModel.id, ClassSessionModel.lecture_no).where(
                ClassSessionModel.id.in_(all_sess_ids)
            )
        ).all():
            session_lec_map[sid] = int(lno or 1)

    serialized_days = []
    for d in calendar.days:
        d_date = date.fromisoformat(d.date)
        day_leaves = []
        for lv in approved_leaves:
            if lv.date_from <= d_date <= lv.date_to:
                day_leaves.append({
                    "id": lv.id,
                    "type": lv.type,
                    "badge": "DL" if lv.type == "duty" else "ML",
                    "mode": getattr(lv, "mode", None) or "full_day",
                    "lecture_nos": sorted(_parse_leave_lectures(getattr(lv, "lecture_nos", None)))
                    if (getattr(lv, "mode", None) == "lectures")
                    else [],
                })

        enriched_sessions = []
        for s in d.sessions:
            s_copy = dict(s)
            sid = s_copy.get("session_id")
            lec_no = session_lec_map.get(sid, 1) if sid else 1
            s_copy["lecture_no"] = lec_no
            leave_badge = None
            for lv in approved_leaves:
                if _leave_covers_session(lv, d_date, lec_no):
                    leave_badge = "DL" if lv.type == "duty" else "ML"
                    if lv.type == "duty":
                        break
            s_copy["leave_type"] = leave_badge
            enriched_sessions.append(s_copy)

        serialized_days.append({
            "date": d.date,
            "weekday": d.weekday,
            "is_weekend": d.is_weekend,
            "is_institution_holiday": d.is_institution_holiday,
            "is_student_planned_holiday": d.is_student_planned_holiday,
            "is_holiday": getattr(d, "is_holiday", d.is_institution_holiday or d.is_student_planned_holiday),
            "holiday_label": getattr(d, "holiday_label", None),
            "has_class": d.has_class,
            "attendance_status": d.attendance_status,
            "attendance_pct_so_far": d.attendance_pct_so_far,
            "classes_held_today": getattr(d, "classes_held_today", len(d.sessions)),
            "classes_attended_today": getattr(d, "classes_attended_today", sum(1 for s in d.sessions if s.get("status") == "present")),
            "attendance_ratio": getattr(d, "attendance_ratio", None),
            "sessions": enriched_sessions,
            "courses": enriched_sessions,
            "leaves": day_leaves,
            "is_past": d.is_past,
            "is_today": d.is_today,
        })

    return {
        "student_id": calendar.student_id,
        "year": calendar.year,
        "month": calendar.month,
        "month_name": calendar.month_name,
        "total_held_so_far": calendar.total_held_so_far,
        "total_attended_so_far": calendar.total_attended_so_far,
        "monthly_attendance_pct": calendar.monthly_attendance_pct,
        "days": serialized_days,
    }


# ──────────────────────────────────────────────────────────────────────────────
# Student-Planned Holidays
# ──────────────────────────────────────────────────────────────────────────────


@router.get(
    "/holidays",
    response_model=List[StudentHolidayOut],
    summary="List student's planned holidays / absences",
)
def list_my_holidays(
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return all dates the student has marked as planned absences."""
    user, student = _get_user_and_student(current_user, db)
    if not student:
        return []

    holidays = db.scalars(
        select(StudentHolidayModel)
        .where(StudentHolidayModel.student_id == user.id)
        .order_by(StudentHolidayModel.holiday_date.asc())
    ).all()

    return [
        StudentHolidayOut(
            id=h.id,
            holiday_date=h.holiday_date,
            date=h.holiday_date,
            reason=h.reason,
            label=h.reason,
            is_future_plan=h.is_future_plan,
            created_at=h.created_at,
        )
        for h in holidays
    ]


@router.post(
    "/holidays",
    response_model=StudentHolidayOut,
    status_code=status.HTTP_201_CREATED,
    summary="Mark a date as a planned absence",
)
def mark_holiday(
    payload: StudentHolidayIn,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Mark a future date as a planned absence (holiday).

    If this date already has a class session in any enrolled course,
    the system will factor this into the academic pressure forecast
    and attendance calendar view.

    **If a date is NOT marked → the system assumes you plan to attend class.**
    """
    user, student = _get_user_and_student(current_user, db)
    if not student:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Planned absences are only applicable to student accounts.",
        )

    user_id = user.id

    # Check for duplicate
    existing = db.scalar(
        select(StudentHolidayModel).where(
            StudentHolidayModel.student_id == user_id,
            StudentHolidayModel.holiday_date == payload.holiday_date,
        )
    )
    if existing:
        raise ConflictError(
            f"Date {payload.holiday_date} is already marked as a planned holiday."
        )

    today = date.today()
    is_future = payload.holiday_date >= today

    holiday = StudentHolidayModel(
        student_id=user_id,
        holiday_date=payload.holiday_date,
        reason=payload.reason,
        is_future_plan=is_future,
        created_at=datetime.now(timezone.utc),
    )
    db.add(holiday)
    db.commit()
    db.refresh(holiday)

    return StudentHolidayOut(
        id=holiday.id,
        holiday_date=holiday.holiday_date,
        date=holiday.holiday_date,
        reason=holiday.reason,
        label=holiday.reason,
        is_future_plan=holiday.is_future_plan,
        created_at=holiday.created_at,
    )


@router.delete("/holidays", summary="Reset all planned holidays")
def reset_all_holidays(
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user, student = _get_user_and_student(current_user, db)
    if not student:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Planned absences are only applicable to student accounts.",
        )
    deleted_count = db.query(StudentHolidayModel).filter(
        StudentHolidayModel.student_id == user.id
    ).delete()
    db.commit()
    return {"message": "All planned leaves reset successfully", "deleted": deleted_count}


@router.delete(
    "/holidays/{holiday_date}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Unmark a planned holiday",
)
def delete_holiday(
    holiday_date: date,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Remove a date from the student's planned holidays."""
    user, student = _get_user_and_student(current_user, db)
    if not student:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Planned absences are only applicable to student accounts.",
        )

    user_id = user.id

    holiday = db.scalar(
        select(StudentHolidayModel).where(
            StudentHolidayModel.student_id == user_id,
            StudentHolidayModel.holiday_date == holiday_date,
        )
    )
    if not holiday:
        raise NotFoundError(f"No planned holiday found for date {holiday_date}.")

    db.delete(holiday)
    db.commit()
    return None


# ──────────────────────────────────────────────────────────────────────────────
# Academic Pressure Forecast / Heatmap
# ──────────────────────────────────────────────────────────────────────────────


@router.get(
    "/forecast",
    response_model=MonthlyForecastOut,
    summary="PRD Module F monthly academic pressure forecast",
)
def get_monthly_forecast(
    month: str = Query(..., description="Target month in YYYY-MM format", pattern=r"^\d{4}-\d{2}$"),
    student_id: Optional[int] = Query(None, description="Optional student ID (must match caller)"),
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Return the PRD Module F per-day academic pressure forecast for a given month (YYYY-MM).
    Strictly scoped to the authenticated caller; passing another student's ID returns 403.
    """
    user, _ = _get_user_and_student(current_user, db)
    if student_id is not None and student_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: you can only view your own academic pressure forecast.",
        )

    try:
        year_str, month_str = month.split("-")
        year_num, month_num = int(year_str), int(month_str)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Month must be in YYYY-MM format.",
        )

    if not (1 <= month_num <= 12) or not (2020 <= year_num <= 2100):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid year or month.",
        )

    return compute_forecast(db, user.id, year_num, month_num)


@router.get(
    "/pressure-forecast/{year}/{month}",
    summary="Academic pressure forecast / heatmap for a month",
)
def get_pressure_forecast(
    year: int,
    month: int,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Return per-day academic pressure scores (0–100) for a given month.

    **Pressure score components:**
    - Deadline pressure (0–45): urgency of unsubmitted assignments due soon
    - Attendance pressure (0–30): days where missing class is risky
    - Exam proximity pressure (0–25): closeness to exam-type assignments
    """
    if not (1 <= month <= 12):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Month must be between 1 and 12.",
        )

    user, _ = _get_user_and_student(current_user, db)
    summary = compute_monthly_pressure(db, user.id, year, month)

    return {
        "year": summary.year,
        "month": summary.month,
        "summary": {
            "avg_pressure_score": summary.avg_pressure_score,
            "max_pressure_score": summary.max_pressure_score,
            "max_pressure_date": summary.max_pressure_date,
            "high_pressure_days": summary.high_pressure_days,
            "critical_days": summary.critical_days,
            "total_deadlines": summary.total_deadlines,
            "total_exams": summary.total_exams,
            "must_attend_days": summary.must_attend_days,
        },
        "days": [
            {
                "date": d.date,
                "pressure_score": d.pressure_score,
                "deadline_pressure": d.deadline_pressure,
                "attendance_pressure": d.attendance_pressure,
                "exam_pressure": d.exam_pressure,
                "day_type": d.day_type,
                "must_attend": d.must_attend,
                "assignments_due": d.assignments_due,
                "has_class": d.has_class,
                "attendance_record": d.attendance_record,
                "is_student_holiday": d.is_student_holiday,
                "is_institution_holiday": d.is_institution_holiday,
                "warnings": d.warnings,
            }
            for d in summary.days
        ],
    }


# ──────────────────────────────────────────────────────────────────────────────
# On-demand reminder dispatch
# ──────────────────────────────────────────────────────────────────────────────


@router.post(
    "/check-reminders",
    summary="On-demand: dispatch deadline reminders for current student",
)
async def check_reminders(
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Trigger an immediate scan for upcoming deadlines and dispatch
    notification reminders for any that haven't already been sent.
    """
    user, student = _get_user_and_student(current_user, db)
    if not student:
        return {
            "status": "ok",
            "reminders_dispatched": 0,
            "message": "Only students receive assignment reminders.",
        }
    created = await dispatch_deadline_reminders(db, user.id)
    return {
        "status": "ok",
        "reminders_dispatched": created,
        "message": f"{created} new reminder(s) sent." if created else "No new reminders needed.",
    }


# ---------------------------------------------------------------------------
# Leave Planner Live Projection & Tasks Endpoints
# ---------------------------------------------------------------------------


class PlanProjectRequest(BaseModel):
    planned_dates: List[str] = Field(default_factory=list, description="List of YYYY-MM-DD strings planned as absent")
    course_id: Optional[int] = Field(None, description="Optional single course filter")


class CourseProjectionOut(BaseModel):
    course_id: int
    code: str
    name: str
    total_classes: int
    held: int
    attended: int
    current_buffer: Optional[int]
    planned_misses: int
    spare_misses_left: Optional[int]
    projected_final_percent: Optional[float]
    projected_band: str
    is_recoverable: bool
    status_message: str


class PlanProjectResponse(BaseModel):
    planned_days_count: int
    courses: List[CourseProjectionOut]
    is_recoverable: bool
    status_message: str


@router.post(
    "/plan/project",
    response_model=PlanProjectResponse,
    summary="Compute live leave projection across enrolled courses",
)
def project_leave_plan(
    payload: PlanProjectRequest,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Computes date-based planned leave projection per course (Section B & C):
      spare_misses_left = buffer - planned
      projected_final_percent = (attended + remaining - planned) / total_classes
      spare < 0 -> 'Not recoverable by attendance alone'
    Projection never alters official risk scores.
    """
    user, student = _get_user_and_student(current_user, db)
    user_id = user.id

    enrolled = list(
        db.scalars(
            select(EnrolmentModel.course_id).where(EnrolmentModel.student_id == user_id)
        ).all()
    ) if student else []

    if not enrolled:
        # Fallback for teaching staff testing planner
        enrolled = [c.id for c in db.scalars(select(CourseModel).limit(3)).all()]

    if payload.course_id:
        enrolled = [cid for cid in enrolled if cid == payload.course_id] or [payload.course_id]

    planned_count = len(payload.planned_dates)
    results: List[CourseProjectionOut] = []
    all_recoverable = True

    for cid in enrolled:
        course = db.get(CourseModel, cid)
        if not course:
            continue

        try:
            risk_data = calculate_student_course_risk(db, user_id, cid)
        except Exception:
            risk_data = {}

        total_classes = risk_data.get("total_classes", course.total_classes or 45)
        held = risk_data.get("held", 0)
        attended = risk_data.get("attended", 0)
        curr_buffer = risk_data.get("buffer")
        remaining = max(0, total_classes - held)

        # Count how many planned absences apply to this course
        # Default: 1 class missed per planned day up to remaining
        planned_misses = min(planned_count, remaining)

        spare_misses = (curr_buffer - planned_misses) if curr_buffer is not None else None
        projected_att = max(0, attended + (remaining - planned_misses))
        projected_pct = round((projected_att / total_classes) * 100, 2) if total_classes > 0 else 0.0

        if spare_misses is not None and spare_misses < 0:
            is_recoverable = False
            all_recoverable = False
            projected_band = "Critical"
            status_message = "Not recoverable by attendance alone"
        else:
            is_recoverable = True
            if projected_pct >= 75.0:
                projected_band = "Safe"
                status_message = f"Can miss up to {spare_misses} more class(es)" if spare_misses is not None else "On track"
            elif projected_pct >= 65.0:
                projected_band = "Watch"
                status_message = f"Borderline attendance ({projected_pct}%). Keep an eye."
            else:
                projected_band = "At risk"
                status_message = "Projected below 65%. Needs attention."

        results.append(
            CourseProjectionOut(
                course_id=cid,
                code=course.code,
                name=course.name,
                total_classes=total_classes,
                held=held,
                attended=attended,
                current_buffer=curr_buffer,
                planned_misses=planned_misses,
                spare_misses_left=spare_misses,
                projected_final_percent=projected_pct,
                projected_band=projected_band,
                is_recoverable=is_recoverable,
                status_message=status_message,
            )
        )

    return PlanProjectResponse(
        planned_days_count=planned_count,
        courses=results,
        is_recoverable=all_recoverable,
        status_message="Projection, not your official status",
    )


class TaskItemOut(BaseModel):
    id: int
    type: str  # 'assignment' | 'notice'
    title: str
    course_code: str
    course_name: str
    due_at: str
    days_remaining: Optional[int] = None
    submitted: bool = False
    submission_id: Optional[int] = None
    kind: str = "assignment"
    urgent: bool = False
    reminder_state: str = "scheduled"


@router.get("/tasks", response_model=List[TaskItemOut], summary="Combined tasks and deadlines for current user")
def get_my_tasks(
    days: int = Query(60, ge=1, le=365),
    course_id: Optional[int] = Query(None),
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Returns unified task list (assignments + notice deadlines)
    with days remaining, submitted status, and reminder state.
    """
    user, student = _get_user_and_student(current_user, db)
    user_id = user.id
    today = date.today()

    tasks: List[TaskItemOut] = []

    if student:
        enrolled_courses = list(
            db.scalars(
                select(EnrolmentModel.course_id).where(EnrolmentModel.student_id == user_id)
            ).all()
        )
        if course_id:
            enrolled_courses = [c for c in enrolled_courses if c == course_id]

        if enrolled_courses:
            # 1. Assignments
            assignments = db.scalars(
                select(AssignmentModel).where(
                    AssignmentModel.course_id.in_(enrolled_courses),
                    AssignmentModel.is_published.is_(True),
                )
            ).all()

            # Submissions by student (exclude synthetic 'missed' placeholders)
            subs = db.scalars(
                select(SubmissionModel).where(
                    SubmissionModel.student_id == user_id,
                    SubmissionModel.status != "missed",
                )
            ).all()
            sub_map = {s.assignment_id: s for s in subs}
            courses_map = {
                c.id: c
                for c in db.scalars(
                    select(CourseModel).where(CourseModel.id.in_(enrolled_courses))
                ).all()
            }

            for a in assignments:
                due_d = a.due_at.date() if hasattr(a.due_at, 'date') else None
                days_rem = (due_d - today).days if due_d else None
                c = courses_map.get(a.course_id)
                sub = sub_map.get(a.id)

                tasks.append(
                    TaskItemOut(
                        id=a.id,
                        type="assignment",
                        title=a.title,
                        course_code=c.code if c else "GEN",
                        course_name=c.name if c else "General Course",
                        due_at=a.due_at.isoformat() if a.due_at else None,
                        days_remaining=days_rem,
                        submitted=sub is not None,
                        submission_id=sub.id if sub else None,
                        kind="assignment",
                        urgent=days_rem is not None and 0 <= days_rem <= 2,
                        reminder_state="sent" if sub else ("scheduled" if days_rem and days_rem >= 0 else "missed"),
                    )
                )

        # 2. Notice deadlines
        from app.models.notice import (
            NoticeDeadlineModel,
            NoticeModel,
            NoticeRecipientModel,
        )
        try:
            recipient_records = db.scalars(
                select(NoticeRecipientModel).where(NoticeRecipientModel.user_id == user_id)
            ).all()
            notice_ids = [r.notice_id for r in recipient_records]
            if notice_ids:
                deadlines = db.scalars(
                    select(NoticeDeadlineModel).where(NoticeDeadlineModel.notice_id.in_(notice_ids))
                ).all()
                done_map = {r.notice_id: r.done_at is not None for r in recipient_records}
                notices_map = {
                    nt.id: nt
                    for nt in db.scalars(
                        select(NoticeModel).where(NoticeModel.id.in_(notice_ids))
                    ).all()
                }

                for nd in deadlines:
                    n = notices_map.get(nd.notice_id)
                    if not n or n.status == "archived":
                        continue
                    due_str = nd.at[:10] if nd.at else str(today)
                    try:
                        due_d = datetime.fromisoformat(due_str).date()
                        days_rem = (due_d - today).days
                    except Exception:
                        days_rem = None

                    tasks.append(
                        TaskItemOut(
                            id=10000 + nd.id,
                            type="notice",
                            title=f"[Notice] {nd.label}",
                            course_code="NOTICE",
                            course_name=n.title if n else "Notice",
                            due_at=nd.at,
                            days_remaining=days_rem,
                            submitted=done_map.get(nd.notice_id, False),
                            kind=nd.kind,
                            urgent=n.urgent if n else False,
                            reminder_state="done" if done_map.get(nd.notice_id) else "scheduled",
                        )
                    )
        except Exception:
            pass  # Notice tables might not be populated yet

    else:
        # Faculty: assignments for courses they teach (via CourseStaffModel)
        from app.models.course import CourseStaffModel
        staff_course_ids = list(db.scalars(
            select(CourseStaffModel.course_id).where(CourseStaffModel.user_id == user_id)
        ).all())
        if staff_course_ids:
            assignments = db.scalars(
                select(AssignmentModel).where(AssignmentModel.course_id.in_(staff_course_ids))
            ).all()
            staff_courses_map = {
                c.id: c
                for c in db.scalars(
                    select(CourseModel).where(CourseModel.id.in_(staff_course_ids))
                ).all()
            }
        else:
            assignments = []
            staff_courses_map = {}
        for a in assignments:
            due_d = a.due_at.date() if hasattr(a.due_at, 'date') else None
            days_rem = (due_d - today).days if due_d else None
            c = staff_courses_map.get(a.course_id)
            tasks.append(
                TaskItemOut(
                    id=a.id,
                    type="assignment",
                    title=a.title,
                    course_code=c.code if c else "GEN",
                    course_name=c.name if c else "Course",
                    due_at=a.due_at.isoformat() if a.due_at else None,
                    days_remaining=days_rem,
                    submitted=False,
                    kind="assignment",
                    urgent=days_rem is not None and 0 <= days_rem <= 2,
                    reminder_state="scheduled",
                )
            )

    # Sort: pending first by due date, then submitted
    tasks.sort(key=lambda t: (t.submitted, t.days_remaining if t.days_remaining is not None else 9999))
    return tasks


class TimetableSlotOut(BaseModel):
    id: int
    course_id: int
    course_code: str
    course_name: str
    course_short_name: Optional[str] = None
    teacher_name: str
    room_name: Optional[str] = None
    day: int  # 0=Mon .. 5=Sat
    day_name: str
    period_label: str
    kind: str
    section: Optional[str] = "A"


DAY_LABELS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]


@router.get("/timetable", response_model=List[TimetableSlotOut], summary="Get current user weekly timetable")
def get_my_timetable(
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Returns weekly timetable slots (Monday to Saturday) for current user.
    """
    from app.models.timetable import (
        RoomModel,
        TimetableSlotModel,
        TimetableVersionModel,
    )
    user, student = _get_user_and_student(current_user, db)
    user_id = user.id

    # Find latest published version(s) — prefer user's department version
    # For faculty/coordinators, look in their department's published version first
    dept_id = user.department_id

    # Get all published versions (ordered by id desc to prefer latest)
    all_published = db.scalars(
        select(TimetableVersionModel)
        .where(TimetableVersionModel.status == "published")
        .order_by(TimetableVersionModel.id.desc())
    ).all()

    # Prefer dept-specific version
    version = None
    if dept_id:
        version = next((v for v in all_published if v.department_id == dept_id), None)
    if not version and all_published:
        version = all_published[0]

    slots: List[TimetableSlotModel] = []
    if version:
        if student:
            enrolled = list(
                db.scalars(
                    select(EnrolmentModel.course_id).where(EnrolmentModel.student_id == user_id)
                ).all()
            )
            st_sec = "A"
            if student.roll_no:
                digits = "".join(filter(str.isdigit, student.roll_no))
                if digits:
                    num = int(digits)
                    if num <= 20:
                        st_sec = "A"
                    elif num <= 40:
                        st_sec = "B"
                    elif num <= 60:
                        st_sec = "C"
                    elif num <= 80:
                        st_sec = "D"
                    else:
                        st_sec = "E"

            base_q = select(TimetableSlotModel).where(
                TimetableSlotModel.version_id == version.id,
                TimetableSlotModel.course_id.in_(enrolled),
            )
            section_slots = list(
                db.scalars(base_q.where(TimetableSlotModel.section == st_sec)).all()
            )
            slots = section_slots if section_slots else list(db.scalars(base_q).all())
        else:
            # Faculty/coordinator: get slots where this user is the teacher
            slots = list(db.scalars(
                select(TimetableSlotModel).where(
                    TimetableSlotModel.version_id == version.id,
                    TimetableSlotModel.teacher_id == user_id,
                )
            ).all())

            # If no slots for this specific user, show all slots in department version
            # (for admin/coordinator review)
            if not slots and version:
                slots = list(db.scalars(
                    select(TimetableSlotModel).where(
                        TimetableSlotModel.version_id == version.id,
                    )
                ).all())

    # If no slots found in DB at all, generate synthetic weekly timetable from courses
    if not slots:
        dept_courses = db.scalars(
            select(CourseModel).where(CourseModel.department_id == dept_id).limit(6)
        ).all() if dept_id else []
        courses = dept_courses or db.scalars(select(CourseModel).limit(6)).all()
        results: List[TimetableSlotOut] = []
        slot_id = 1
        periods = ["P1", "P2", "P3", "P4", "P5"]
        for d in range(5):  # Mon-Fri
            c1 = courses[d % len(courses)]
            c2 = courses[(d + 1) % len(courses)]
            results.append(
                TimetableSlotOut(
                    id=slot_id,
                    course_id=c1.id,
                    course_code=c1.code,
                    course_name=c1.name,
                    course_short_name=getattr(c1, "short_name", None) or c1.code,
                    teacher_name=user.name,
                    room_name="Room 101",
                    day=d,
                    day_name=DAY_LABELS[d],
                    period_label=periods[0],
                    kind="lecture",
                    section="A",
                )
            )
            slot_id += 1
            results.append(
                TimetableSlotOut(
                    id=slot_id,
                    course_id=c2.id,
                    course_code=c2.code,
                    course_name=c2.name,
                    course_short_name=getattr(c2, "short_name", None) or c2.code,
                    teacher_name=user.name,
                    room_name="Lab 201",
                    day=d,
                    day_name=DAY_LABELS[d],
                    period_label=periods[2],
                    kind="lab" if d % 2 == 1 else "lecture",
                    section="A",
                )
            )
            slot_id += 1
        return results

    results = []
    for s in slots:
        c = db.get(CourseModel, s.course_id)
        t = db.get(UserModel, s.teacher_id)
        r = db.get(RoomModel, s.room_id) if s.room_id else None
        results.append(
            TimetableSlotOut(
                id=s.id,
                course_id=s.course_id,
                course_code=c.code if c else "GEN",
                course_name=c.name if c else "Course",
                course_short_name=getattr(c, "short_name", None) or (c.code if c else "C"),
                teacher_name=t.name if t else "Faculty",
                room_name=r.name if r else "Room 101",
                day=s.day,
                day_name=DAY_LABELS[s.day] if 0 <= s.day < len(DAY_LABELS) else "Unknown",
                period_label=s.period_label,
                kind=s.kind,
                section=s.section or "A",
            )
        )
    return results


# ── Official Leave Requests (Phase 2) ───────────────────────────────────────
from app.api.v1.endpoints.leave import _create_leave_request
from app.api.v1.endpoints.leave import get_my_leave_requests as _get_my_leaves
from app.schemas.leave import LeaveRequestCreate, LeaveRequestOut


@router.post(
    "/leave-requests",
    response_model=LeaveRequestOut,
    status_code=status.HTTP_201_CREATED,
    summary="Submit a formal leave request (medical or duty)",
)
async def submit_my_leave_request(
    payload: LeaveRequestCreate,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    return await _create_leave_request(payload=payload, db=db, current_user=current_user)


@router.get(
    "/leave-requests",
    response_model=List[LeaveRequestOut],
    summary="List my formal leave requests",
)
async def list_my_leave_requests(
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    return await _get_my_leaves(db=db, current_user=current_user)


# ── Notification Preferences ─────────────────────────────────────────────────
class PreferencesPayload(BaseModel):
    offsets: dict = {"offset7d": True, "offset2d": True, "offset24h": True, "overdue": True}
    channels: dict = {"inApp": True, "email": True, "push": False}


@router.get("/preferences", summary="Get user notification preferences")
def get_my_preferences(
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    import json

    from app.models.user import UserPreferenceModel

    user_id = int(current_user["sub"])
    row = db.get(UserPreferenceModel, user_id)
    if not row:
        return PreferencesPayload().model_dump()
    try:
        return json.loads(row.preferences_json)
    except Exception:
        return PreferencesPayload().model_dump()


@router.put("/preferences", summary="Update user notification preferences")
def update_my_preferences(
    payload: PreferencesPayload,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    import json

    from app.models.user import UserPreferenceModel

    user_id = int(current_user["sub"])
    data = payload.model_dump()
    row = db.get(UserPreferenceModel, user_id)
    if row is None:
        row = UserPreferenceModel(user_id=user_id, preferences_json=json.dumps(data))
        db.add(row)
    else:
        row.preferences_json = json.dumps(data)
    db.commit()
    return data


# ──────────────────────────────────────────────────────────────────────────────
# Profile & Account Security (/me/profile, /me/change-password, /me/sign-out-all)
# ──────────────────────────────────────────────────────────────────────────────

import re as _re

from pydantic import ConfigDict

from app.core.rate_limit import RateLimiter
from app.core.security import get_password_hash, verify_password
from app.core.tokens import create_access_token
from app.models import (
    AuditLogModel,
    CondonationRequestModel,
    DeanAssignmentModel,
    DepartmentModel,
    LeaveRequestModel,
    OrganizationModel,
    SemesterModel,
)

_PHONE_RE = _re.compile(r"^\+?[0-9\s\-()]{7,20}$")
_PW_CHANGE_LIMITER = RateLimiter(
    requests_per_minute=5,
    window_seconds=300,
    key_prefix="pw_change",
)


def _enforce_own_profile(caller_id: int, target_user_id: Optional[int]) -> None:
    if target_user_id is not None and target_user_id != caller_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "PERM_403",
                "message": "Forbidden / Cannot access or modify another user's profile",
            },
        )


def _derive_duties(db: Session, user: UserModel) -> List[str]:
    duties: List[str] = []
    if user.role == "student":
        return ["student"]
    if user.role in ("faculty", "trainer", "mentor"):
        staff_roles = db.scalars(
            select(CourseStaffModel.role).where(CourseStaffModel.user_id == user.id)
        ).all()
        for r in staff_roles:
            if r and r not in duties:
                duties.append(r)
        mentee_count = db.scalar(
            select(func.count())
            .select_from(MentorAssignmentModel)
            .where(MentorAssignmentModel.mentor_id == user.id)
        ) or 0
        if mentee_count > 0 and "mentor" not in duties:
            duties.append("mentor")
        is_dean = db.scalar(
            select(DeanAssignmentModel.user_id).where(DeanAssignmentModel.user_id == user.id)
        )
        if is_dean is not None and "dean" not in duties:
            duties.append("dean")
        if not duties:
            duties = [user.role if user.role != "faculty" else "instructor"]
        return duties
    if user.role == "coordinator":
        duties = ["coordinator"]
        is_dean = db.scalar(
            select(DeanAssignmentModel.user_id).where(DeanAssignmentModel.user_id == user.id)
        )
        if is_dean is not None:
            duties.append("dean")
        return duties
    if user.role == "admin":
        return ["admin"]
    return [user.role]


class ProfileUpdateIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    phone: Optional[str] = Field(default=None, max_length=20)


class ChangePasswordIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    current_password: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str = Field(..., min_length=8, max_length=128)


@router.get("/profile", summary="Get full profile overview for current user")
def get_my_full_profile(
    user_id: Optional[int] = Query(default=None),
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    from app.services.attendance_stats import get_student_course_attendance

    caller_id = int(current_user.get("sub", 0))
    _enforce_own_profile(caller_id, user_id)

    user = db.get(UserModel, caller_id)
    if not user:
        raise NotFoundError("User not found.")

    dept = db.get(DepartmentModel, user.department_id) if user.department_id else None
    org = db.get(OrganizationModel, user.organization_id) if user.organization_id else None
    duties = _derive_duties(db, user)

    student_profile = None
    faculty_profile = None
    dean_profile = None
    admin_profile = None
    summary: List[dict] = []

    if user.role == "student":
        student = db.get(StudentModel, user.id)
        mentor_row = db.scalar(
            select(MentorAssignmentModel).where(MentorAssignmentModel.student_id == user.id)
        )
        mentor_user = db.get(UserModel, mentor_row.mentor_id) if mentor_row else None

        enrolled_courses = db.execute(
            select(CourseModel, SemesterModel)
            .join(EnrolmentModel, EnrolmentModel.course_id == CourseModel.id)
            .outerjoin(SemesterModel, SemesterModel.id == CourseModel.semester_id)
            .where(EnrolmentModel.student_id == user.id)
            .order_by(CourseModel.code)
        ).all()

        courses_out = []
        semester_name = None
        pcts = []
        for course, sem in enrolled_courses:
            if sem and not semester_name:
                semester_name = sem.name
            att = get_student_course_attendance(db, user.id, course.id)
            pct = att.get("attendance_pct")
            if pct is not None:
                pcts.append(float(pct))
            buf = att.get("buffer")
            if att.get("insufficient_data"):
                status_label = "Insufficient data"
            elif buf is not None and buf < 0:
                status_label = "Below 75%"
            elif buf == 0:
                status_label = "On threshold"
            else:
                status_label = "Safe"
            courses_out.append({
                "course_id": course.id,
                "code": course.code,
                "name": course.name,
                "present": att.get("present_count", 0),
                "dl": att.get("dl_counted", 0),
                "ml": att.get("ml_counted", 0),
                "held": att.get("held", 0),
                "attendance_pct": pct,
                "status": status_label,
            })

        leave_rows = db.scalars(
            select(LeaveRequestModel).where(LeaveRequestModel.student_id == user.id)
        ).all()
        leave_summary = {
            "total": len(leave_rows),
            "pending": sum(1 for r in leave_rows if r.status == "pending"),
            "approved": sum(1 for r in leave_rows if r.status == "approved"),
            "rejected": sum(1 for r in leave_rows if r.status == "rejected"),
        }

        avg_pct = f"{round(sum(pcts) / len(pcts), 1)}%" if pcts else "—"
        summary = [
            {"label": "Enrolled courses", "value": len(courses_out)},
            {"label": "Average attendance", "value": avg_pct},
            {"label": "Approved leaves", "value": leave_summary["approved"]},
            {"label": "Pending leaves", "value": leave_summary["pending"]},
        ]

        student_profile = {
            "roll_no": student.roll_no if student else None,
            "batch": student.batch if student else None,
            "programme": f"B.Tech {dept.code}" if dept else "B.Tech",
            "semester": semester_name or "Current",
            "section": student.section if student else None,
            "department_name": dept.name if dept else None,
            "mentor": (
                {
                    "id": mentor_user.id,
                    "name": mentor_user.name,
                    "email": mentor_user.email,
                }
                if mentor_user
                else None
            ),
            "courses": courses_out,
            "leave_summary": leave_summary,
        }

    elif user.role in ("faculty", "trainer", "mentor"):
        staff_rows = db.execute(
            select(CourseStaffModel, CourseModel)
            .join(CourseModel, CourseModel.id == CourseStaffModel.course_id)
            .where(CourseStaffModel.user_id == user.id)
            .order_by(CourseModel.code)
        ).all()
        courses_taught = [
            {
                "course_id": course.id,
                "code": course.code,
                "name": course.name,
                "role": cs.role,
            }
            for cs, course in staff_rows
        ]
        mentee_count = db.scalar(
            select(func.count())
            .select_from(MentorAssignmentModel)
            .where(MentorAssignmentModel.mentor_id == user.id)
        ) or 0
        coordinated_courses = [c for c in courses_taught if c["role"] == "course_coordinator"]

        duties_detail = []
        if courses_taught:
            duties_detail.append({
                "duty": "Course Teaching",
                "scope": f"{len(courses_taught)} course(s): {', '.join(c['code'] for c in courses_taught[:4])}",
            })
        if mentee_count > 0:
            duties_detail.append({
                "duty": "Academic Mentor",
                "scope": f"{mentee_count} assigned mentee(s)",
            })
        if coordinated_courses:
            duties_detail.append({
                "duty": "Course Coordinator",
                "scope": f"{len(coordinated_courses)} coordinated course(s)",
            })
        if "trainer" in duties or org is not None:
            duties_detail.append({
                "duty": "Industry Trainer",
                "scope": org.name if org else "External training partner",
            })

        summary = [
            {"label": "Courses", "value": len(courses_taught)},
            {"label": "Mentees", "value": mentee_count},
            {"label": "Coordinated", "value": len(coordinated_courses)},
            {"label": "Duties", "value": len(duties)},
        ]

        faculty_profile = {
            "department_name": dept.name if dept else None,
            "organization_name": org.name if org else None,
            "mentee_count": mentee_count,
            "courses": courses_taught,
            "duties_detail": duties_detail,
        }

    elif user.role == "coordinator":
        dept_filter = user.department_id
        student_q = select(func.count()).select_from(UserModel).where(UserModel.role == "student")
        teacher_q = select(func.count()).select_from(UserModel).where(
            UserModel.role.in_(["faculty", "trainer", "mentor"])
        )
        if dept_filter is not None:
            student_q = student_q.where(UserModel.department_id == dept_filter)
            teacher_q = teacher_q.where(UserModel.department_id == dept_filter)

        student_count = db.scalar(student_q) or 0
        teacher_count = db.scalar(teacher_q) or 0

        leave_pending_q = (
            select(func.count())
            .select_from(LeaveRequestModel)
            .join(UserModel, UserModel.id == LeaveRequestModel.student_id)
            .where(LeaveRequestModel.status == "pending")
        )
        cond_pending_q = (
            select(func.count())
            .select_from(CondonationRequestModel)
            .join(UserModel, UserModel.id == CondonationRequestModel.student_id)
            .where(CondonationRequestModel.status == "pending")
        )
        if dept_filter is not None:
            leave_pending_q = leave_pending_q.where(UserModel.department_id == dept_filter)
            cond_pending_q = cond_pending_q.where(UserModel.department_id == dept_filter)

        pending_approvals = (db.scalar(leave_pending_q) or 0) + (db.scalar(cond_pending_q) or 0)

        summary = [
            {"label": "Department", "value": dept.code if dept else "All"},
            {"label": "Students", "value": student_count},
            {"label": "Teachers", "value": teacher_count},
            {"label": "Pending approvals", "value": pending_approvals},
        ]

        dean_profile = {
            "department_name": dept.name if dept else "All departments",
            "student_count": student_count,
            "teacher_count": teacher_count,
            "pending_approvals": pending_approvals,
        }

    elif user.role == "admin":
        total_users = db.scalar(select(func.count()).select_from(UserModel)) or 0
        summary = [
            {"label": "Role", "value": "Admin"},
            {"label": "Total users", "value": total_users},
        ]
        admin_profile = {
            "role_label": "System Administrator",
            "total_users": total_users,
            "admin_console_path": "/admin",
        }

    audit_rows = db.scalars(
        select(AuditLogModel)
        .where(AuditLogModel.actor_id == user.id)
        .order_by(AuditLogModel.created_at.desc(), AuditLogModel.id.desc())
        .limit(10)
    ).all()
    recent_activity = [
        {
            "id": row.id,
            "entity": row.entity,
            "entity_id": row.entity_id,
            "action": row.action,
            "reason": row.reason,
            "created_at": row.created_at.isoformat() if row.created_at else None,
        }
        for row in audit_rows
    ]

    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "phone": user.phone,
        "role": user.role,
        "department_id": user.department_id,
        "department_name": dept.name if dept else None,
        "organization_id": user.organization_id,
        "organization_name": org.name if org else None,
        "duties": duties,
        "summary": summary[:4],
        "student_profile": student_profile,
        "faculty_profile": faculty_profile,
        "dean_profile": dean_profile,
        "admin_profile": admin_profile,
        "recent_activity": recent_activity,
    }


@router.patch("/profile", summary="Update editable profile fields (phone only)")
def update_my_profile(
    payload: ProfileUpdateIn,
    user_id: Optional[int] = Query(default=None),
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    caller_id = int(current_user.get("sub", 0))
    _enforce_own_profile(caller_id, user_id)

    user = db.get(UserModel, caller_id)
    if not user:
        raise NotFoundError("User not found.")

    raw_phone = payload.phone.strip() if payload.phone is not None else None
    new_phone = raw_phone if raw_phone else None
    if new_phone is not None and not _PHONE_RE.match(new_phone):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Phone number must be 7-20 characters using digits, spaces, +, -, or parentheses.",
        )

    old_phone = user.phone
    user.phone = new_phone
    import json as _json

    db.add(
        AuditLogModel(
            entity="user",
            entity_id=user.id,
            action="profile_phone_updated",
            old_value=_json.dumps({"phone": old_phone}),
            new_value=_json.dumps({"phone": new_phone}),
            actor_id=user.id,
            reason="User updated own phone number",
        )
    )
    db.commit()
    return {"phone": user.phone}


@router.post("/change-password", summary="Change password and revoke other sessions")
async def change_my_password(
    payload: ChangePasswordIn,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    caller_id = int(current_user.get("sub", 0))
    allowed, retry_after = await _PW_CHANGE_LIMITER.is_allowed(f"user:{caller_id}")
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many password change attempts. Try again in {retry_after}s.",
        )

    user = db.get(UserModel, caller_id)
    if not user:
        raise NotFoundError("User not found.")

    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect.",
        )

    if payload.new_password != payload.confirm_password:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="New password and confirmation do not match.",
        )

    pw = payload.new_password
    if (
        len(pw) < 8
        or not any(c.isupper() for c in pw)
        or not any(c.islower() for c in pw)
        or not any(c.isdigit() for c in pw)
    ):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Password must be at least 8 characters and include uppercase, lowercase, and a digit.",
        )

    if pw == payload.current_password:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="New password must be different from your current password.",
        )

    user.password_hash = get_password_hash(pw)
    user.must_change_password = False
    user.token_version = int(getattr(user, "token_version", 0) or 0) + 1
    import json as _json

    db.add(
        AuditLogModel(
            entity="user",
            entity_id=user.id,
            action="password_changed",
            old_value=None,
            new_value=_json.dumps({"token_version": user.token_version}),
            actor_id=user.id,
            reason="User changed own password",
        )
    )
    db.commit()

    new_access_token, _ = create_access_token({
        "sub": str(user.id),
        "email": user.email,
        "role": user.role,
        "department_id": user.department_id,
        "tv": user.token_version,
    })
    return {
        "message": "Password updated. All other sessions have been signed out.",
        "access_token": new_access_token,
    }


@router.post("/sign-out-all", summary="Sign out of all devices by revoking tokens")
def sign_out_all_devices(
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    caller_id = int(current_user.get("sub", 0))
    user = db.get(UserModel, caller_id)
    if not user:
        raise NotFoundError("User not found.")

    user.token_version = int(getattr(user, "token_version", 0) or 0) + 1
    import json as _json

    db.add(
        AuditLogModel(
            entity="user",
            entity_id=user.id,
            action="sign_out_all_devices",
            old_value=None,
            new_value=_json.dumps({"token_version": user.token_version}),
            actor_id=user.id,
            reason="User signed out of all devices",
        )
    )
    db.commit()
    return {"message": "Signed out of all devices."}


