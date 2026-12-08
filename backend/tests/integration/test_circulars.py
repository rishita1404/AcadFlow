"""Integration tests for department-wise Official Circulars (/circulars)."""

from datetime import date
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import get_password_hash
from app.core.tokens import create_access_token
from app.models import (
    AuditLogModel,
    DepartmentModel,
    NotificationModel,
    StudentModel,
    UserModel,
)


def _auth(user: UserModel) -> dict:
    tok, _ = create_access_token({
        "sub": str(user.id),
        "email": user.email,
        "role": user.role,
        "department_id": user.department_id,
        "tv": getattr(user, "token_version", 0) or 0,
    })
    return {"Authorization": f"Bearer {tok}"}


def _seed_circular_actors(db: Session):
    cse = db.scalar(select(DepartmentModel).where(DepartmentModel.code == "CSE"))
    ece = DepartmentModel(name="Electronics & Communication Engineering", code="ECE")
    me = DepartmentModel(name="Mechanical Engineering", code="ME")
    db.add_all([ece, me])
    db.flush()

    pw = get_password_hash("Pass@1234")
    cse_dean = UserModel(name="CSE Dean", email="dean.cse.c@acadflow.edu", password_hash=pw, role="coordinator", department_id=cse.id)
    ece_dean = UserModel(name="ECE Dean", email="dean.ece.c@acadflow.edu", password_hash=pw, role="coordinator", department_id=ece.id)
    cse_fac = UserModel(name="CSE Fac", email="fac.cse.c@acadflow.edu", password_hash=pw, role="faculty", department_id=cse.id)
    ece_stu_u = UserModel(name="ECE Stu", email="stu.ece.c@acadflow.edu", password_hash=pw, role="student", department_id=ece.id)
    admin = UserModel(name="Admin", email="adm.c@acadflow.edu", password_hash=pw, role="admin")
    db.add_all([cse_dean, ece_dean, cse_fac, ece_stu_u, admin])
    db.flush()
    db.add(StudentModel(user_id=ece_stu_u.id, roll_no="24ECE901", batch="2026", section="A"))
    db.commit()

    cse_stu = db.scalar(select(UserModel).where(UserModel.email == "student1@acadflow.edu"))
    return {
        "cse": cse,
        "ece": ece,
        "me": me,
        "cse_dean": cse_dean,
        "ece_dean": ece_dean,
        "cse_fac": cse_fac,
        "cse_stu": cse_stu,
        "ece_stu": ece_stu_u,
        "admin": admin,
    }


def test_circular_permissions_and_cross_dept_403(client: TestClient, db_session: Session):
    actors = _seed_circular_actors(db_session)

    payload = {
        "title": "Midterm Exam Schedule",
        "body": "Line 1\nLine 2",
        "category": "examination",
        "priority": "important",
        "recipient_type": "students",
        "department_ids": [actors["ece"].id],
        "effective_date": "2026-10-01",
    }

    # CSE dean posting to ECE -> 403
    r_cross = client.post("/api/v1/circulars", json=payload, headers=_auth(actors["cse_dean"]))
    assert r_cross.status_code == 403

    # Faculty & student posting -> 403
    payload["department_ids"] = [actors["cse"].id]
    assert client.post("/api/v1/circulars", json=payload, headers=_auth(actors["cse_fac"])).status_code == 403
    assert client.post("/api/v1/circulars", json=payload, headers=_auth(actors["cse_stu"])).status_code == 403

    # Faculty & student viewing register -> 403
    assert client.get("/api/v1/circulars/register", headers=_auth(actors["cse_fac"])).status_code == 403
    assert client.get("/api/v1/circulars/register", headers=_auth(actors["cse_stu"])).status_code == 403


