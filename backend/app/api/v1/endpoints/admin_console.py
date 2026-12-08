"""Production Admin Console Endpoints — AcadFlow."""

from __future__ import annotations

import csv
import io
import json
import secrets
from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import asc, desc, func, or_, select, text
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.audit import redact_sensitive_data
from app.core.authorization import Action, verify_access
from app.core.deps import get_db
from app.core.errors import ConflictError, NotFoundError
from app.core.rate_limit import RateLimiter
from app.core.security import get_password_hash
from app.models import (
    AuditLogModel,
    CircularDepartmentModel,
    CircularModel,
    CourseModel,
    CourseStaffModel,
    DeanAssignmentModel,
    DepartmentModel,
    EnrolmentModel,
    MentorAssignmentModel,
    RiskConfigModel,
    RiskSnapshotModel,
    RoomModel,
    SemesterModel,
    StudentModel,
    UserModel,
)

console_router = APIRouter()

_BULK_LIMITER = RateLimiter(requests_per_minute=20, window_seconds=60, key_prefix="admin_bulk")
VALID_ROLES = {"student", "faculty", "trainer", "mentor", "coordinator", "admin"}


def _require_admin(current_user: dict = Depends(get_current_user)) -> dict:
    verify_access(current_user, Action.ADMIN_MANAGE)
    return current_user


def _audit(
    db: Session,
    actor_id: int,
    entity: str,
    entity_id: Any,
    action: str,
    old_val: Any = None,
    new_val: Any = None,
    reason: Optional[str] = None,
) -> None:
    old_str = json.dumps(redact_sensitive_data(old_val)) if isinstance(old_val, dict) else (str(old_val) if old_val is not None else None)
    new_str = json.dumps(redact_sensitive_data(new_val)) if isinstance(new_val, dict) else (str(new_val) if new_val is not None else None)
    db.add(
        AuditLogModel(
            entity=entity,
            entity_id=str(entity_id),
            action=action,
            old_value=old_str,
            new_value=new_str,
            actor_id=actor_id,
            reason=reason,
        )
    )


def _gen_temp_password() -> str:
    return f"Af@{secrets.token_hex(4)}9"


# ──────────────────────────────────────────────────────────────────────────────
# 1. Overview & System Health
# ──────────────────────────────────────────────────────────────────────────────


@console_router.get("/overview", summary="Admin console overview lists and recent actions")
async def get_admin_overview(
    current_user: dict = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    from app.api.v1.endpoints.health import get_readiness

    users_no_dept = db.scalars(
        select(UserModel)
        .where(
            UserModel.is_active.is_(True),
            UserModel.role != "admin",
            UserModel.department_id.is_(None),
        )
        .limit(10)
    ).all()

    assigned_stu_subq = select(MentorAssignmentModel.student_id)
    mentees_no_mentor = db.execute(
        select(UserModel.id, UserModel.name, UserModel.email, StudentModel.roll_no)
        .join(StudentModel, StudentModel.user_id == UserModel.id)
        .where(
            UserModel.is_active.is_(True),
            UserModel.id.notin_(assigned_stu_subq),
        )
        .limit(10)
    ).all()

    staffed_course_subq = select(CourseStaffModel.course_id)
    courses_no_inst = db.scalars(
        select(CourseModel).where(CourseModel.id.notin_(staffed_course_subq)).limit(10)
    ).all()

    readiness = await get_readiness()
    failed_checks = []
    if not readiness.get("database", {}).get("ok"):
        failed_checks.append({"service": "Database", "error": readiness.get("database", {}).get("error", "Unavailable")})
    if not readiness.get("mongodb", {}).get("ok"):
        failed_checks.append({"service": "MongoDB", "error": readiness.get("mongodb", {}).get("error", "Unavailable")})
    if not readiness.get("redis", {}).get("ok"):
        failed_checks.append({"service": "Redis", "error": readiness.get("redis", {}).get("error", "Unavailable")})

    recent_audits = db.execute(
        select(AuditLogModel, UserModel.name)
        .outerjoin(UserModel, UserModel.id == AuditLogModel.actor_id)
        .order_by(AuditLogModel.created_at.desc(), AuditLogModel.id.desc())
        .limit(10)
    ).all()

    return {
        "needs_attention": {
            "users_without_department": [
                {"id": u.id, "name": u.name, "email": u.email, "role": u.role} for u in users_no_dept
            ],
            "mentees_without_mentor": [
                {"id": r.id, "name": r.name, "email": r.email, "roll_no": r.roll_no} for r in mentees_no_mentor
            ],
            "courses_without_instructor": [
                {"id": c.id, "code": c.code, "name": c.name} for c in courses_no_inst
            ],
            "failed_health_checks": failed_checks,
        },
        "system_status": {
            "ok": bool(readiness.get("database", {}).get("ok")),
            "database_backend": readiness.get("database", {}).get("backend", "unknown"),
            "app_version": "1.0.0",
        },
        "recent_actions": [
            {
                "id": a.id,
                "entity": a.entity,
                "entity_id": a.entity_id,
                "action": a.action,
                "actor_name": actor_name or "System",
                "reason": a.reason,
                "created_at": a.created_at.isoformat() if a.created_at else None,
            }
            for a, actor_name in recent_audits
        ],
    }


@console_router.get("/system-health", summary="Detailed system health, migration revision, and worker status")
async def get_system_health(
    current_user: dict = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    from app.api.v1.endpoints.health import get_readiness

    readiness = await get_readiness()
    mig_rev = None
    try:
        mig_rev = db.execute(text("SELECT version_num FROM alembic_version LIMIT 1")).scalar()
    except Exception:
        mig_rev = "unknown"

    return {
        "status": readiness.get("status", "degraded"),
        "app_version": "1.0.0",
        "migration_revision": mig_rev,
        "database": readiness.get("database", {}),
        "mongodb": readiness.get("mongodb", {}),
        "redis": readiness.get("redis", {}),
        "workers": readiness.get("workers", {}),
    }


# ──────────────────────────────────────────────────────────────────────────────
# 2. Users (Paginated, CRUD, Guardrails, Bulk, CSV Import/Export)
# ──────────────────────────────────────────────────────────────────────────────


def _guard_admin_self_or_last(
    db: Session,
    caller_id: int,
    target_user: UserModel,
    next_role: Optional[str] = None,
    next_active: Optional[bool] = None,
) -> None:
    is_self = int(target_user.id) == int(caller_id)
    deactivating = next_active is False
    demoting = next_role is not None and next_role != "admin" and target_user.role == "admin"

    if is_self and (deactivating or demoting):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Administrators cannot deactivate or demote themselves.",
        )

    if target_user.role == "admin" and (deactivating or demoting):
        active_admins = db.scalar(
            select(func.count(UserModel.id)).where(
                UserModel.role == "admin",
                UserModel.is_active.is_(True),
            )
        ) or 0
        if active_admins <= 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot deactivate or demote the last active administrator.",
            )


