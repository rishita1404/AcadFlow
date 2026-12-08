"""Integration tests for /me/profile, /me/change-password, and /me/sign-out-all."""

from datetime import date
from sqlalchemy import select
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.security import get_password_hash, verify_password
from app.core.tokens import create_access_token
from app.models import (
    AuditLogModel,
    CourseModel,
    CourseStaffModel,
    DeanAssignmentModel,
    DepartmentModel,
    EnrolmentModel,
    LeaveRequestModel,
    MentorAssignmentModel,
    OrganizationModel,
    SemesterModel,
    StudentModel,
    UserModel,
)


def _auth_header(user: UserModel) -> dict:
    token, _ = create_access_token({
        "sub": str(user.id),
        "email": user.email,
        "role": user.role,
        "department_id": user.department_id,
        "tv": getattr(user, "token_version", 0) or 0,
    })
    return {"Authorization": f"Bearer {token}"}


def test_profile_overview_all_roles_and_no_secret_leak(
    client: TestClient, db_session: Session
):
    dept = db_session.scalar(select(DepartmentModel).limit(1))
    sem = db_session.scalar(select(SemesterModel).limit(1))
    student_user = db_session.scalar(
        select(UserModel).where(UserModel.email == "student1@acadflow.edu")
    )

    org = OrganizationModel(name="SkillForge Labs")
    db_session.add(org)
    db_session.flush()

    faculty = UserModel(
        name="Dr. Priya Nair",
        email="priya.nair@acadflow.edu",
        password_hash=get_password_hash("Pass@1234"),
        role="faculty",
        department_id=dept.id,
        organization_id=org.id,
    )
    dean = UserModel(
        name="Prof. Arvind Rao",
        email="dean.cse@acadflow.edu",
        password_hash=get_password_hash("Pass@1234"),
        role="coordinator",
        department_id=dept.id,
    )
    admin = UserModel(
        name="System Admin",
        email="admin.test@acadflow.edu",
        password_hash=get_password_hash("Pass@1234"),
        role="admin",
    )
    db_session.add_all([faculty, dean, admin])
    db_session.flush()

    db_session.add(DeanAssignmentModel(user_id=dean.id, department_id=dept.id))
    db_session.add(MentorAssignmentModel(mentor_id=faculty.id, student_id=student_user.id))

    course = CourseModel(
        code="CS301",
        name="Operating Systems",
        short_name="OS",
        semester_id=sem.id,
        department_id=dept.id,
        total_classes=40,
    )
    db_session.add(course)
    db_session.flush()
    db_session.add(CourseStaffModel(course_id=course.id, user_id=faculty.id, role="instructor"))
    db_session.add(EnrolmentModel(student_id=student_user.id, course_id=course.id, enrolled_on=date(2026, 7, 15)))
    db_session.add(
        LeaveRequestModel(
            student_id=student_user.id,
            type="medical",
            mode="full_day",
            date_from=date(2026, 8, 10),
            date_to=date(2026, 8, 11),
            reason="Fever",
            status="pending",
        )
    )
    db_session.add(
        AuditLogModel(
            entity="user",
            entity_id=student_user.id,
            action="login_success",
            actor_id=student_user.id,
            reason="Test entry",
        )
    )
    db_session.commit()

    # 1. Student profile
    res_s = client.get("/api/v1/me/profile", headers=_auth_header(student_user))
    assert res_s.status_code == 200
    s_data = res_s.json()
    for secret_key in ("password_hash", "token_version", "failed_logins", "locked_until"):
        assert secret_key not in s_data
    assert s_data["student_profile"]["roll_no"] == "24CAI001"
    assert s_data["student_profile"]["mentor"]["name"] == "Dr. Priya Nair"
    assert len(s_data["student_profile"]["courses"]) == 1
    assert s_data["student_profile"]["leave_summary"]["pending"] == 1
    assert len(s_data["summary"]) <= 4
    assert len(s_data["recent_activity"]) == 1

    # 2. Faculty profile
    res_f = client.get("/api/v1/me/profile", headers=_auth_header(faculty))
    assert res_f.status_code == 200
    f_data = res_f.json()
    assert f_data["faculty_profile"]["mentee_count"] == 1
    assert f_data["faculty_profile"]["organization_name"] == "SkillForge Labs"
    assert len(f_data["faculty_profile"]["courses"]) == 1

    # 3. Dean/Coordinator profile
    res_d = client.get("/api/v1/me/profile", headers=_auth_header(dean))
    assert res_d.status_code == 200
    d_data = res_d.json()
    assert d_data["dean_profile"]["department_name"] == "Computer Science & Engineering"
    assert d_data["dean_profile"]["student_count"] >= 2
    assert d_data["dean_profile"]["pending_approvals"] >= 1

    # 4. Admin profile
    res_a = client.get("/api/v1/me/profile", headers=_auth_header(admin))
    assert res_a.status_code == 200
    a_data = res_a.json()
    assert a_data["admin_profile"]["admin_console_path"] == "/admin"


