"""Integration tests for the Production Admin Console endpoints."""

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import get_password_hash
from app.core.tokens import create_access_token
from app.models import (
    AuditLogModel,
    CourseModel,
    DepartmentModel,
    RiskConfigModel,
    SemesterModel,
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


def _seed_actors(db: Session):
    dept = db.scalar(select(DepartmentModel).limit(1))
    pw = get_password_hash("Pass@1234")
    admin = UserModel(name="Admin One", email="adm1@acadflow.edu", password_hash=pw, role="admin", department_id=dept.id)
    fac = UserModel(name="Fac One", email="fac1@acadflow.edu", password_hash=pw, role="faculty", department_id=dept.id)
    dean = UserModel(name="Dean One", email="dean1@acadflow.edu", password_hash=pw, role="coordinator", department_id=dept.id)
    stu = db.scalar(select(UserModel).where(UserModel.email == "student1@acadflow.edu"))
    db.add_all([admin, fac, dean])
    db.commit()
    return {"dept": dept, "admin": admin, "fac": fac, "dean": dean, "stu": stu}


def test_admin_endpoints_403_for_non_admins(client: TestClient, db_session: Session):
    actors = _seed_actors(db_session)
    endpoints = [
        ("GET", "/api/v1/admin/overview"),
        ("GET", "/api/v1/admin/system-health"),
        ("GET", "/api/v1/admin/users/paged"),
        ("POST", "/api/v1/admin/users/create"),
        ("POST", "/api/v1/admin/users/bulk"),
        ("POST", "/api/v1/admin/users/import/preview"),
        ("GET", "/api/v1/admin/users/export"),
        ("GET", "/api/v1/admin/departments"),
        ("GET", "/api/v1/admin/courses/paged"),
        ("GET", "/api/v1/admin/assignments-hub"),
        ("GET", "/api/v1/admin/rooms"),
        ("GET", "/api/v1/admin/policies"),
        ("GET", "/api/v1/admin/circulars"),
        ("GET", "/api/v1/admin/audit-logs/paged"),
    ]
    for role_user in (actors["stu"], actors["fac"], actors["dean"]):
        hdrs = _auth(role_user)
        for method, path in endpoints:
            r = client.request(method, path, headers=hdrs, json={})
            assert r.status_code == 403, f"Expected 403 for {role_user.role} on {method} {path}, got {r.status_code}"


def test_user_create_temp_pw_guardrails_and_csv(client: TestClient, db_session: Session):
    actors = _seed_actors(db_session)
    hdrs = _auth(actors["admin"])

    # Create user -> gets temp_password once & must_change_password=True
    r_create = client.post(
        "/api/v1/admin/users/create",
        json={
            "name": "Temp Student",
            "email": "tempstu@acadflow.edu",
            "role": "student",
            "department_id": actors["dept"].id,
            "roll_no": "26CSE999",
        },
        headers=hdrs,
    )
    assert r_create.status_code == 201
    created = r_create.json()
    assert created["temp_password"]
    assert created["must_change_password"] is True

    # Self-deactivation & self-demotion blocked (400)
    assert client.patch(f"/api/v1/admin/users/{actors['admin'].id}", json={"is_active": False}, headers=hdrs).status_code == 400
    assert client.patch(f"/api/v1/admin/users/{actors['admin'].id}", json={"role": "faculty"}, headers=hdrs).status_code == 400

    # Deactivate temp user -> login blocked (403)
    assert client.patch(f"/api/v1/admin/users/{created['id']}", json={"is_active": False}, headers=hdrs).status_code == 200
    r_login = client.post("/api/v1/auth/login", json={"email": "tempstu@acadflow.edu", "password": created["temp_password"]})
    assert r_login.status_code == 403

    # CSV import preview & commit with quarantined row
    csv_text = (
        "name,email,role,department_code,roll_no,batch,section\n"
        "Valid Stu,validcsv@acadflow.edu,student,CSE,26CSE888,2026,A\n"
        "Bad Role,badcsv@acadflow.edu,superuser,CSE,26CSE889,2026,A\n"
    )
    r_prev = client.post("/api/v1/admin/users/import/preview", json={"csv_text": csv_text}, headers=hdrs)
    assert r_prev.status_code == 200
    assert len(r_prev.json()["valid_rows"]) == 1
    assert len(r_prev.json()["quarantined_rows"]) == 1

    r_comm = client.post("/api/v1/admin/users/import/commit", json={"csv_text": csv_text}, headers=hdrs)
    assert r_comm.status_code == 200
    assert len(r_comm.json()["created"]) == 1
    assert len(r_comm.json()["quarantined_rows"]) == 1


def test_departments_rooms_policies_and_audit(client: TestClient, db_session: Session):
    actors = _seed_actors(db_session)
    hdrs = _auth(actors["admin"])

    # Department CRUD
    r_dept = client.post("/api/v1/admin/departments", json={"name": "Civil Engineering", "code": "CE"}, headers=hdrs)
    assert r_dept.status_code == 201
    ce_id = r_dept.json()["id"]
    assert client.delete(f"/api/v1/admin/departments/{ce_id}", headers=hdrs).status_code == 200

    # Room CRUD
    r_room = client.post("/api/v1/admin/rooms", json={"name": "Admin Hall 901", "capacity": 80, "room_type": "classroom"}, headers=hdrs)
    assert r_room.status_code == 201
    room_id = r_room.json()["id"]
    assert client.delete(f"/api/v1/admin/rooms/{room_id}", headers=hdrs).status_code == 200

    # Policy dry-run, update, history, restore
    policy_payload = {
        "w_margin": 50,
        "w_trend": 20,
        "w_deadline": 20,
        "w_missed": 10,
        "t_watch": 35,
        "t_risk": 60,
        "t_critical": 85,
        "min_classes": 8,
        "condonation_floor_pct": 65,
        "require_recommendation": True,
        "collision_warning_threshold": 3,
        "notice_reach_threshold": 100,
        "notice_daily_rate_limit": 25,
        "leave_dl_counts_as_present": True,
        "leave_ml_counts_as_present": False,
        "timetable_default_periods": 8,
        "timetable_default_duration_min": 60,
        "change_reason": "Tighten watch threshold",
    }
    r_imp = client.post("/api/v1/admin/policies/preview-impact", json=policy_payload, headers=hdrs)
    assert r_imp.status_code == 200

    r_pol = client.put("/api/v1/admin/policies", json=policy_payload, headers=hdrs)
    assert r_pol.status_code == 200
    v_id = r_pol.json()["id"]

    r_hist = client.get("/api/v1/admin/policies", headers=hdrs)
    assert r_hist.status_code == 200
    assert len(r_hist.json()["history"]) >= 1

    r_rest = client.post(f"/api/v1/admin/policies/restore/{v_id}", headers=hdrs)
    assert r_rest.status_code == 200

    # Overview & System Health
    assert client.get("/api/v1/admin/overview", headers=hdrs).status_code == 200
    assert client.get("/api/v1/admin/system-health", headers=hdrs).status_code == 200
    assert client.get("/api/v1/admin/audit-logs/paged", headers=hdrs).status_code == 200
