"""Official Department-wise Circulars API (/circulars)."""

from __future__ import annotations

import json
import re
from datetime import date, datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.authorization import Action, Role, verify_access
from app.core.deps import get_db
from app.core.errors import NotFoundError
from app.models import (
    AuditLogModel,
    CircularDepartmentModel,
    CircularModel,
    CircularRecipientModel,
    CircularRevisionModel,
    CourseModel,
    DepartmentModel,
    EnrolmentModel,
    NoticeModel,
    NotificationModel,
    RiskConfigModel,
    StudentModel,
    UserModel,
)

router = APIRouter()

VALID_CATEGORIES = {"academic", "examination", "event", "administrative", "holiday"}
VALID_PRIORITIES = {"normal", "important"}
VALID_RECIPIENT_TYPES = {"students", "faculty", "both"}


def _strip_html(val: str) -> str:
    return re.sub(r"<[^>]+>", "", val).strip()


class CircularLinkIn(BaseModel):
    label: str = Field(..., min_length=1, max_length=100)
    url: str = Field(..., min_length=1, max_length=500)

    @field_validator("url")
    @classmethod
    def validate_url(cls, v: str) -> str:
        s = v.strip()
        if not (s.startswith("http://") or s.startswith("https://")):
            raise ValueError("Link URL must start with http:// or https://")
        return s


class CircularPreviewIn(BaseModel):
    department_ids: List[int] = Field(default_factory=list)
    is_all_departments: bool = False
    recipient_type: str = "both"
    programme: Optional[str] = None
    batch: Optional[str] = None
    semester_id: Optional[int] = None


class CircularCreateIn(BaseModel):
    title: str = Field(..., min_length=3, max_length=255)
    body: str = Field(..., min_length=3, max_length=10000)
    category: str = "academic"
    priority: str = "normal"
    recipient_type: str = "both"
    department_ids: List[int] = Field(default_factory=list)
    is_all_departments: bool = False
    programme: Optional[str] = None
    batch: Optional[str] = None
    semester_id: Optional[int] = None
    effective_date: date = Field(default_factory=date.today)
    expires_at: Optional[date] = None
    links: List[CircularLinkIn] = Field(default_factory=list)
    status: str = "published"  # draft | published
    confirm_all: bool = False


class CircularUpdateIn(BaseModel):
    title: Optional[str] = Field(default=None, min_length=3, max_length=255)
    body: Optional[str] = Field(default=None, min_length=3, max_length=10000)
    category: Optional[str] = None
    priority: Optional[str] = None
    effective_date: Optional[date] = None
    expires_at: Optional[date] = None
    links: Optional[List[CircularLinkIn]] = None
    edit_note: Optional[str] = Field(default=None, max_length=255)
    publish_now: bool = False


def _resolve_departments(
    db: Session,
    caller: dict,
    department_ids: List[int],
    is_all_departments: bool,
) -> List[DepartmentModel]:
    if is_all_departments:
        depts = list(db.scalars(select(DepartmentModel).order_by(DepartmentModel.id)).all())
        return depts
    if not department_ids:
        caller_dept = caller.get("department_id")
        if caller_dept:
            department_ids = [int(caller_dept)]
    if not department_ids:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Select at least one target department.",
        )
    depts = list(
        db.scalars(
            select(DepartmentModel)
            .where(DepartmentModel.id.in_(department_ids))
            .order_by(DepartmentModel.id)
        ).all()
    )
    if len(depts) != len(set(department_ids)):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="One or more selected departments do not exist.",
        )
    return depts