@console_router.get("/users/paged", summary="Server-side paginated user directory")
def list_users_paged(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    q: Optional[str] = Query(default=None),
    role: Optional[str] = Query(default=None),
    department_id: Optional[int] = Query(default=None),
    status_filter: str = Query(default="all", alias="status"),
    sort_by: str = Query(default="id"),
    sort_dir: str = Query(default="asc"),
    current_user: dict = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    stmt = (
        select(UserModel, StudentModel, DepartmentModel.name, DepartmentModel.code)
        .outerjoin(StudentModel, StudentModel.user_id == UserModel.id)
        .outerjoin(DepartmentModel, DepartmentModel.id == UserModel.department_id)
    )
    if q and q.strip():
        term = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                UserModel.name.ilike(term),
                UserModel.email.ilike(term),
                StudentModel.roll_no.ilike(term),
            )
        )
    if role:
        stmt = stmt.where(UserModel.role == role)
    if department_id is not None:
        stmt = stmt.where(UserModel.department_id == department_id)
    if status_filter == "active":
        stmt = stmt.where(UserModel.is_active.is_(True))
    elif status_filter == "inactive":
        stmt = stmt.where(UserModel.is_active.is_(False))

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0

    sort_col = {
        "name": UserModel.name,
        "email": UserModel.email,
        "role": UserModel.role,
        "is_active": UserModel.is_active,
    }.get(sort_by, UserModel.id)
    order_fn = desc if sort_dir.lower() == "desc" else asc
    stmt = stmt.order_by(order_fn(sort_col)).offset((page - 1) * page_size).limit(page_size)

    rows = db.execute(stmt).all()
    items = [
        {
            "id": u.id,
            "name": u.name,
            "email": u.email,
            "role": u.role,
            "department_id": u.department_id,
            "department_name": dname,
            "department_code": dcode,
            "is_active": bool(getattr(u, "is_active", True)),
            "must_change_password": bool(getattr(u, "must_change_password", False)),
            "roll_no": st.roll_no if st else None,
            "batch": st.batch if st else None,
            "section": st.section if st else None,
            "phone": getattr(u, "phone", None),
        }
        for u, st, dname, dcode in rows
    ]
    return {"items": items, "total": total, "page": page, "page_size": page_size}


