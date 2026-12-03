"""
Integration & unit tests for PRD Module F: Academic Pressure Forecast (GET /api/v1/me/forecast).

Covers all 11 PRD test cases:
1. Exam due on D, assignment due on D+1, D is Must attend, 2 classes on D => score 6, level 3
2. Single assignment due on D with nothing else nearby => score 2, level 1
3. Buffer 1 with 2 classes on Friday => Must attend (1 - 2 < 0); buffer 11 with 1 class => Optional (11 - 1 = 10)
4. Day with exam due is Must attend regardless of buffer
5. 4 or more classes on a day adds exactly 1
6. Submitted/excused work adds 0; notice deadline marked done adds 0
7. Day with nothing due now and no deadline within 3 days is level 0
8. Breakdown lines sum to score on every day of a seeded month
9. Forecast never writes to risk_snapshots and never clears dash:{student_id}
10. Notice deadline adds 1 to forecast and has no effect on risk score
11. Another student passing someone else's student_id gets 403
"""

from datetime import date, datetime, timezone
from unittest.mock import patch

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.tokens import create_access_token
from app.models import (
    AssignmentModel,
    AttendanceRecordModel,
    ClassSessionModel,
    CourseModel,
    EnrolmentModel,
    RiskSnapshotModel,
    StudentModel,
    SubmissionModel,
    UserModel,
)
from app.models.notice import NoticeDeadlineModel, NoticeModel, NoticeRecipientModel
from app.services.pressure_forecast import compute_forecast
from app.services.risk import RiskConfig, compute_risk_score


def _auth_headers(user_id: int, role: str = "student", email: str = "student1@acadflow.edu"):
    token, _ = create_access_token({"sub": str(user_id), "role": role, "email": email})
    return {"Authorization": f"Bearer {token}"}