def test_profile_403_other_user_and_readonly_fields(
    client: TestClient, db_session: Session
):
    s1 = db_session.scalar(select(UserModel).where(UserModel.email == "student1@acadflow.edu"))
    s2 = db_session.scalar(select(UserModel).where(UserModel.email == "student2@acadflow.edu"))

    # Accessing another user's profile -> 403 PERM_403
    res_get = client.get(f"/api/v1/me/profile?user_id={s2.id}", headers=_auth_header(s1))
    assert res_get.status_code == 403
    assert "PERM_403" in str(res_get.json())

    # Modifying another user's profile -> 403 PERM_403
    res_patch = client.patch(
        f"/api/v1/me/profile?user_id={s2.id}",
        json={"phone": "+91 9876543210"},
        headers=_auth_header(s1),
    )
    assert res_patch.status_code == 403
    assert "PERM_403" in str(res_patch.json())

    # Read-only fields rejected (422)
    res_ro = client.patch(
        "/api/v1/me/profile",
        json={"phone": "+91 9876543210", "role": "admin"},
        headers=_auth_header(s1),
    )
    assert res_ro.status_code == 422

    # Invalid phone rejected (422)
    res_bad_phone = client.patch(
        "/api/v1/me/profile",
        json={"phone": "abc"},
        headers=_auth_header(s1),
    )
    assert res_bad_phone.status_code == 422

    # Valid phone update + audit log
    res_ok = client.patch(
        "/api/v1/me/profile",
        json={"phone": "+91 98765 43210"},
        headers=_auth_header(s1),
    )
    assert res_ok.status_code == 200
    assert res_ok.json()["phone"] == "+91 98765 43210"

    audit = db_session.scalar(
        select(AuditLogModel)
        .where(
            AuditLogModel.actor_id == s1.id,
            AuditLogModel.action == "profile_phone_updated",
        )
        .order_by(AuditLogModel.id.desc())
    )
    assert audit is not None
    assert '"phone": "+91 98765 43210"' in str(audit.new_value)


def test_change_password_and_sign_out_all(client: TestClient, db_session: Session):
    dept = db_session.scalar(select(DepartmentModel).limit(1))
    user = UserModel(
        name="Pw Test User",
        email="pwtest@acadflow.edu",
        password_hash=get_password_hash("OldPass123"),
        role="student",
        department_id=dept.id,
    )
    db_session.add(user)
    db_session.commit()

    old_headers = _auth_header(user)

    # Wrong current password -> 400
    res_wrong = client.post(
        "/api/v1/me/change-password",
        json={
            "current_password": "WrongPass123",
            "new_password": "NewPass1234",
            "confirm_password": "NewPass1234",
        },
        headers=old_headers,
    )
    assert res_wrong.status_code == 400

    # Weak password -> 422
    res_weak = client.post(
        "/api/v1/me/change-password",
        json={
            "current_password": "OldPass123",
            "new_password": "alllowercase",
            "confirm_password": "alllowercase",
        },
        headers=old_headers,
    )
    assert res_weak.status_code == 422

    # Successful password change -> revokes old token, returns new working token
    res_ok = client.post(
        "/api/v1/me/change-password",
        json={
            "current_password": "OldPass123",
            "new_password": "NewPass1234",
            "confirm_password": "NewPass1234",
        },
        headers=old_headers,
    )
    assert res_ok.status_code == 200
    new_token = res_ok.json()["access_token"]
    db_session.refresh(user)
    assert verify_password("NewPass1234", user.password_hash)
    assert user.token_version == 1

    # Old token is now rejected with 401
    res_old_tok = client.get("/api/v1/me/profile", headers=old_headers)
    assert res_old_tok.status_code == 401

    # New token works
    new_headers = {"Authorization": f"Bearer {new_token}"}
    res_new_tok = client.get("/api/v1/me/profile", headers=new_headers)
    assert res_new_tok.status_code == 200

    # Sign out of all devices revokes even the new token
    res_signout = client.post("/api/v1/me/sign-out-all", headers=new_headers)
    assert res_signout.status_code == 200
    res_after_signout = client.get("/api/v1/me/profile", headers=new_headers)
    assert res_after_signout.status_code == 401

    # Rate limit check on change-password (429 after 5 attempts)
    fresh_headers = _auth_header(user)
    statuses = []
    for _ in range(4):
        r = client.post(
            "/api/v1/me/change-password",
            json={
                "current_password": "Wrong",
                "new_password": "NewPass12345",
                "confirm_password": "NewPass12345",
            },
            headers=fresh_headers,
        )
        statuses.append(r.status_code)
    assert 429 in statuses
