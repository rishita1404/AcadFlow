"""
Integration tests for submission timestamps, server-side time enforcement,
race-safe versioning, duplicate submit guard, and history ordering.
"""
from __future__ import annotations

import time
import uuid
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

BASE = "/api/v1"


def _setup_student_and_assignment(
    client: TestClient,
    db: Session,
    *,
    due_delta: timedelta = timedelta(days=2),
    grace_hours: int = 48,
):
    from app.core.security import get_password_hash
    from app.models import (
        AssignmentModel,
        CourseModel,
        DepartmentModel,
        EnrolmentModel,
        SemesterModel,
        StudentModel,
        UserModel,
    )

    dept = db.scalar(select(DepartmentModel))
    if not dept:
        dept = DepartmentModel(code="CSE_SUB", name="Computer Science")
        db.add(dept)
        db.flush()

    sem = db.scalar(select(SemesterModel))
    if not sem:
        sem = SemesterModel(
            name="Sem 5",
            start_date=datetime(2026, 7, 1, tzinfo=timezone.utc).date(),
            end_date=datetime(2026, 12, 31, tzinfo=timezone.utc).date(),
            is_active=True,
        )
        db.add(sem)
        db.flush()

    suffix = uuid.uuid4().hex[:6]
    stu_email = f"sub_stu_{suffix}@acadflow.edu"
    user = UserModel(
        name="Sub Student",
        email=stu_email,
        password_hash=get_password_hash("AcadFlow@123"),
        role="student",
        department_id=dept.id,
        failed_logins=0,
    )
    db.add(user)
    db.flush()

    student = StudentModel(
        user_id=user.id,
        roll_no=f"ROLL-{suffix}",
        batch="2026",
    )
    db.add(student)
    db.flush()

    course = CourseModel(
        code=f"CS{suffix[:3]}",
        name="Algorithms",
        department_id=dept.id,
        semester_id=sem.id,
        total_classes=30,
    )
    db.add(course)
    db.flush()

    db.add(EnrolmentModel(student_id=user.id, course_id=course.id, enrolled_on=datetime.now(timezone.utc).date()))

    asgn = AssignmentModel(
        course_id=course.id,
        title="Lab 1",
        kind="assignment",
        due_at=datetime.now(timezone.utc) + due_delta,
        grace_hours=grace_hours,
        is_published=True,
    )
    db.add(asgn)
    db.commit()

    login_res = client.post(f"{BASE}/auth/login", data={"username": stu_email, "password": "AcadFlow@123"})
    assert login_res.status_code == 200, login_res.text
    headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}
    return user.id, asgn.id, headers


def test_two_submissions_get_distinct_increasing_utc_timestamps(client: TestClient, db_session: Session):
    student_id, asgn_id, headers = _setup_student_and_assignment(client, db_session)

    r1 = client.post(
        f"{BASE}/submissions",
        json={"assignment_id": asgn_id, "file_content": "attempt 1"},
        headers=headers,
    )
    assert r1.status_code == 201, r1.text
    d1 = r1.json()
    assert d1["version"] == 1
    assert d1["submitted_at"].endswith("Z")

    time.sleep(0.02)

    r2 = client.post(
        f"{BASE}/submissions",
        json={"assignment_id": asgn_id, "file_content": "attempt 2"},
        headers=headers,
    )
    assert r2.status_code == 201, r2.text
    d2 = r2.json()
    assert d2["version"] == 2
    assert d2["submitted_at"].endswith("Z")

    t1 = datetime.fromisoformat(d1["submitted_at"].replace("Z", "+00:00"))
    t2 = datetime.fromisoformat(d2["submitted_at"].replace("Z", "+00:00"))
    assert t2 > t1