def _resolve_recipient_ids(
    db: Session,
    dept_ids: List[int],
    recipient_type: str,
    programme: Optional[str] = None,
    batch: Optional[str] = None,
    semester_id: Optional[int] = None,
) -> List[int]:
    if recipient_type not in VALID_RECIPIENT_TYPES:
        raise HTTPException(status_code=422, detail="Invalid recipient_type.")

    target_roles: List[str] = []
    if recipient_type in ("students", "both"):
        target_roles.append("student")
    if recipient_type in ("faculty", "both"):
        target_roles.extend(["faculty", "trainer", "mentor"])

    q = select(UserModel.id).where(
        UserModel.department_id.in_(dept_ids),
        UserModel.role.in_(target_roles),
    )

    if programme:
        prog = programme.strip().upper()
        matching_dept_ids = list(
            db.scalars(
                select(DepartmentModel.id).where(
                    DepartmentModel.id.in_(dept_ids),
                    or_(
                        func.upper(DepartmentModel.code).contains(prog),
                        func.upper(DepartmentModel.name).contains(prog),
                    ),
                )
            ).all()
        )
        if not matching_dept_ids:
            return []
        q = q.where(UserModel.department_id.in_(matching_dept_ids))

    user_ids = list(db.scalars(q).all())
    if not user_ids:
        return []

    if (batch or semester_id) and recipient_type in ("students", "both"):
        stu_ids_in_set = set(
            db.scalars(
                select(UserModel.id).where(
                    UserModel.id.in_(user_ids),
                    UserModel.role == "student",
                )
            ).all()
        )
        non_stu_ids = [uid for uid in user_ids if uid not in stu_ids_in_set]

        if stu_ids_in_set:
            sq = select(StudentModel.user_id).where(StudentModel.user_id.in_(stu_ids_in_set))
            if batch:
                sq = sq.where(StudentModel.batch == batch.strip())
            if semester_id:
                sem_stu_subq = (
                    select(EnrolmentModel.student_id)
                    .join(CourseModel, CourseModel.id == EnrolmentModel.course_id)
                    .where(CourseModel.semester_id == semester_id)
                )
                sq = sq.where(StudentModel.user_id.in_(sem_stu_subq))
            filtered_stu_ids = list(db.scalars(sq).all())
        else:
            filtered_stu_ids = []

        user_ids = sorted(set(non_stu_ids + filtered_stu_ids))

    return sorted(set(user_ids))


def _check_daily_rate_limit(db: Session, sender_id: int) -> None:
    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    notices_today = db.scalar(
        select(func.count(NoticeModel.id)).where(
            NoticeModel.sender_id == sender_id,
            NoticeModel.created_at >= today_start,
        )
    ) or 0
    circulars_today = db.scalar(
        select(func.count(CircularModel.id)).where(
            CircularModel.created_by == sender_id,
            CircularModel.status == "published",
            CircularModel.published_at >= today_start,
        )
    ) or 0
    risk_cfg = db.scalar(select(RiskConfigModel))
    limit = (risk_cfg.notice_daily_rate_limit if risk_cfg and risk_cfg.notice_daily_rate_limit else 20)
    if (notices_today + circulars_today) >= limit:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={
                "code": "RATE_LIMIT_EXCEEDED",
                "message": f"Daily announcement limit of {limit} reached.",
            },
        )


def _next_circular_number(db: Session, scope_code: str, year: int) -> tuple[str, int]:
    max_seq = db.scalar(
        select(func.coalesce(func.max(CircularModel.number_seq), 0)).where(
            CircularModel.number_scope == scope_code,
            CircularModel.number_year == year,
        )
    ) or 0
    next_seq = int(max_seq) + 1
    return f"{scope_code}/{year}/{next_seq:03d}", next_seq


def _dispatch_notifications(
    db: Session,
    circular: CircularModel,
    recipient_ids: List[int],
    is_edit: bool = False,
) -> None:
    now = datetime.now(timezone.utc)
    kind = "alert" if circular.priority == "important" else "info"
    prefix = "Updated Circular" if is_edit else "New Circular"
    title = f"{prefix} [{circular.circular_number}]: {circular.title}"[:195]
    msg = f"{circular.body[:220]}\nOpen: /circulars?id={circular.id}"

    for uid in recipient_ids:
        dedup = f"circular:{circular.id}:v{circular.revision_count}:{uid}"
        exists = db.scalar(
            select(NotificationModel.id).where(NotificationModel.dedup_key == dedup)
        )
        if exists is None:
            db.add(
                NotificationModel(
                    recipient_id=uid,
                    kind=kind,
                    title=title,
                    message=msg,
                    dedup_key=dedup,
                    is_read=False,
                    created_at=now,
                )
            )