def test_circular_numbering_scoping_edit_withdraw_and_notifications(
    client: TestClient, db_session: Session
):
    actors = _seed_circular_actors(db_session)

    # Preview CSE students
    prev = client.post(
        "/api/v1/circulars/preview",
        json={"department_ids": [actors["cse"].id], "recipient_type": "students"},
        headers=_auth(actors["cse_dean"]),
    )
    assert prev.status_code == 200
    assert prev.json()["recipient_count"] == 2  # student1 & student2

    # 1st CSE circular -> CSE/2026/001
    r1 = client.post(
        "/api/v1/circulars",
        json={
            "title": "Lab Guidelines <b>IgnoredHTML</b>",
            "body": "Follow safety rules.\nBring lab manual.",
            "category": "academic",
            "priority": "normal",
            "recipient_type": "students",
            "department_ids": [actors["cse"].id],
            "effective_date": "2026-09-01",
        },
        headers=_auth(actors["cse_dean"]),
    )
    assert r1.status_code == 201
    c1 = r1.json()
    assert c1["circular_number"] == "CSE/2026/001"
    assert "<b>" not in c1["title"]
    assert c1["recipient_count"] == 2

    # 2nd CSE circular -> CSE/2026/002
    r2 = client.post(
        "/api/v1/circulars",
        json={
            "title": "Holiday Notice",
            "body": "Institute closed.",
            "category": "holiday",
            "priority": "normal",
            "recipient_type": "students",
            "department_ids": [actors["cse"].id],
            "effective_date": "2026-09-02",
        },
        headers=_auth(actors["cse_dean"]),
    )
    assert r2.status_code == 201
    assert r2.json()["circular_number"] == "CSE/2026/002"

    # 1st ECE circular -> ECE/2026/001
    r_ece = client.post(
        "/api/v1/circulars",
        json={
            "title": "ECE Seminar",
            "body": "Room 301 at 10am.",
            "category": "event",
            "priority": "normal",
            "recipient_type": "students",
            "department_ids": [actors["ece"].id],
            "effective_date": "2026-09-03",
        },
        headers=_auth(actors["ece_dean"]),
    )
    assert r_ece.status_code == 201
    assert r_ece.json()["circular_number"] == "ECE/2026/001"

    # Scoping: ECE student never sees CSE circular in feed and gets 403 on detail
    ece_feed = client.get("/api/v1/circulars/feed", headers=_auth(actors["ece_stu"])).json()
    assert all(item["id"] != c1["id"] for item in ece_feed)
    assert client.get(f"/api/v1/circulars/{c1['id']}", headers=_auth(actors["ece_stu"])).status_code == 403

    # CSE student sees it and reading increments read_count
    cse_feed = client.get("/api/v1/circulars/feed", headers=_auth(actors["cse_stu"])).json()
    assert any(item["id"] == c1["id"] for item in cse_feed)
    detail = client.get(f"/api/v1/circulars/{c1['id']}", headers=_auth(actors["cse_stu"]))
    assert detail.status_code == 200
    assert detail.json()["read_count"] == 1

    # Edit published circular -> creates revision, marks Updated, re-notifies once per recipient
    r_edit = client.patch(
        f"/api/v1/circulars/{c1['id']}",
        json={"body": "Updated rules.\nWear lab coat.", "edit_note": "Added lab coat rule"},
        headers=_auth(actors["cse_dean"]),
    )
    assert r_edit.status_code == 200
    edited = r_edit.json()
    assert edited["revision_count"] == 2
    assert edited["is_updated"] is True
    assert len(edited["revisions"]) == 2

    notifs_for_stu = db_session.scalars(
        select(NotificationModel).where(
            NotificationModel.recipient_id == actors["cse_stu"].id,
            NotificationModel.dedup_key.like(f"circular:{c1['id']}:%"),
        )
    ).all()
    assert len(notifs_for_stu) == 2  # 1 for initial publish + 1 for edit

    # Withdraw hides from feed, keeps in register
    r_wd = client.post(f"/api/v1/circulars/{c1['id']}/withdraw", headers=_auth(actors["cse_dean"]))
    assert r_wd.status_code == 200
    assert r_wd.json()["status"] == "withdrawn"

    cse_feed_after = client.get("/api/v1/circulars/feed", headers=_auth(actors["cse_stu"])).json()
    assert all(item["id"] != c1["id"] for item in cse_feed_after)

    reg = client.get("/api/v1/circulars/register", headers=_auth(actors["cse_dean"])).json()
    assert any(item["id"] == c1["id"] and item["status"] == "withdrawn" for item in reg)

    # Audit entries recorded for publish, edit, withdraw
    actions = set(
        db_session.scalars(
            select(AuditLogModel.action).where(
                AuditLogModel.entity == "circular",
                AuditLogModel.entity_id == c1["id"],
            )
        ).all()
    )
    assert {"circular_published", "circular_edited", "circular_withdrawn"}.issubset(actions)


def test_admin_multi_department_and_confirm_all(client: TestClient, db_session: Session):
    actors = _seed_circular_actors(db_session)

    # Without confirm_all -> 422 CONFIRM_ALL_REQUIRED
    r_unconfirmed = client.post(
        "/api/v1/circulars",
        json={
            "title": "Annual Convocation",
            "body": "All departments invited.",
            "category": "event",
            "priority": "important",
            "recipient_type": "both",
            "is_all_departments": True,
            "effective_date": "2026-11-01",
            "confirm_all": False,
        },
        headers=_auth(actors["admin"]),
    )
    assert r_unconfirmed.status_code == 422

    # Confirmed all-department post -> succeeds and reaches CSE + ECE
    r_all = client.post(
        "/api/v1/circulars",
        json={
            "title": "Annual Convocation",
            "body": "All departments invited.",
            "category": "event",
            "priority": "important",
            "recipient_type": "both",
            "is_all_departments": True,
            "effective_date": "2026-11-01",
            "confirm_all": True,
        },
        headers=_auth(actors["admin"]),
    )
    assert r_all.status_code == 201
    data = r_all.json()
    assert data["circular_number"] == "INST/2026/001"
    assert len(data["departments"]) == 3

    ece_feed = client.get("/api/v1/circulars/feed", headers=_auth(actors["ece_stu"])).json()
    assert any(item["id"] == data["id"] for item in ece_feed)