@console_router.get("/users/{user_id}/detail", summary="User detail drawer payload (Profile, Duties, Activity)")
def get_user_detail(
    user_id: int,
    current_user: dict = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    u = db.get(UserModel, user_id)
    if not u:
        raise NotFoundError("User not found.")
    st = db.get(StudentModel, u.id)
    dept = db.get(DepartmentModel, u.department_id) if u.department_id else None

    courses_staff = db.execute(
        select(CourseModel.code, CourseModel.name, CourseStaffModel.role)
        .join(CourseModel, CourseModel.id == CourseStaffModel.course_id)
        .where(CourseStaffModel.user_id == u.id)
    ).all()
    mentee_count = db.scalar(
        select(func.count()).select_from(MentorAssignmentModel).where(MentorAssignmentModel.mentor_id == u.id)
    ) or 0
    dean_depts = list(
        db.scalars(
            select(DepartmentModel.code)
            .join(DeanAssignmentModel, DeanAssignmentModel.department_id == DepartmentModel.id)
            .where(DeanAssignmentModel.user_id == u.id)
        ).all()
    )
    enrolments = list(
        db.scalars(
            select(CourseModel.code)
            .join(EnrolmentModel, EnrolmentModel.course_id == CourseModel.id)
            .where(EnrolmentModel.student_id == u.id)
        ).all()
    )
    audits = db.scalars(
        select(AuditLogModel)
        .where(or_(AuditLogModel.actor_id == u.id, AuditLogModel.entity_id == str(u.id)))
        .order_by(AuditLogModel.created_at.desc(), AuditLogModel.id.desc())
        .limit(15)
    ).all()

    return {
        "profile": {
            "id": u.id,
            "name": u.name,
            "email": u.email,
            "role": u.role,
            "department_id": u.department_id,
            "department_name": dept.name if dept else None,
            "is_active": bool(getattr(u, "is_active", True)),
            "must_change_password": bool(getattr(u, "must_change_password", False)),
            "phone": getattr(u, "phone", None),
            "roll_no": st.roll_no if st else None,
            "batch": st.batch if st else None,
            "section": st.section if st else None,
        },
        "duties_and_scopes": {
            "courses_staff": [{"code": c.code, "name": c.name, "role": c.role} for c in courses_staff],
            "mentee_count": mentee_count,
            "dean_departments": dean_depts,
            "enrolled_courses": enrolments,
        },
        "activity": [
            {
                "id": a.id,
                "action": a.action,
                "entity": a.entity,
                "reason": a.reason,
                "created_at": a.created_at.isoformat() if a.created_at else None,
            }
            for a in audits
        ],
    }


class ConsoleUserCreateIn(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=5, max_length=255)
    role: str
    department_id: Optional[int] = None
    roll_no: Optional[str] = None
    batch: Optional[str] = None
    section: Optional[str] = None


@console_router.post("/users/create", status_code=status.HTTP_201_CREATED, summary="Create user with one-time temporary password")
def create_console_user(
    payload: ConsoleUserCreateIn,
    current_user: dict = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    if payload.role not in VALID_ROLES:
        raise HTTPException(status_code=422, detail="Invalid role.")
    email = payload.email.strip().lower()
    if db.scalar(select(UserModel.id).where(func.lower(UserModel.email) == email)):
        raise ConflictError(f"User with email '{email}' already exists.")

    temp_pw = _gen_temp_password()
    u = UserModel(
        name=payload.name.strip(),
        email=email,
        password_hash=get_password_hash(temp_pw),
        role=payload.role,
        department_id=payload.department_id,
        is_active=True,
        must_change_password=True,
    )
    db.add(u)
    db.flush()

    if payload.role == "student":
        roll = (payload.roll_no or f"26TMP{u.id:03d}").strip()
        if db.scalar(select(StudentModel.user_id).where(StudentModel.roll_no == roll)):
            raise ConflictError(f"Roll number '{roll}' already exists.")
        db.add(
            StudentModel(
                user_id=u.id,
                roll_no=roll,
                batch=(payload.batch or "2026").strip(),
                section=(payload.section or "A").strip(),
            )
        )

    caller_id = int(current_user["sub"])
    _audit(db, caller_id, "user", u.id, "user_created", None, {"email": email, "role": payload.role, "department_id": payload.department_id}, "Admin created user")
    db.commit()
    return {
        "id": u.id,
        "name": u.name,
        "email": u.email,
        "role": u.role,
        "department_id": u.department_id,
        "is_active": True,
        "must_change_password": True,
        "temp_password": temp_pw,
    }


class ConsoleUserUpdateIn(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    role: Optional[str] = None
    department_id: Optional[int] = None
    is_active: Optional[bool] = None
    roll_no: Optional[str] = None
    batch: Optional[str] = None
    section: Optional[str] = None


@console_router.patch("/users/{user_id}", summary="Update user (role, department, status, student metadata)")
def update_console_user(
    user_id: int,
    payload: ConsoleUserUpdateIn,
    current_user: dict = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    u = db.get(UserModel, user_id)
    if not u:
        raise NotFoundError("User not found.")
    if payload.role is not None and payload.role not in VALID_ROLES:
        raise HTTPException(status_code=422, detail="Invalid role.")

    caller_id = int(current_user["sub"])
    _guard_admin_self_or_last(db, caller_id, u, payload.role, payload.is_active)

    old_val = {"name": u.name, "role": u.role, "department_id": u.department_id, "is_active": u.is_active}
    if payload.name is not None:
        u.name = payload.name.strip()
    if payload.role is not None:
        u.role = payload.role
    if payload.department_id is not None:
        u.department_id = payload.department_id
    if payload.is_active is not None:
        u.is_active = payload.is_active
        if not payload.is_active:
            u.token_version = int(getattr(u, "token_version", 0) or 0) + 1

    st = db.get(StudentModel, u.id)
    if st:
        if payload.roll_no is not None:
            st.roll_no = payload.roll_no.strip()
        if payload.batch is not None:
            st.batch = payload.batch.strip()
        if payload.section is not None:
            st.section = payload.section.strip()

    new_val = {"name": u.name, "role": u.role, "department_id": u.department_id, "is_active": u.is_active}
    _audit(db, caller_id, "user", u.id, "user_updated", old_val, new_val, "Admin updated user")
    db.commit()
    return new_val | {"id": u.id, "email": u.email}


class BulkUserActionIn(BaseModel):
    user_ids: List[int] = Field(..., min_length=1)
    action: str  # deactivate | reactivate | assign_department
    department_id: Optional[int] = None


@console_router.post("/users/bulk", summary="Bulk user action (deactivate, reactivate, assign_department)")
async def bulk_user_action(
    payload: BulkUserActionIn,
    current_user: dict = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    caller_id = int(current_user["sub"])
    allowed, retry = await _BULK_LIMITER.is_allowed(f"bulk:{caller_id}")
    if not allowed:
        raise HTTPException(status_code=429, detail=f"Rate limit exceeded. Retry in {retry}s.")

    if payload.action not in ("deactivate", "reactivate", "assign_department"):
        raise HTTPException(status_code=422, detail="Invalid bulk action.")
    if payload.action == "assign_department" and payload.department_id is None:
        raise HTTPException(status_code=422, detail="department_id is required for assign_department.")

    updated = 0
    for uid in payload.user_ids:
        u = db.get(UserModel, uid)
        if not u:
            continue
        if payload.action == "deactivate":
            _guard_admin_self_or_last(db, caller_id, u, next_active=False)
            u.is_active = False
            u.token_version = int(getattr(u, "token_version", 0) or 0) + 1
        elif payload.action == "reactivate":
            u.is_active = True
        elif payload.action == "assign_department":
            u.department_id = payload.department_id
        updated += 1

    _audit(
        db,
        caller_id,
        "user_bulk",
        ",".join(str(x) for x in payload.user_ids[:10]),
        f"bulk_{payload.action}",
        None,
        {"count": updated, "department_id": payload.department_id},
        f"Bulk {payload.action}",
    )
    db.commit()
    return {"updated": updated, "action": payload.action}


@console_router.get("/users/import/template", summary="Download CSV template for user import")
def download_users_csv_template(current_user: dict = Depends(_require_admin)):
    csv_text = "name,email,role,department_code,roll_no,batch,section\nAsha Rao,asha@acadflow.edu,student,CSE,26CSE101,2026,A\n"
    return Response(
        content=csv_text,
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=users_import_template.csv"},
    )


class CsvImportIn(BaseModel):
    csv_text: str = Field(..., min_length=1)


def _parse_user_csv(db: Session, csv_text: str):
    reader = csv.DictReader(io.StringIO(csv_text.strip()))
    dept_by_code = {d.code.upper(): d for d in db.scalars(select(DepartmentModel)).all()}
    existing_emails = {e.lower() for e in db.scalars(select(UserModel.email)).all()}
    existing_rolls = {r.upper() for r in db.scalars(select(StudentModel.roll_no)).all()}

    valid_rows = []
    quarantined_rows = []
    seen_emails = set()

    for idx, row in enumerate(reader, start=2):
        name = (row.get("name") or "").strip()
        email = (row.get("email") or "").strip().lower()
        role = (row.get("role") or "").strip().lower()
        dept_code = (row.get("department_code") or "").strip().upper()
        roll_no = (row.get("roll_no") or "").strip()
        batch = (row.get("batch") or "2026").strip()
        section = (row.get("section") or "A").strip()

        err = None
        if not name or not email or "@" not in email:
            err = "Missing or invalid name/email"
        elif role not in VALID_ROLES:
            err = f"Invalid role '{role}'"
        elif email in existing_emails or email in seen_emails:
            err = f"Duplicate email '{email}'"
        elif dept_code and dept_code not in dept_by_code:
            err = f"Unknown department_code '{dept_code}'"
        elif role == "student" and not roll_no:
            err = "roll_no required for student"
        elif role == "student" and roll_no.upper() in existing_rolls:
            err = f"Duplicate roll_no '{roll_no}'"

        if err:
            quarantined_rows.append({"row_number": idx, "data": row, "reason": err})
        else:
            seen_emails.add(email)
            if roll_no:
                existing_rolls.add(roll_no.upper())
            valid_rows.append({
                "row_number": idx,
                "name": name,
                "email": email,
                "role": role,
                "department_id": dept_by_code[dept_code].id if dept_code else None,
                "department_code": dept_code or None,
                "roll_no": roll_no or None,
                "batch": batch,
                "section": section,
            })
    return valid_rows, quarantined_rows


@console_router.post("/users/import/preview", summary="Preview CSV user import with per-row errors")
async def preview_users_csv(
    payload: CsvImportIn,
    current_user: dict = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    caller_id = int(current_user["sub"])
    allowed, retry = await _BULK_LIMITER.is_allowed(f"csv_prev:{caller_id}")
    if not allowed:
        raise HTTPException(status_code=429, detail=f"Rate limit exceeded. Retry in {retry}s.")
    valid_rows, quarantined_rows = _parse_user_csv(db, payload.csv_text)
    return {"valid_rows": valid_rows, "quarantined_rows": quarantined_rows}


@console_router.post("/users/import/commit", summary="Commit valid CSV user rows and report quarantined rows")
async def commit_users_csv(
    payload: CsvImportIn,
    current_user: dict = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    caller_id = int(current_user["sub"])
    allowed, retry = await _BULK_LIMITER.is_allowed(f"csv_commit:{caller_id}")
    if not allowed:
        raise HTTPException(status_code=429, detail=f"Rate limit exceeded. Retry in {retry}s.")

    valid_rows, quarantined_rows = _parse_user_csv(db, payload.csv_text)
    created = []
    for r in valid_rows:
        temp_pw = _gen_temp_password()
        u = UserModel(
            name=r["name"],
            email=r["email"],
            password_hash=get_password_hash(temp_pw),
            role=r["role"],
            department_id=r["department_id"],
            is_active=True,
            must_change_password=True,
        )
        db.add(u)
        db.flush()
        if r["role"] == "student":
            db.add(StudentModel(user_id=u.id, roll_no=r["roll_no"], batch=r["batch"], section=r["section"]))
        created.append({"id": u.id, "email": u.email, "role": u.role, "temp_password": temp_pw})

    _audit(db, caller_id, "user_import", "csv", "users_csv_imported", None, {"created": len(created), "quarantined": len(quarantined_rows)}, "Bulk CSV user import")
    db.commit()
    return {"created": created, "quarantined_rows": quarantined_rows}


@console_router.get("/users/export", summary="Export filtered users as CSV")
def export_users_csv(
    q: Optional[str] = Query(default=None),
    role: Optional[str] = Query(default=None),
    department_id: Optional[int] = Query(default=None),
    status_filter: str = Query(default="all", alias="status"),
    current_user: dict = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    data = list_users_paged(
        page=1,
        page_size=1000,
        q=q,
        role=role,
        department_id=department_id,
        status_filter=status_filter,
        sort_by="id",
        sort_dir="asc",
        current_user=current_user,
        db=db,
    )
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["id", "name", "email", "role", "department_code", "roll_no", "batch", "section", "is_active"])
    for it in data["items"]:
        writer.writerow([it["id"], it["name"], it["email"], it["role"], it["department_code"] or "", it["roll_no"] or "", it["batch"] or "", it["section"] or "", it["is_active"]])
    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=users_export.csv"},
    )


# ──────────────────────────────────────────────────────────────────────────────
# 3. Departments CRUD
# ──────────────────────────────────────────────────────────────────────────────


class DeptIn(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    code: str = Field(..., min_length=2, max_length=20)
    dean_user_id: Optional[int] = None


@console_router.get("/departments", summary="List departments with counts and dean")
def list_departments_admin(
    current_user: dict = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    depts = db.scalars(select(DepartmentModel).order_by(DepartmentModel.id)).all()
    out = []
    for d in depts:
        stu_count = db.scalar(select(func.count(UserModel.id)).where(UserModel.department_id == d.id, UserModel.role == "student")) or 0
        fac_count = db.scalar(select(func.count(UserModel.id)).where(UserModel.department_id == d.id, UserModel.role.in_(["faculty", "trainer", "mentor"]))) or 0
        course_count = db.scalar(select(func.count(CourseModel.id)).where(CourseModel.department_id == d.id)) or 0
        dean_row = db.execute(
            select(UserModel.id, UserModel.name, UserModel.email)
            .join(DeanAssignmentModel, DeanAssignmentModel.user_id == UserModel.id)
            .where(DeanAssignmentModel.department_id == d.id)
        ).first()
        out.append({
            "id": d.id,
            "name": d.name,
            "code": d.code,
            "student_count": stu_count,
            "faculty_count": fac_count,
            "course_count": course_count,
            "dean": {"id": dean_row.id, "name": dean_row.name, "email": dean_row.email} if dean_row else None,
        })
    return out


@console_router.post("/departments", status_code=201, summary="Create department")
def create_department_admin(
    payload: DeptIn,
    current_user: dict = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    code = payload.code.strip().upper()
    name = payload.name.strip()
    if db.scalar(select(DepartmentModel.id).where(or_(func.upper(DepartmentModel.code) == code, func.lower(DepartmentModel.name) == name.lower()))):
        raise ConflictError("Department code or name already exists.")
    d = DepartmentModel(name=name, code=code)
    db.add(d)
    db.flush()
    if payload.dean_user_id:
        db.add(DeanAssignmentModel(user_id=payload.dean_user_id, department_id=d.id))
    _audit(db, int(current_user["sub"]), "department", d.id, "department_created", None, {"code": code, "name": name}, "Admin created department")
    db.commit()
    return {"id": d.id, "name": d.name, "code": d.code}


@console_router.patch("/departments/{dept_id}", summary="Update department and dean assignment")
def update_department_admin(
    dept_id: int,
    payload: DeptIn,
    current_user: dict = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    d = db.get(DepartmentModel, dept_id)
    if not d:
        raise NotFoundError("Department not found.")
    old_val = {"name": d.name, "code": d.code}
    d.name = payload.name.strip()
    d.code = payload.code.strip().upper()
    if payload.dean_user_id is not None:
        for row in db.scalars(select(DeanAssignmentModel).where(DeanAssignmentModel.department_id == d.id)).all():
            db.delete(row)
        if payload.dean_user_id > 0:
            db.add(DeanAssignmentModel(user_id=payload.dean_user_id, department_id=d.id))
    _audit(db, int(current_user["sub"]), "department", d.id, "department_updated", old_val, {"name": d.name, "code": d.code, "dean_user_id": payload.dean_user_id}, "Admin updated department")
    db.commit()
    return {"id": d.id, "name": d.name, "code": d.code}


@console_router.delete("/departments/{dept_id}", summary="Delete empty department")
def delete_department_admin(
    dept_id: int,
    current_user: dict = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    d = db.get(DepartmentModel, dept_id)
    if not d:
        raise NotFoundError("Department not found.")
    has_users = db.scalar(select(func.count(UserModel.id)).where(UserModel.department_id == dept_id)) or 0
    has_courses = db.scalar(select(func.count(CourseModel.id)).where(CourseModel.department_id == dept_id)) or 0
    if has_users or has_courses:
        raise ConflictError("Reassign or remove all users and courses before deleting this department.")
    old_val = {"name": d.name, "code": d.code}
    db.delete(d)
    _audit(db, int(current_user["sub"]), "department", dept_id, "department_deleted", old_val, None, "Admin deleted department")
    db.commit()
    return {"deleted": dept_id}


# ──────────────────────────────────────────────────────────────────────────────
# 4. Courses & Sections, Assignments, Rooms
# ──────────────────────────────────────────────────────────────────────────────


class CoursePatchIn(BaseModel):
    code: Optional[str] = None
    name: Optional[str] = None
    short_name: Optional[str] = None
    semester_id: Optional[int] = None
    department_id: Optional[int] = None
    total_classes: Optional[int] = None
    sections: Optional[List[str]] = None


@console_router.get("/courses/paged", summary="Paginated courses and sections")
def list_courses_paged(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    department_id: Optional[int] = Query(default=None),
    q: Optional[str] = Query(default=None),
    current_user: dict = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    stmt = (
        select(CourseModel, DepartmentModel.code, SemesterModel.name)
        .join(DepartmentModel, DepartmentModel.id == CourseModel.department_id)
        .join(SemesterModel, SemesterModel.id == CourseModel.semester_id)
    )
    if department_id is not None:
        stmt = stmt.where(CourseModel.department_id == department_id)
    if q and q.strip():
        term = f"%{q.strip()}%"
        stmt = stmt.where(or_(CourseModel.code.ilike(term), CourseModel.name.ilike(term)))

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.execute(stmt.order_by(CourseModel.code).offset((page - 1) * page_size).limit(page_size)).all()
    items = []
    for c, dcode, sname in rows:
        try:
            secs = json.loads(c.sections_json) if getattr(c, "sections_json", None) else ["A", "B"]
        except Exception:
            secs = ["A", "B"]
        items.append({
            "id": c.id,
            "code": c.code,
            "name": c.name,
            "short_name": c.short_name,
            "department_id": c.department_id,
            "department_code": dcode,
            "semester_id": c.semester_id,
            "semester_name": sname,
            "total_classes": c.total_classes,
            "sections": secs,
        })
    return {"items": items, "total": total, "page": page, "page_size": page_size}


@console_router.patch("/courses/{course_id}", summary="Update course and sections")
def update_course_admin(
    course_id: int,
    payload: CoursePatchIn,
    current_user: dict = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    c = db.get(CourseModel, course_id)
    if not c:
        raise NotFoundError("Course not found.")
    old_val = {"code": c.code, "name": c.name, "total_classes": c.total_classes, "sections_json": getattr(c, "sections_json", None)}
    if payload.code is not None:
        c.code = payload.code.strip().upper()
    if payload.name is not None:
        c.name = payload.name.strip()
    if payload.short_name is not None:
        c.short_name = payload.short_name.strip()
    if payload.semester_id is not None:
        c.semester_id = payload.semester_id
    if payload.department_id is not None:
        c.department_id = payload.department_id
    if payload.total_classes is not None:
        c.total_classes = payload.total_classes
    if payload.sections is not None:
        c.sections_json = json.dumps([s.strip() for s in payload.sections if s.strip()])
    _audit(db, int(current_user["sub"]), "course", c.id, "course_updated", old_val, {"code": c.code, "name": c.name, "total_classes": c.total_classes}, "Admin updated course")
    db.commit()
    return {"id": c.id, "code": c.code, "name": c.name}


@console_router.get("/assignments-hub", summary="List course staff, mentor, and dean assignments")
def get_assignments_hub(
    current_user: dict = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    staff = db.execute(
        select(CourseStaffModel.course_id, CourseModel.code, CourseModel.name, CourseStaffModel.user_id, UserModel.name.label("user_name"), CourseStaffModel.role)
        .join(CourseModel, CourseModel.id == CourseStaffModel.course_id)
        .join(UserModel, UserModel.id == CourseStaffModel.user_id)
        .order_by(CourseModel.code)
    ).all()
    mentors = db.execute(
        select(MentorAssignmentModel.mentor_id, MentorAssignmentModel.student_id, UserModel.name.label("student_name"), StudentModel.roll_no)
        .join(UserModel, UserModel.id == MentorAssignmentModel.student_id)
        .outerjoin(StudentModel, StudentModel.user_id == MentorAssignmentModel.student_id)
    ).all()
    mentor_names = {u.id: u.name for u in db.scalars(select(UserModel).where(UserModel.role.in_(["faculty", "trainer", "mentor", "coordinator"]))).all()}
    deans = db.execute(
        select(DeanAssignmentModel.user_id, UserModel.name, DepartmentModel.id.label("department_id"), DepartmentModel.code, DepartmentModel.name.label("department_name"))
        .join(UserModel, UserModel.id == DeanAssignmentModel.user_id)
        .join(DepartmentModel, DepartmentModel.id == DeanAssignmentModel.department_id)
    ).all()
    return {
        "course_staff": [{"course_id": s.course_id, "course_code": s.code, "course_name": s.name, "user_id": s.user_id, "user_name": s.user_name, "role": s.role} for s in staff],
        "mentor_assignments": [{"mentor_id": m.mentor_id, "mentor_name": mentor_names.get(m.mentor_id, "Mentor"), "student_id": m.student_id, "student_name": m.student_name, "roll_no": m.roll_no} for m in mentors],
        "dean_assignments": [{"user_id": d.user_id, "user_name": d.name, "department_id": d.department_id, "department_code": d.code, "department_name": d.department_name} for d in deans],
    }


class CourseStaffAssignIn(BaseModel):
    course_id: int
    user_id: int
    role: str  # instructor | trainer | course_coordinator


@console_router.post("/course-staff", status_code=201, summary="Assign course staff")
def assign_course_staff(
    payload: CourseStaffAssignIn,
    current_user: dict = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    if payload.role not in ("instructor", "trainer", "course_coordinator"):
        raise HTTPException(status_code=422, detail="Invalid course staff role.")
    existing = db.scalar(select(CourseStaffModel).where(CourseStaffModel.course_id == payload.course_id, CourseStaffModel.user_id == payload.user_id))
    if existing:
        existing.role = payload.role
    else:
        db.add(CourseStaffModel(course_id=payload.course_id, user_id=payload.user_id, role=payload.role))
    _audit(db, int(current_user["sub"]), "course_staff", f"{payload.course_id}:{payload.user_id}", "course_staff_assigned", None, payload.model_dump(), "Admin assigned course staff")
    db.commit()
    return payload.model_dump()


@console_router.delete("/course-staff/{course_id}/{user_id}", summary="Revoke course staff")
def revoke_course_staff(
    course_id: int,
    user_id: int,
    current_user: dict = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    row = db.scalar(select(CourseStaffModel).where(CourseStaffModel.course_id == course_id, CourseStaffModel.user_id == user_id))
    if not row:
        raise NotFoundError("Assignment not found.")
    old_val = {"course_id": course_id, "user_id": user_id, "role": row.role}
    db.delete(row)
    _audit(db, int(current_user["sub"]), "course_staff", f"{course_id}:{user_id}", "course_staff_revoked", old_val, None, "Admin revoked course staff")
    db.commit()
    return {"revoked": True}


class MentorBulkCsvIn(BaseModel):
    csv_text: str = Field(..., min_length=1)


@console_router.post("/mentors/bulk-csv", summary="Bulk assign mentors from CSV (mentor_email,student_roll_no)")
async def bulk_assign_mentors_csv(
    payload: MentorBulkCsvIn,
    current_user: dict = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    caller_id = int(current_user["sub"])
    allowed, retry = await _BULK_LIMITER.is_allowed(f"mentor_csv:{caller_id}")
    if not allowed:
        raise HTTPException(status_code=429, detail=f"Rate limit exceeded. Retry in {retry}s.")

    reader = csv.DictReader(io.StringIO(payload.csv_text.strip()))
    users_by_email = {u.email.lower(): u for u in db.scalars(select(UserModel)).all()}
    stu_by_roll = {s.roll_no.upper(): s.user_id for s in db.scalars(select(StudentModel)).all()}

    assigned = 0
    errors = []
    for idx, row in enumerate(reader, start=2):
        m_email = (row.get("mentor_email") or "").strip().lower()
        roll = (row.get("student_roll_no") or "").strip().upper()
        m_user = users_by_email.get(m_email)
        s_uid = stu_by_roll.get(roll)
        if not m_user or not s_uid:
            errors.append({"row_number": idx, "reason": "Unknown mentor_email or student_roll_no"})
            continue
        if not db.scalar(select(MentorAssignmentModel).where(MentorAssignmentModel.mentor_id == m_user.id, MentorAssignmentModel.student_id == s_uid)):
            db.add(MentorAssignmentModel(mentor_id=m_user.id, student_id=s_uid))
            assigned += 1

    _audit(db, caller_id, "mentor_assignment", "bulk_csv", "mentor_bulk_assigned", None, {"assigned": assigned, "errors": len(errors)}, "CSV bulk mentor assignment")
    db.commit()
    return {"assigned": assigned, "errors": errors}


class RoomIn(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    capacity: int = Field(default=60, ge=1, le=1000)
    room_type: str = Field(default="classroom")
    department_id: Optional[int] = None


@console_router.get("/rooms", summary="Paginated rooms list")
def list_rooms_admin(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    current_user: dict = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    stmt = select(RoomModel, DepartmentModel.code).outerjoin(DepartmentModel, DepartmentModel.id == RoomModel.department_id)
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.execute(stmt.order_by(RoomModel.name).offset((page - 1) * page_size).limit(page_size)).all()
    items = [
        {"id": r.id, "name": r.name, "capacity": r.capacity, "room_type": r.room_type, "department_id": r.department_id, "department_code": dcode}
        for r, dcode in rows
    ]
    return {"items": items, "total": total, "page": page, "page_size": page_size}


@console_router.post("/rooms", status_code=201, summary="Create room")
def create_room_admin(payload: RoomIn, current_user: dict = Depends(_require_admin), db: Session = Depends(get_db)):
    if db.scalar(select(RoomModel.id).where(RoomModel.name == payload.name.strip())):
        raise ConflictError("Room name already exists.")
    r = RoomModel(name=payload.name.strip(), capacity=payload.capacity, room_type=payload.room_type, department_id=payload.department_id)
    db.add(r)
    db.flush()
    _audit(db, int(current_user["sub"]), "room", r.id, "room_created", None, payload.model_dump(), "Admin created room")
    db.commit()
    return {"id": r.id, "name": r.name, "capacity": r.capacity, "room_type": r.room_type, "department_id": r.department_id}


@console_router.patch("/rooms/{room_id}", summary="Update room")
def update_room_admin(room_id: int, payload: RoomIn, current_user: dict = Depends(_require_admin), db: Session = Depends(get_db)):
    r = db.get(RoomModel, room_id)
    if not r:
        raise NotFoundError("Room not found.")
    old_val = {"name": r.name, "capacity": r.capacity, "room_type": r.room_type, "department_id": r.department_id}
    r.name = payload.name.strip()
    r.capacity = payload.capacity
    r.room_type = payload.room_type
    r.department_id = payload.department_id
    _audit(db, int(current_user["sub"]), "room", r.id, "room_updated", old_val, payload.model_dump(), "Admin updated room")
    db.commit()
    return {"id": r.id, "name": r.name, "capacity": r.capacity, "room_type": r.room_type, "department_id": r.department_id}


@console_router.delete("/rooms/{room_id}", summary="Delete room")
def delete_room_admin(room_id: int, current_user: dict = Depends(_require_admin), db: Session = Depends(get_db)):
    r = db.get(RoomModel, room_id)
    if not r:
        raise NotFoundError("Room not found.")
    old_val = {"name": r.name}
    db.delete(r)
    _audit(db, int(current_user["sub"]), "room", room_id, "room_deleted", old_val, None, "Admin deleted room")
    db.commit()
    return {"deleted": room_id}


# ──────────────────────────────────────────────────────────────────────────────
# 5. Risk & Policies (Version History, Diff, Restore, Dry-Run Impact Preview)
# ──────────────────────────────────────────────────────────────────────────────


class PolicyUpdateIn(BaseModel):
    w_margin: Decimal = Decimal("50")
    w_trend: Decimal = Decimal("20")
    w_deadline: Decimal = Decimal("20")
    w_missed: Decimal = Decimal("10")
    t_watch: Decimal = Decimal("30")
    t_risk: Decimal = Decimal("55")
    t_critical: Decimal = Decimal("80")
    min_classes: int = Field(default=8, ge=1, le=50)
    condonation_floor_pct: Decimal = Field(default=Decimal("65"), ge=0, le=100)
    require_recommendation: bool = True
    collision_warning_threshold: int = Field(default=3, ge=1, le=20)
    notice_reach_threshold: int = Field(default=100, ge=1, le=5000)
    notice_daily_rate_limit: int = Field(default=20, ge=1, le=500)
    leave_dl_counts_as_present: bool = True
    leave_ml_counts_as_present: bool = True
    timetable_default_periods: int = Field(default=8, ge=1, le=16)
    timetable_default_duration_min: int = Field(default=60, ge=20, le=180)
    change_reason: str = Field(..., min_length=3, max_length=255)


def _serialize_policy(cfg: RiskConfigModel) -> dict:
    return {
        "id": cfg.id,
        "version": cfg.version,
        "w_margin": float(cfg.w_margin),
        "w_trend": float(cfg.w_trend),
        "w_deadline": float(cfg.w_deadline),
        "w_missed": float(cfg.w_missed),
        "t_watch": float(cfg.t_watch),
        "t_risk": float(cfg.t_risk),
        "t_critical": float(cfg.t_critical),
        "min_classes": cfg.min_classes,
        "condonation_floor_pct": float(cfg.condonation_floor_pct) if cfg.condonation_floor_pct is not None else 65.0,
        "require_recommendation": bool(cfg.require_recommendation) if cfg.require_recommendation is not None else True,
        "collision_warning_threshold": cfg.collision_warning_threshold or 3,
        "notice_reach_threshold": cfg.notice_reach_threshold or 100,
        "notice_daily_rate_limit": cfg.notice_daily_rate_limit or 20,
        "leave_dl_counts_as_present": bool(cfg.leave_dl_counts_as_present) if cfg.leave_dl_counts_as_present is not None else True,
        "leave_ml_counts_as_present": bool(cfg.leave_ml_counts_as_present) if cfg.leave_ml_counts_as_present is not None else True,
        "timetable_default_periods": getattr(cfg, "timetable_default_periods", None) or 8,
        "timetable_default_duration_min": getattr(cfg, "timetable_default_duration_min", None) or 60,
        "change_reason": getattr(cfg, "change_reason", None),
        "created_at": cfg.created_at.isoformat() if getattr(cfg, "created_at", None) else None,
    }


@console_router.get("/policies", summary="Get current policy config and version history with diffs")
def get_policies_and_history(
    current_user: dict = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    rows = db.scalars(select(RiskConfigModel).order_by(RiskConfigModel.id.desc())).all()
    serialized = [_serialize_policy(r) for r in rows]
    for i, item in enumerate(serialized):
        prev = serialized[i + 1] if i + 1 < len(serialized) else None
        diff = {}
        if prev:
            for k in ("w_margin", "w_trend", "w_deadline", "w_missed", "t_watch", "t_risk", "t_critical", "min_classes", "condonation_floor_pct", "notice_reach_threshold", "notice_daily_rate_limit", "leave_dl_counts_as_present", "leave_ml_counts_as_present"):
                if item[k] != prev[k]:
                    diff[k] = {"from": prev[k], "to": item[k]}
        item["diff"] = diff
    return {"current": serialized[0] if serialized else None, "history": serialized}


@console_router.post("/policies/preview-impact", summary="Dry-run impact preview for proposed thresholds")
def preview_policy_impact(
    payload: PolicyUpdateIn,
    current_user: dict = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    # Latest snapshot per student
    snaps = db.scalars(select(RiskSnapshotModel)).all()
    latest_by_stu: dict[int, RiskSnapshotModel] = {}
    for s in snaps:
        cur = latest_by_stu.get(s.student_id)
        if cur is None or s.id > cur.id:
            latest_by_stu[s.student_id] = s

    changed = 0
    for s in latest_by_stu.values():
        sc = float(s.score)
        if sc >= float(payload.t_critical):
            new_band = "critical"
        elif sc >= float(payload.t_risk):
            new_band = "at_risk"
        elif sc >= float(payload.t_watch):
            new_band = "watch"
        else:
            new_band = "safe"
        if new_band != s.band:
            changed += 1

    return {"students_evaluated": len(latest_by_stu), "students_changing_band": changed}


@console_router.put("/policies", summary="Save new risk & policy version with required reason")
def update_policies(
    payload: PolicyUpdateIn,
    current_user: dict = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    w_sum = payload.w_margin + payload.w_trend + payload.w_deadline + payload.w_missed
    if abs(float(w_sum) - 100.0) > 0.01:
        raise HTTPException(status_code=422, detail=f"Weights must sum to 100 (got {w_sum}).")
    if not (payload.t_watch < payload.t_risk < payload.t_critical):
        raise HTTPException(status_code=422, detail="Thresholds must satisfy t_watch < t_risk < t_critical.")

    latest = db.scalar(select(RiskConfigModel).order_by(RiskConfigModel.id.desc()))
    old_val = _serialize_policy(latest) if latest else None
    next_num = (latest.id + 1) if latest else 1
    caller_id = int(current_user["sub"])

    new_cfg = RiskConfigModel(
        w_margin=payload.w_margin,
        w_trend=payload.w_trend,
        w_deadline=payload.w_deadline,
        w_missed=payload.w_missed,
        t_watch=payload.t_watch,
        t_risk=payload.t_risk,
        t_critical=payload.t_critical,
        min_classes=payload.min_classes,
        condonation_floor_pct=payload.condonation_floor_pct,
        require_recommendation=payload.require_recommendation,
        collision_warning_threshold=payload.collision_warning_threshold,
        notice_reach_threshold=payload.notice_reach_threshold,
        notice_daily_rate_limit=payload.notice_daily_rate_limit,
        leave_dl_counts_as_present=payload.leave_dl_counts_as_present,
        leave_ml_counts_as_present=payload.leave_ml_counts_as_present,
        timetable_default_periods=payload.timetable_default_periods,
        timetable_default_duration_min=payload.timetable_default_duration_min,
        updated_by=caller_id,
        change_reason=payload.change_reason.strip(),
        created_at=datetime.now(timezone.utc),
        version=f"v{next_num}",
    )
    db.add(new_cfg)
    db.flush()
    new_val = _serialize_policy(new_cfg)
    _audit(db, caller_id, "risk_config", new_cfg.id, "policy_updated", old_val, new_val, payload.change_reason.strip())
    db.commit()
    return new_val


@console_router.post("/policies/restore/{version_id}", summary="Restore a previous policy version as a new version")
def restore_policy_version(
    version_id: int,
    current_user: dict = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    src = db.get(RiskConfigModel, version_id)
    if not src:
        raise NotFoundError("Policy version not found.")
    latest = db.scalar(select(RiskConfigModel).order_by(RiskConfigModel.id.desc()))
    next_num = (latest.id + 1) if latest else 1
    caller_id = int(current_user["sub"])

    restored = RiskConfigModel(
        w_margin=src.w_margin,
        w_trend=src.w_trend,
        w_deadline=src.w_deadline,
        w_missed=src.w_missed,
        t_watch=src.t_watch,
        t_risk=src.t_risk,
        t_critical=src.t_critical,
        min_classes=src.min_classes,
        condonation_floor_pct=src.condonation_floor_pct,
        require_recommendation=src.require_recommendation,
        collision_warning_threshold=src.collision_warning_threshold,
        notice_reach_threshold=src.notice_reach_threshold,
        notice_daily_rate_limit=src.notice_daily_rate_limit,
        leave_dl_counts_as_present=src.leave_dl_counts_as_present,
        leave_ml_counts_as_present=src.leave_ml_counts_as_present,
        timetable_default_periods=getattr(src, "timetable_default_periods", 8),
        timetable_default_duration_min=getattr(src, "timetable_default_duration_min", 60),
        updated_by=caller_id,
        change_reason=f"Restored from {src.version}",
        created_at=datetime.now(timezone.utc),
        version=f"v{next_num}",
    )
    db.add(restored)
    db.flush()
    _audit(db, caller_id, "risk_config", restored.id, "policy_restored", _serialize_policy(latest) if latest else None, _serialize_policy(restored), f"Restored from {src.version}")
    db.commit()
    return _serialize_policy(restored)


# ──────────────────────────────────────────────────────────────────────────────
# 6. Circulars (Read-only across all depts + Withdraw) & Audit Log (Paged + Export)
# ──────────────────────────────────────────────────────────────────────────────


@console_router.get("/circulars", summary="Paginated circulars across all departments (admin)")
def list_admin_circulars(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    current_user: dict = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    from app.api.v1.endpoints.circulars import _serialize_circular

    total = db.scalar(select(func.count(CircularModel.id))) or 0
    rows = db.scalars(
        select(CircularModel)
        .order_by(CircularModel.created_at.desc(), CircularModel.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    return {"items": [_serialize_circular(db, c) for c in rows], "total": total, "page": page, "page_size": page_size}


@console_router.get("/audit-logs/paged", summary="Paginated, filtered, PII-redacted audit log")
def list_audit_logs_paged(
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=100),
    actor_id: Optional[int] = Query(default=None),
    action: Optional[str] = Query(default=None),
    entity: Optional[str] = Query(default=None),
    date_from: Optional[date] = Query(default=None),
    date_to: Optional[date] = Query(default=None),
    q: Optional[str] = Query(default=None),
    current_user: dict = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    stmt = select(AuditLogModel, UserModel.name).outerjoin(UserModel, UserModel.id == AuditLogModel.actor_id)
    if actor_id is not None:
        stmt = stmt.where(AuditLogModel.actor_id == actor_id)
    if action and action.strip():
        stmt = stmt.where(AuditLogModel.action.ilike(f"%{action.strip()}%"))
    if entity and entity.strip():
        stmt = stmt.where(AuditLogModel.entity == entity.strip())
    if date_from:
        stmt = stmt.where(AuditLogModel.created_at >= datetime.combine(date_from, datetime.min.time(), tzinfo=timezone.utc))
    if date_to:
        stmt = stmt.where(AuditLogModel.created_at <= datetime.combine(date_to, datetime.max.time(), tzinfo=timezone.utc))
    if q and q.strip():
        term = f"%{q.strip()}%"
        stmt = stmt.where(or_(AuditLogModel.action.ilike(term), AuditLogModel.entity.ilike(term), AuditLogModel.reason.ilike(term)))

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.execute(stmt.order_by(AuditLogModel.created_at.desc(), AuditLogModel.id.desc()).offset((page - 1) * page_size).limit(page_size)).all()

    items = [
        {
            "id": a.id,
            "entity": a.entity,
            "entity_id": a.entity_id,
            "action": a.action,
            "old_value": a.old_value,
            "new_value": a.new_value,
            "actor_id": a.actor_id,
            "actor_name": actor_name or "System",
            "reason": a.reason,
            "created_at": a.created_at.isoformat() if a.created_at else None,
        }
        for a, actor_name in rows
    ]
    if total == 0:
        from app.core.audit import audit_logger
        mem_events = list(reversed(audit_logger.get_recent_events(limit=page_size)))
        if entity and entity.strip():
            mem_events = [e for e in mem_events if e.get("target_type") == entity.strip()]
        if action and action.strip():
            mem_events = [e for e in mem_events if action.strip().lower() in str(e.get("action", "")).lower()]
        if q and q.strip():
            ql = q.strip().lower()
            mem_events = [e for e in mem_events if ql in str(e.get("action", "")).lower() or ql in str(e.get("target_type", "")).lower()]
        items = [
            {
                "id": f"ev-{idx + 1}",
                "entity": e.get("target_type") or "system",
                "entity_id": str(e.get("target_id") or "—"),
                "action": e.get("action") or "event",
                "old_value": None,
                "new_value": str(e.get("metadata") or "") or None,
                "actor_id": e.get("actor_id"),
                "actor_name": f"User #{e.get('actor_id')}" if e.get("actor_id") else "System",
                "reason": (e.get("metadata") or {}).get("reason") if isinstance(e.get("metadata"), dict) else None,
                "created_at": e.get("timestamp"),
            }
            for idx, e in enumerate(mem_events)
        ]
        total = len(items)
    return {"items": items, "total": total, "page": page, "page_size": page_size}


@console_router.get("/audit-logs/export", summary="Export filtered audit log as CSV")
def export_audit_logs_csv(
    action: Optional[str] = Query(default=None),
    entity: Optional[str] = Query(default=None),
    q: Optional[str] = Query(default=None),
    current_user: dict = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    data = list_audit_logs_paged(
        page=1,
        page_size=1000,
        action=action,
        entity=entity,
        q=q,
        current_user=current_user,
        db=db,
    )
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["id", "created_at", "actor_name", "action", "entity", "entity_id", "reason"])
    for it in data["items"]:
        writer.writerow([it["id"], it["created_at"] or "", it["actor_name"], it["action"], it["entity"], it["entity_id"], it["reason"] or ""])
    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=audit_logs_export.csv"},
    )