def _serialize_circular(
    db: Session,
    c: CircularModel,
    caller_read_at: Optional[datetime] = None,
    include_revisions: bool = False,
) -> Dict[str, Any]:
    depts = list(
        db.execute(
            select(DepartmentModel.id, DepartmentModel.code, DepartmentModel.name)
            .join(CircularDepartmentModel, CircularDepartmentModel.department_id == DepartmentModel.id)
            .where(CircularDepartmentModel.circular_id == c.id)
            .order_by(DepartmentModel.code)
        ).all()
    )
    sender = db.get(UserModel, c.created_by)
    rec_count = db.scalar(
        select(func.count()).select_from(CircularRecipientModel).where(CircularRecipientModel.circular_id == c.id)
    ) or 0
    read_count = db.scalar(
        select(func.count()).select_from(CircularRecipientModel).where(
            CircularRecipientModel.circular_id == c.id,
            CircularRecipientModel.read_at.isnot(None),
        )
    ) or 0

    try:
        links = json.loads(c.links_json) if c.links_json else []
    except Exception:
        links = []

    out: Dict[str, Any] = {
        "id": c.id,
        "circular_number": c.circular_number,
        "title": c.title,
        "body": c.body,
        "category": c.category,
        "priority": c.priority,
        "recipient_type": c.recipient_type,
        "is_all_departments": c.is_all_departments,
        "departments": [{"id": d.id, "code": d.code, "name": d.name} for d in depts],
        "programme": c.programme_filter,
        "batch": c.batch_filter,
        "semester_id": c.semester_id_filter,
        "effective_date": c.effective_date.isoformat() if c.effective_date else None,
        "expires_at": c.expires_at.isoformat() if c.expires_at else None,
        "links": links,
        "status": c.status,
        "revision_count": c.revision_count,
        "is_updated": bool(c.revision_count and c.revision_count > 1),
        "updated_at": c.updated_at.isoformat() if c.updated_at else None,
        "published_at": c.published_at.isoformat() if c.published_at else None,
        "withdrawn_at": c.withdrawn_at.isoformat() if c.withdrawn_at else None,
        "created_by": c.created_by,
        "sender_name": sender.name if sender else "Administration",
        "recipient_count": rec_count,
        "read_count": read_count,
        "is_read": caller_read_at is not None,
    }

    if include_revisions:
        revs = db.scalars(
            select(CircularRevisionModel)
            .where(CircularRevisionModel.circular_id == c.id)
            .order_by(CircularRevisionModel.revision_no.desc())
        ).all()
        out["revisions"] = [
            {
                "id": r.id,
                "revision_no": r.revision_no,
                "title": r.title,
                "body": r.body,
                "category": r.category,
                "priority": r.priority,
                "effective_date": r.effective_date.isoformat(),
                "edit_note": r.edit_note,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in revs
        ]
    return out


@router.post("/preview", summary="Preview circular recipient count")
def preview_circular_audience(
    payload: CircularPreviewIn,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    depts = _resolve_departments(db, current_user, payload.department_ids, payload.is_all_departments)
    dept_ids = [d.id for d in depts]
    verify_access(
        current_user,
        Action.PUBLISH_CIRCULAR,
        {"target_department_ids": dept_ids, "is_all_departments": payload.is_all_departments},
    )
    recipient_ids = _resolve_recipient_ids(
        db,
        dept_ids,
        payload.recipient_type,
        payload.programme,
        payload.batch,
        payload.semester_id,
    )
    return {
        "recipient_count": len(recipient_ids),
        "department_count": len(depts),
        "is_all_departments": payload.is_all_departments,
        "departments": [{"id": d.id, "code": d.code, "name": d.name} for d in depts],
    }


@router.post("", status_code=status.HTTP_201_CREATED, summary="Create or publish a circular")
def create_circular(
    payload: CircularCreateIn,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.category not in VALID_CATEGORIES:
        raise HTTPException(status_code=422, detail="Invalid circular category.")
    if payload.priority not in VALID_PRIORITIES:
        raise HTTPException(status_code=422, detail="Invalid priority.")
    if payload.status not in ("draft", "published"):
        raise HTTPException(status_code=422, detail="Status must be draft or published.")

    depts = _resolve_departments(db, current_user, payload.department_ids, payload.is_all_departments)
    dept_ids = [d.id for d in depts]
    verify_access(
        current_user,
        Action.PUBLISH_CIRCULAR,
        {"target_department_ids": dept_ids, "is_all_departments": payload.is_all_departments},
    )

    caller_id = int(current_user["sub"])
    recipient_ids = _resolve_recipient_ids(
        db,
        dept_ids,
        payload.recipient_type,
        payload.programme,
        payload.batch,
        payload.semester_id,
    )
    if payload.status == "published":
        if payload.is_all_departments and not payload.confirm_all:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail={
                    "code": "CONFIRM_ALL_REQUIRED",
                    "message": f"Confirm publishing to all {len(depts)} departments ({len(recipient_ids)} recipients).",
                    "recipient_count": len(recipient_ids),
                },
            )
        if not recipient_ids:
            raise HTTPException(status_code=422, detail="Circular audience cannot be empty.")
        _check_daily_rate_limit(db, caller_id)

    clean_title = _strip_html(payload.title)
    clean_body = _strip_html(payload.body)
    if len(clean_title) < 3 or len(clean_body) < 3:
        raise HTTPException(status_code=422, detail="Title and body must contain plain text.")

    scope_code = "INST" if (payload.is_all_departments or len(depts) > 1) else depts[0].code
    yr = payload.effective_date.year
    now = datetime.now(timezone.utc)

    circ_num = None
    seq_num = None
    rev_count = 0
    pub_at = None
    if payload.status == "published":
        circ_num, seq_num = _next_circular_number(db, scope_code, yr)
        rev_count = 1
        pub_at = now

    links_json = json.dumps([lnk.model_dump() for lnk in payload.links]) if payload.links else None
    circular = CircularModel(
        circular_number=circ_num,
        number_scope=scope_code,
        number_year=yr,
        number_seq=seq_num,
        title=clean_title,
        body=clean_body,
        category=payload.category,
        priority=payload.priority,
        recipient_type=payload.recipient_type,
        is_all_departments=payload.is_all_departments,
        programme_filter=payload.programme.strip() if payload.programme else None,
        batch_filter=payload.batch.strip() if payload.batch else None,
        semester_id_filter=payload.semester_id,
        effective_date=payload.effective_date,
        expires_at=payload.expires_at,
        links_json=links_json,
        status=payload.status,
        revision_count=rev_count,
        created_by=caller_id,
        created_at=now,
        published_at=pub_at,
    )
    db.add(circular)
    db.flush()

    for did in dept_ids:
        db.add(CircularDepartmentModel(circular_id=circular.id, department_id=did))

    if payload.status == "published":
        db.add(
            CircularRevisionModel(
                circular_id=circular.id,
                revision_no=1,
                title=clean_title,
                body=clean_body,
                category=payload.category,
                priority=payload.priority,
                effective_date=payload.effective_date,
                expires_at=payload.expires_at,
                links_json=links_json,
                edit_note="Initial publication",
                edited_by=caller_id,
                created_at=now,
            )
        )
        for uid in recipient_ids:
            db.add(
                CircularRecipientModel(
                    circular_id=circular.id,
                    user_id=uid,
                    delivered_at=now,
                )
            )
        _dispatch_notifications(db, circular, recipient_ids, is_edit=False)
        db.add(
            AuditLogModel(
                entity="circular",
                entity_id=circular.id,
                action="circular_published",
                old_value=None,
                new_value=json.dumps({
                    "circular_number": circ_num,
                    "departments": [d.code for d in depts],
                    "recipient_count": len(recipient_ids),
                }),
                actor_id=caller_id,
                reason=f"Published circular {circ_num}",
            )
        )

    db.commit()
    db.refresh(circular)
    return _serialize_circular(db, circular, include_revisions=True)


@router.get("/feed", summary="Circulars feed for current user")
def list_circular_feed(
    category: Optional[str] = Query(default=None),
    date_from: Optional[date] = Query(default=None),
    date_to: Optional[date] = Query(default=None),
    q: Optional[str] = Query(default=None),
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    caller_id = int(current_user["sub"])
    stmt = (
        select(CircularModel, CircularRecipientModel.read_at)
        .join(
            CircularRecipientModel,
            and_(
                CircularRecipientModel.circular_id == CircularModel.id,
                CircularRecipientModel.user_id == caller_id,
            ),
        )
        .where(CircularModel.status == "published")
    )
    if category:
        stmt = stmt.where(CircularModel.category == category)
    if date_from:
        stmt = stmt.where(CircularModel.effective_date >= date_from)
    if date_to:
        stmt = stmt.where(CircularModel.effective_date <= date_to)
    if q and q.strip():
        term = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                CircularModel.title.ilike(term),
                CircularModel.body.ilike(term),
                CircularModel.circular_number.ilike(term),
            )
        )

    # Unread first, then newest published
    stmt = stmt.order_by(
        CircularRecipientModel.read_at.is_(None).desc(),
        CircularModel.published_at.desc(),
        CircularModel.id.desc(),
    )
    rows = db.execute(stmt).all()
    return [_serialize_circular(db, c, caller_read_at=read_at) for c, read_at in rows]


@router.get("/register", summary="Circular register for Dean and Admin")
def list_circular_register(
    department_id: Optional[int] = Query(default=None),
    category: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    q: Optional[str] = Query(default=None),
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    verify_access(current_user, Action.VIEW_CIRCULAR_REGISTER)

    caller_role = current_user.get("role")
    caller_dept = current_user.get("department_id")

    stmt = select(CircularModel)
    if caller_role == Role.COORDINATOR.value:
        if department_id is not None and caller_dept and int(department_id) != int(caller_dept):
            raise HTTPException(
                status_code=403,
                detail={"code": "PERM_403", "message": "Dean can only view own department register."},
            )
        if caller_dept:
            subq = select(CircularDepartmentModel.circular_id).where(
                CircularDepartmentModel.department_id == int(caller_dept)
            )
            stmt = stmt.where(CircularModel.id.in_(subq))
    elif department_id is not None:
        subq = select(CircularDepartmentModel.circular_id).where(
            CircularDepartmentModel.department_id == int(department_id)
        )
        stmt = stmt.where(CircularModel.id.in_(subq))

    if category:
        stmt = stmt.where(CircularModel.category == category)
    if status_filter:
        stmt = stmt.where(CircularModel.status == status_filter)
    if q and q.strip():
        term = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                CircularModel.title.ilike(term),
                CircularModel.circular_number.ilike(term),
            )
        )

    rows = db.scalars(stmt.order_by(CircularModel.created_at.desc(), CircularModel.id.desc())).all()
    return [_serialize_circular(db, c, include_revisions=True) for c in rows]