def test_client_cannot_override_submitted_at(client: TestClient, db_session: Session):
    _, asgn_id, headers = _setup_student_and_assignment(client, db_session)
    fake_past = "2020-01-01T00:00:00Z"

    before = datetime.now(timezone.utc) - timedelta(seconds=2)
    r = client.post(
        f"{BASE}/submissions",
        json={
            "assignment_id": asgn_id,
            "file_content": "attempt with forged time",
            "submitted_at": fake_past,
        },
        headers=headers,
    )
    assert r.status_code == 201, r.text
    sub_ts = datetime.fromisoformat(r.json()["submitted_at"].replace("Z", "+00:00"))
    assert sub_ts > before
    assert not r.json()["submitted_at"].startswith("2020-01-01")


def test_rapid_identical_double_submit_is_rejected(client: TestClient, db_session: Session):
    _, asgn_id, headers = _setup_student_and_assignment(client, db_session)
    payload = {"assignment_id": asgn_id, "file_key": "sol.pdf", "file_content": "same bytes"}

    r1 = client.post(f"{BASE}/submissions", json=payload, headers=headers)
    assert r1.status_code == 201, r1.text

    r2 = client.post(f"{BASE}/submissions", json=payload, headers=headers)
    assert r2.status_code == 409, r2.text


def test_on_time_vs_late_uses_server_timestamp(client: TestClient, db_session: Session):
    _, ontime_id, headers = _setup_student_and_assignment(client, db_session, due_delta=timedelta(hours=4))
    r_on = client.post(
        f"{BASE}/submissions",
        json={"assignment_id": ontime_id, "file_content": "on time"},
        headers=headers,
    )
    assert r_on.status_code == 201, r_on.text
    assert r_on.json()["status"] == "on_time"

    _, late_id, _ = _setup_student_and_assignment(
        client, db_session, due_delta=timedelta(hours=-2), grace_hours=24
    )
    # Create a fresh submission on the late assignment as the same user?
    # _setup_student_and_assignment creates a new student, so fetch its token via a quick helper:
    from app.models import AssignmentModel, EnrolmentModel
    asgn_late = db_session.get(AssignmentModel, late_id)
    enrol = db_session.scalar(select(EnrolmentModel).where(EnrolmentModel.course_id == asgn_late.course_id))
    from app.models import UserModel
    u = db_session.get(UserModel, enrol.student_id)
    tok = client.post(f"{BASE}/auth/login", data={"username": u.email, "password": "AcadFlow@123"}).json()["access_token"]
    r_late = client.post(
        f"{BASE}/submissions",
        json={"assignment_id": late_id, "file_content": "late"},
        headers={"Authorization": f"Bearer {tok}"},
    )
    assert r_late.status_code == 201, r_late.text
    assert r_late.json()["status"] == "late"


def test_history_endpoint_returns_newest_first_and_valid_utc_iso(client: TestClient, db_session: Session):
    _, asgn_id, headers = _setup_student_and_assignment(client, db_session)

    client.post(f"{BASE}/submissions", json={"assignment_id": asgn_id, "file_content": "v1"}, headers=headers)
    time.sleep(0.02)
    client.post(f"{BASE}/submissions", json={"assignment_id": asgn_id, "file_content": "v2"}, headers=headers)

    hist = client.get(f"{BASE}/submissions?assignment_id={asgn_id}", headers=headers)
    assert hist.status_code == 200, hist.text
    items = hist.json()
    assert len(items) == 2
    assert items[0]["version"] == 2
    assert items[1]["version"] == 1
    assert items[0]["submitted_at"].endswith("Z")
    assert items[1]["submitted_at"].endswith("Z")
    t0 = datetime.fromisoformat(items[0]["submitted_at"].replace("Z", "+00:00"))
    t1 = datetime.fromisoformat(items[1]["submitted_at"].replace("Z", "+00:00"))
    assert t0 > t1


def test_empty_submission_without_file_or_content_is_rejected(client: TestClient, db_session: Session):
    _, asgn_id, headers = _setup_student_and_assignment(client, db_session)
    res = client.post(
        f"{BASE}/submissions",
        json={"assignment_id": asgn_id},
        headers=headers,
    )
    assert res.status_code == 422, res.text