def _seed_course_with_buffer(
    db: Session,
    *,
    student_id: int,
    course_code: str,
    total_classes: int,
    held: int,
    attended: int,
    base_date: date = date(2026, 11, 1),
) -> CourseModel:
    course = CourseModel(
        code=course_code,
        name=f"{course_code} Name",
        semester_id=1,
        department_id=1,
        total_classes=total_classes,
    )
    db.add(course)
    db.flush()
    db.add(EnrolmentModel(student_id=student_id, course_id=course.id, enrolled_on=date(2026, 8, 1)))

    # Seed `held` past sessions in Oct 2026
    for i in range(held):
        sess = ClassSessionModel(
            course_id=course.id,
            held_on=date(2026, 10, (i % 28) + 1),
            lecture_no=(i // 28) + 1,
            is_cancelled=False,
        )
        db.add(sess)
        db.flush()
        status = "present" if i < attended else "absent"
        db.add(
            AttendanceRecordModel(
                student_id=student_id,
                session_id=sess.id,
                status=status,
                marked_by=1,
                marked_at=datetime.now(timezone.utc),
            )
        )
    db.commit()
    return course


def test_1_exam_plus_assignment_plus_must_attend_gives_score_6_level_3(db_session: Session):
    # Buffer = 1 (total=40, req=30, held=20, attended=11 => rem=20, still=19 => buf=1)
    course = _seed_course_with_buffer(
        db_session, student_id=1, course_code="CS501_T1", total_classes=40, held=20, attended=11
    )
    # Day D = 2026-12-08 (Tue): 2 classes (so 1 - 2 < 0 => Must attend +1)
    d = date(2026, 12, 8)
    db_session.add_all([
        ClassSessionModel(course_id=course.id, held_on=d, lecture_no=1, is_cancelled=False),
        ClassSessionModel(course_id=course.id, held_on=d, lecture_no=2, is_cancelled=False),
        AssignmentModel(
            course_id=course.id,
            title="Mid-Sem Exam",
            kind="exam",
            due_at=datetime(2026, 12, 8, 10, 0, tzinfo=timezone.utc),
            is_published=True,
        ),
        AssignmentModel(
            course_id=course.id,
            title="DP Homework",
            kind="assignment",
            due_at=datetime(2026, 12, 9, 10, 0, tzinfo=timezone.utc),
            is_published=True,
        ),
    ])
    db_session.commit()

    res = compute_forecast(db_session, 1, 2026, 12)
    day_d = next(x for x in res["days"] if x["date"] == "2026-12-08")
    assert day_d["must_attend"] is True
    assert day_d["class_count"] == 2
    assert day_d["score"] == 6.0  # 4 (exam) + 0.5*2 (D+1 assignment) + 1 (must_attend)
    assert day_d["level"] == 3
    assert day_d["level_label"] == "high"


def test_2_single_assignment_due_gives_score_2_level_1(db_session: Session):
    course = _seed_course_with_buffer(
        db_session, student_id=1, course_code="CS502_T2", total_classes=40, held=10, attended=10
    )
    db_session.add(
        AssignmentModel(
            course_id=course.id,
            title="ER Diagram",
            kind="assignment",
            due_at=datetime(2026, 12, 14, 12, 0, tzinfo=timezone.utc),
            is_published=True,
        )
    )
    db_session.commit()

    res = compute_forecast(db_session, 1, 2026, 12)
    day_d = next(x for x in res["days"] if x["date"] == "2026-12-14")
    assert day_d["score"] == 2.0
    assert day_d["level"] == 1
    assert day_d["level_label"] == "low"


def test_3_buffer_1_two_classes_is_must_attend_buffer_11_one_class_is_optional(db_session: Session):
    # Buffer = 1: total=40 (req=30), held=20, attended=11 => rem=20, still=19 => buf=1
    c_low = _seed_course_with_buffer(
        db_session, student_id=1, course_code="CS503_BUF1", total_classes=40, held=20, attended=11
    )
    # Friday 2026-12-11 with 2 classes => 1 - 2 = -1 < 0 => Must attend
    fri = date(2026, 12, 11)
    db_session.add_all([
        ClassSessionModel(course_id=c_low.id, held_on=fri, lecture_no=1, is_cancelled=False),
        ClassSessionModel(course_id=c_low.id, held_on=fri, lecture_no=2, is_cancelled=False),
    ])
    db_session.commit()

    res1 = compute_forecast(db_session, 1, 2026, 12)
    fri_day = next(x for x in res1["days"] if x["date"] == "2026-12-11")
    assert fri_day["must_attend"] is True

    # Student 2 (already seeded by conftest) with buffer 11:
    # total=44 (req=33), held=10, attended=10 => still=23, rem=34 => buf=11
    c_high = _seed_course_with_buffer(
        db_session, student_id=2, course_code="CS503_BUF11", total_classes=44, held=10, attended=10
    )
    db_session.add(ClassSessionModel(course_id=c_high.id, held_on=fri, lecture_no=1, is_cancelled=False))
    db_session.commit()

    res2 = compute_forecast(db_session, 2, 2026, 12)
    fri_day2 = next(x for x in res2["days"] if x["date"] == "2026-12-11")
    assert fri_day2["must_attend"] is False


def test_4_exam_due_is_must_attend_whatever_the_buffer(db_session: Session):
    # High buffer (buffer=11)
    course = _seed_course_with_buffer(
        db_session, student_id=1, course_code="CS504_EX", total_classes=44, held=10, attended=10
    )
    db_session.add(
        AssignmentModel(
            course_id=course.id,
            title="Final Exam",
            kind="exam",
            due_at=datetime(2026, 12, 15, 9, 0, tzinfo=timezone.utc),
            is_published=True,
        )
    )
    db_session.commit()

    res = compute_forecast(db_session, 1, 2026, 12)
    day_ex = next(x for x in res["days"] if x["date"] == "2026-12-15")
    assert day_ex["must_attend"] is True


def test_5_four_or_more_classes_adds_exactly_1(db_session: Session):
    course = _seed_course_with_buffer(
        db_session, student_id=1, course_code="CS505_4C", total_classes=44, held=10, attended=10
    )
    d = date(2026, 12, 16)
    for lec in range(1, 5):
        db_session.add(ClassSessionModel(course_id=course.id, held_on=d, lecture_no=lec, is_cancelled=False))
    db_session.commit()

    res = compute_forecast(db_session, 1, 2026, 12)
    day_4c = next(x for x in res["days"] if x["date"] == "2026-12-16")
    assert day_4c["class_count"] == 4
    assert day_4c["score"] == 1.0
    assert any(b["kind"] == "heavy_day" and b["points"] == 1.0 for b in day_4c["breakdown"])


def test_6_submitted_excused_and_done_notice_add_0(db_session: Session):
    course = _seed_course_with_buffer(
        db_session, student_id=1, course_code="CS501_SUB", total_classes=44, held=10, attended=10
    )
    a1 = AssignmentModel(
        course_id=course.id,
        title="Submitted Lab",
        kind="lab file",
        due_at=datetime(2026, 12, 17, 12, 0, tzinfo=timezone.utc),
        is_published=True,
    )
    a2 = AssignmentModel(
        course_id=course.id,
        title="Excused Review",
        kind="review",
        due_at=datetime(2026, 12, 17, 12, 0, tzinfo=timezone.utc),
        is_published=True,
    )
    db_session.add_all([a1, a2])
    db_session.flush()
    db_session.add_all([
        SubmissionModel(assignment_id=a1.id, student_id=1, status="on_time", dedupe_key="sub_t6_1"),
        SubmissionModel(assignment_id=a2.id, student_id=1, status="excused", dedupe_key="sub_t6_2"),
    ])

    notice = NoticeModel(sender_id=1, title="Done Notice", body="Body", status="sent")
    db_session.add(notice)
    db_session.flush()
    db_session.add(NoticeRecipientModel(notice_id=notice.id, user_id=1, done_at=datetime.now(timezone.utc)))
    db_session.add(NoticeDeadlineModel(notice_id=notice.id, kind="deadline", at="2026-12-17T10:00:00+00:00", label="Form Due"))
    db_session.commit()

    res = compute_forecast(db_session, 1, 2026, 12)
    day_17 = next(x for x in res["days"] if x["date"] == "2026-12-17")
    assert day_17["score"] == 0.0
    assert day_17["level"] == 0


def test_7_no_7_day_lookahead_spread(db_session: Session):
    course = _seed_course_with_buffer(
        db_session, student_id=1, course_code="CS502_WIN", total_classes=44, held=10, attended=10
    )
    # Due on Dec 24; Dec 18 is 6 days before (inside old 7-day window, outside 3-day window)
    db_session.add(
        AssignmentModel(
            course_id=course.id,
            title="Late Dec Assignment",
            kind="assignment",
            due_at=datetime(2026, 12, 24, 12, 0, tzinfo=timezone.utc),
            is_published=True,
        )
    )
    db_session.commit()

    res = compute_forecast(db_session, 1, 2026, 12)
    day_18 = next(x for x in res["days"] if x["date"] == "2026-12-18")
    assert day_18["score"] == 0.0
    assert day_18["level"] == 0


def test_8_breakdown_sums_to_score_every_day(db_session: Session):
    course = _seed_course_with_buffer(
        db_session, student_id=1, course_code="CS503_SUM", total_classes=40, held=20, attended=11
    )
    db_session.add_all([
        ClassSessionModel(course_id=course.id, held_on=date(2026, 12, 10), lecture_no=1, is_cancelled=False),
        ClassSessionModel(course_id=course.id, held_on=date(2026, 12, 10), lecture_no=2, is_cancelled=False),
        AssignmentModel(
            course_id=course.id,
            title="Exam A",
            kind="exam",
            due_at=datetime(2026, 12, 11, 10, 0, tzinfo=timezone.utc),
            is_published=True,
        ),
        AssignmentModel(
            course_id=course.id,
            title="Lab B",
            kind="lab file",
            due_at=datetime(2026, 12, 10, 10, 0, tzinfo=timezone.utc),
            is_published=True,
        ),
    ])
    db_session.commit()

    res = compute_forecast(db_session, 1, 2026, 12)
    for d in res["days"]:
        assert round(sum(b["points"] for b in d["breakdown"]), 2) == d["score"]


def test_9_forecast_never_writes_risk_snapshots_or_clears_dash_cache(db_session: Session):
    import inspect
    import app.services.pressure_forecast as pf_mod

    before_snaps = db_session.query(RiskSnapshotModel).count()
    res = compute_forecast(db_session, 1, 2026, 12)
    assert len(res["days"]) == 31
    after_snaps = db_session.query(RiskSnapshotModel).count()
    assert after_snaps == before_snaps

    src = inspect.getsource(pf_mod.compute_forecast)
    assert "RiskSnapshotModel" not in src
    assert "dash:" not in src


def test_10_notice_deadline_adds_1_to_forecast_and_zero_to_risk_score(db_session: Session):
    from app.services.risk import compute_deadline_score
    from app.services.risk_data import get_submission_inputs

    course = _seed_course_with_buffer(
        db_session, student_id=1, course_code="CS504_ND", total_classes=44, held=10, attended=10
    )
    notice = NoticeModel(sender_id=1, title="Scholarship Form", body="Submit form", status="sent")
    db_session.add(notice)
    db_session.flush()
    db_session.add(NoticeRecipientModel(notice_id=notice.id, user_id=1))
    db_session.add(
        NoticeDeadlineModel(
            notice_id=notice.id,
            kind="deadline",
            at="2026-12-22T17:00:00+00:00",
            label="Scholarship Deadline",
        )
    )
    db_session.commit()

    res = compute_forecast(db_session, 1, 2026, 12)
    day_22 = next(x for x in res["days"] if x["date"] == "2026-12-22")
    assert day_22["score"] == 1.0
    assert day_22["level"] == 1

    # Risk score deadline component only counts AssignmentModel, never NoticeDeadlineModel
    sub_inputs = get_submission_inputs(db_session, student_id=1, course_id=course.id)
    pts, _ = compute_deadline_score(sub_inputs["upcoming_deadline_count"])
    assert pts == 0.0


def test_11_another_student_id_returns_403_and_endpoint_returns_own_data(db_session: Session):
    import pytest
    from fastapi import HTTPException
    from app.api.v1.endpoints.me import get_monthly_forecast

    caller = {"sub": "1", "role": "student", "email": "student1@acadflow.edu"}

    # Passing someone else's student_id -> 403
    with pytest.raises(HTTPException) as exc_info:
        get_monthly_forecast(month="2026-12", student_id=999, current_user=caller, db=db_session)
    assert exc_info.value.status_code == 403

    # Normal call -> returns caller's own forecast
    body = get_monthly_forecast(month="2026-12", student_id=None, current_user=caller, db=db_session)
    assert body["month"] == "2026-12"
    assert len(body["days"]) == 31