@router.get("/meta", summary="Get departments and semesters for circular composer/filters")
def get_circular_meta(
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    from app.models import SemesterModel

    depts = db.scalars(select(DepartmentModel).order_by(DepartmentModel.id)).all()
    sems = db.scalars(select(SemesterModel).order_by(SemesterModel.id.desc())).all()
    return {
        "departments": [{"id": d.id, "code": d.code, "name": d.name} for d in depts],
        "semesters": [{"id": s.id, "name": s.name} for s in sems],
    }


@router.get("/{circular_id}", summary="Get circular detail")
def get_circular_detail(
    circular_id: int,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    circular = db.get(CircularModel, circular_id)
    if not circular:
        raise NotFoundError("Circular not found.")

    caller_id = int(current_user["sub"])
    caller_role = current_user.get("role")
    caller_dept = current_user.get("department_id")

    rec = db.scalar(
        select(CircularRecipientModel).where(
            CircularRecipientModel.circular_id == circular_id,
            CircularRecipientModel.user_id == caller_id,
        )
    )
    dept_ids = list(
        db.scalars(
            select(CircularDepartmentModel.department_id).where(
                CircularDepartmentModel.circular_id == circular_id
            )
        ).all()
    )

    is_admin = caller_role == Role.ADMIN.value
    is_dept_dean = (
        caller_role == Role.COORDINATOR.value
        and caller_dept is not None
        and int(caller_dept) in dept_ids
    )
    is_recipient = rec is not None and circular.status == "published"

    if not (is_admin or is_dept_dean or is_recipient):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "PERM_403", "message": "Forbidden / Circular not in your audience."},
        )

    if rec is not None and rec.read_at is None and circular.status == "published":
        rec.read_at = datetime.now(timezone.utc)
        db.commit()

    return _serialize_circular(
        db,
        circular,
        caller_read_at=rec.read_at if rec else None,
        include_revisions=True,
    )


@router.post("/{circular_id}/read", summary="Mark circular as read")
def mark_circular_read(
    circular_id: int,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    caller_id = int(current_user["sub"])
    rec = db.scalar(
        select(CircularRecipientModel).where(
            CircularRecipientModel.circular_id == circular_id,
            CircularRecipientModel.user_id == caller_id,
        )
    )
    if not rec:
        raise HTTPException(
            status_code=403,
            detail={"code": "PERM_403", "message": "Forbidden / Not a recipient of this circular."},
        )
    if rec.read_at is None:
        rec.read_at = datetime.now(timezone.utc)
        db.commit()
    return {"circular_id": circular_id, "read_at": rec.read_at.isoformat()}


@router.patch("/{circular_id}", summary="Edit a circular (creates revision and re-notifies once if published)")
def update_circular(
    circular_id: int,
    payload: CircularUpdateIn,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    circular = db.get(CircularModel, circular_id)
    if not circular:
        raise NotFoundError("Circular not found.")
    if circular.status == "withdrawn":
        raise HTTPException(status_code=422, detail="Withdrawn circulars cannot be edited.")

    dept_ids = list(
        db.scalars(
            select(CircularDepartmentModel.department_id).where(
                CircularDepartmentModel.circular_id == circular_id
            )
        ).all()
    )
    verify_access(
        current_user,
        Action.EDIT_CIRCULAR,
        {"target_department_ids": dept_ids, "is_all_departments": circular.is_all_departments},
    )

    caller_id = int(current_user["sub"])
    if payload.title is not None:
        circular.title = _strip_html(payload.title)
    if payload.body is not None:
        circular.body = _strip_html(payload.body)
    if payload.category is not None:
        if payload.category not in VALID_CATEGORIES:
            raise HTTPException(status_code=422, detail="Invalid circular category.")
        circular.category = payload.category
    if payload.priority is not None:
        if payload.priority not in VALID_PRIORITIES:
            raise HTTPException(status_code=422, detail="Invalid priority.")
        circular.priority = payload.priority
    if payload.effective_date is not None:
        circular.effective_date = payload.effective_date
    if payload.expires_at is not None:
        circular.expires_at = payload.expires_at
    if payload.links is not None:
        circular.links_json = json.dumps([lnk.model_dump() for lnk in payload.links])

    now = datetime.now(timezone.utc)
    if circular.status == "draft" and payload.publish_now:
        _check_daily_rate_limit(db, caller_id)
        circ_num, seq_num = _next_circular_number(db, circular.number_scope, circular.effective_date.year)
        circular.circular_number = circ_num
        circular.number_seq = seq_num
        circular.status = "published"
        circular.published_at = now
        circular.revision_count = 1
        recipient_ids = _resolve_recipient_ids(
            db,
            dept_ids,
            circular.recipient_type,
            circular.programme_filter,
            circular.batch_filter,
            circular.semester_id_filter,
        )
        for uid in recipient_ids:
            db.add(CircularRecipientModel(circular_id=circular.id, user_id=uid, delivered_at=now))
        db.add(
            CircularRevisionModel(
                circular_id=circular.id,
                revision_no=1,
                title=circular.title,
                body=circular.body,
                category=circular.category,
                priority=circular.priority,
                effective_date=circular.effective_date,
                expires_at=circular.expires_at,
                links_json=circular.links_json,
                edit_note="Initial publication",
                edited_by=caller_id,
                created_at=now,
            )
        )
        _dispatch_notifications(db, circular, recipient_ids, is_edit=False)
        db.add(
            AuditLogModel(
                entity="circular",
                entity_id=circular.id,
                action="circular_published",
                old_value=None,
                new_value=json.dumps({"circular_number": circ_num}),
                actor_id=caller_id,
                reason=f"Published circular {circ_num}",
            )
        )
    elif circular.status == "published":
        circular.revision_count = int(circular.revision_count or 1) + 1
        circular.updated_at = now
        db.add(
            CircularRevisionModel(
                circular_id=circular.id,
                revision_no=circular.revision_count,
                title=circular.title,
                body=circular.body,
                category=circular.category,
                priority=circular.priority,
                effective_date=circular.effective_date,
                expires_at=circular.expires_at,
                links_json=circular.links_json,
                edit_note=payload.edit_note or "Circular updated",
                edited_by=caller_id,
                created_at=now,
            )
        )
        recipient_ids = list(
            db.scalars(
                select(CircularRecipientModel.user_id).where(
                    CircularRecipientModel.circular_id == circular.id
                )
            ).all()
        )
        _dispatch_notifications(db, circular, recipient_ids, is_edit=True)
        db.add(
            AuditLogModel(
                entity="circular",
                entity_id=circular.id,
                action="circular_edited",
                old_value=None,
                new_value=json.dumps({
                    "circular_number": circular.circular_number,
                    "revision_no": circular.revision_count,
                }),
                actor_id=caller_id,
                reason=payload.edit_note or f"Edited circular {circular.circular_number}",
            )
        )

    db.commit()
    db.refresh(circular)
    return _serialize_circular(db, circular, include_revisions=True)


@router.post("/{circular_id}/withdraw", summary="Withdraw a published circular")
def withdraw_circular(
    circular_id: int,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    circular = db.get(CircularModel, circular_id)
    if not circular:
        raise NotFoundError("Circular not found.")

    dept_ids = list(
        db.scalars(
            select(CircularDepartmentModel.department_id).where(
                CircularDepartmentModel.circular_id == circular_id
            )
        ).all()
    )
    verify_access(
        current_user,
        Action.WITHDRAW_CIRCULAR,
        {"target_department_ids": dept_ids, "is_all_departments": circular.is_all_departments},
    )

    caller_id = int(current_user["sub"])
    now = datetime.now(timezone.utc)
    circular.status = "withdrawn"
    circular.withdrawn_at = now
    db.add(
        AuditLogModel(
            entity="circular",
            entity_id=circular.id,
            action="circular_withdrawn",
            old_value=None,
            new_value=json.dumps({"circular_number": circular.circular_number}),
            actor_id=caller_id,
            reason=f"Withdrew circular {circular.circular_number}",
        )
    )
    db.commit()
    db.refresh(circular)
    return _serialize_circular(db, circular, include_revisions=True)
