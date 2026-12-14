"""
Leave Requests API Endpoints — AcadFlow Phase 2.

Handles student leave submissions, mentor/dean inbox, decision logic with
neutral attendance excusal, worker recompute, and audit logging.
"""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import FileResponse, Response
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.audit import AuditAction, audit_logger
from app.core.authorization import (
    Action,
    check_can_decide_leave,
    check_is_course_instructor,
    check_is_dean,
    check_is_mentor,
    verify_access,
)
from app.core.deps import get_db
from app.core.errors import NotFoundError
from app.core.permissions import Role
from app.core.storage import load_uploaded_file, save_uploaded_file
from app.models import (
    CourseStaffModel,
    DeanAssignmentModel,
    EnrolmentModel,
    MentorAssignmentModel,
    StudentModel,
    UserModel,
)
from app.models.leave import LeaveRequestModel
from app.schemas.leave import (
    LeaveRequestCreate,
    LeaveRequestDecision,
    LeaveRequestOut,
)
from app.services.notification_service import _upsert_notification
from app.services.risk_data import persist_risk_snapshot

router = APIRouter()


async def _invalidate_dashboard_cache(student_id: int):
    try:
        from app.db.redis import redis_client

        if redis_client:
            await redis_client.delete(f"dashboard:{student_id}")
            await redis_client.delete(f"attendance:{student_id}")
            await redis_client.delete(f"risk:{student_id}")
    except Exception:
        pass


def _parse_lecture_nos_raw(raw_val) -> Optional[List[int]]:
    if raw_val is None or raw_val == "":
        return None
    if isinstance(raw_val, list):
        return sorted({int(x) for x in raw_val if str(x).strip().isdigit() and int(x) >= 1})
    import json
    try:
        parsed = json.loads(str(raw_val))
        if isinstance(parsed, list):
            return sorted({int(x) for x in parsed if str(x).strip().isdigit() and int(x) >= 1})
    except Exception:
        pass
    parts = [p.strip() for p in str(raw_val).split(",") if p.strip().isdigit()]
    return sorted({int(p) for p in parts if int(p) >= 1}) or None


LEAVE_UPLOAD_DIR = Path("uploads/leave")


def _find_leave_document(leave_id: int) -> Optional[Path]:
    if not LEAVE_UPLOAD_DIR.exists():
        return None
    matches = sorted(LEAVE_UPLOAD_DIR.glob(f"leave_{leave_id}_*"))
    return matches[0] if matches else None


def _extract_doc_name_from_reason(reason: Optional[str]) -> Optional[str]:
    text = reason or ""
    if "Medical document:" in text:
        return text.split("Medical document:", 1)[1].strip() or "medical_document.pdf"
    return None


def _build_demo_medical_pdf(leave_req: LeaveRequestModel, student_name: str, roll_no: str, doc_name: str) -> bytes:
    lines = [
        "AcadFlow Medical Leave Record (Demo)",
        f"Document: {doc_name}",
        f"Student: {student_name} ({roll_no})",
        f"Dates: {leave_req.date_from} to {leave_req.date_to}",
        f"Reason: {leave_req.reason}",
        f"Status: {leave_req.status}",
    ]
    escaped = [ln.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)") for ln in lines]
    text_ops = ["BT", "/F1 12 Tf", "50 750 Td", "18 TL"]
    for i, ln in enumerate(escaped):
        text_ops.append(f"({ln}) Tj" if i == 0 else f"T* ({ln}) Tj")
    text_ops.append("ET")
    stream = "\n".join(text_ops).encode("latin-1", errors="replace")
    objs = [
        b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
        b"2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
        b"3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
        f"4 0 obj\n<< /Length {len(stream)} >>\nstream\n".encode("ascii") + stream + b"\nendstream\nendobj\n",
        b"5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    ]
    out = bytearray(b"%PDF-1.4\n")
    offsets = []
    for obj in objs:
        offsets.append(len(out))
        out.extend(obj)
    xref_pos = len(out)
    out.extend(f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode("ascii"))
    for off in offsets:
        out.extend(f"{off:010d} 00000 n \n".encode("ascii"))
    out.extend(f"trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("ascii"))
    return bytes(out)


def _enrich_leave_out(db: Session, row: LeaveRequestModel) -> LeaveRequestOut:
    return _enrich_leave_out_batch(db, [row])[0]


def _enrich_leave_out_batch(
    db: Session, rows: List[LeaveRequestModel]
) -> List[LeaveRequestOut]:
    if not rows:
        return []

    student_ids = {r.student_id for r in rows}
    user_ids = set(student_ids) | {r.decided_by for r in rows if r.decided_by}

    users_map = {
        u.id: u
        for u in db.scalars(select(UserModel).where(UserModel.id.in_(user_ids))).all()
    }
    students_map = {
        s.user_id: s
        for s in db.scalars(select(StudentModel).where(StudentModel.user_id.in_(student_ids))).all()
    }

    out: List[LeaveRequestOut] = []
    for row in rows:
        student_user = users_map.get(row.student_id)
        student_rec = students_map.get(row.student_id)
        decided_by_user = users_map.get(row.decided_by) if row.decided_by else None
        doc_path = _find_leave_document(row.id)
        doc_name = doc_path.name.split("_", 2)[-1] if doc_path else _extract_doc_name_from_reason(row.reason)
        has_doc = bool(doc_path or (row.type == "medical" and doc_name))

        out.append(
            LeaveRequestOut(
                id=row.id,
                student_id=row.student_id,
                student_name=student_user.name if student_user else None,
                student_roll_no=student_rec.roll_no if student_rec else None,
                type=row.type,
                mode=getattr(row, "mode", None) or "full_day",
                date_from=row.date_from,
                date_to=row.date_to,
                lecture_nos=_parse_lecture_nos_raw(getattr(row, "lecture_nos", None)),
                reason=row.reason,
                status=row.status,
                decided_by=row.decided_by,
                decided_by_name=decided_by_user.name if decided_by_user else None,
                decided_at=row.decided_at,
                decision_note=row.decision_note,
                document_url=f"/api/v1/leave/{row.id}/document" if has_doc else None,
                document_name=doc_name,
                created_at=row.created_at,
            )
        )
    return out


def _build_leave_reason(payload: LeaveRequestCreate, medical_filename: Optional[str] = None) -> str:
    if payload.type == "duty":
        parts = []
        if payload.event_name and payload.event_name.strip():
            parts.append(payload.event_name.strip())
        if payload.club_org and payload.club_org.strip():
            parts.append(payload.club_org.strip())
        if payload.duty_detail and payload.duty_detail.strip():
            parts.append(f"Duty: {payload.duty_detail.strip()}")
        if payload.reason and payload.reason.strip():
            parts.append(payload.reason.strip())
        return " — ".join(parts) if parts else "Duty / event leave"
    if payload.reason and payload.reason.strip():
        return payload.reason.strip()
    if medical_filename:
        return f"Medical document: {medical_filename}"
    return "Medical leave"


async def _create_leave_request(
    payload: LeaveRequestCreate,
    db: Session,
    current_user: dict,
    medical_filename: Optional[str] = None,
    medical_bytes: Optional[bytes] = None,
) -> LeaveRequestOut:
    user_id = int(current_user["sub"]) if "sub" in current_user else current_user.get("id")

    # Scope check: students can only submit for themselves
    verify_access(current_user, Action.SUBMIT_LEAVE, {"student_id": user_id})

    date_to = payload.date_to or payload.date_from
    if payload.mode == "lectures":
        if not payload.lecture_nos:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail={"code": "LECTURES_REQUIRED", "message": "Select at least one lecture for lectures mode."},
            )
        date_to = payload.date_from

    if payload.date_from > date_to:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "INVALID_DATE_RANGE", "message": "date_from cannot be after date_to"},
        )

    import json
    lec_json = json.dumps(sorted(set(payload.lecture_nos))) if (payload.mode == "lectures" and payload.lecture_nos) else None

    leave_req = LeaveRequestModel(
        student_id=user_id,
        type=payload.type,
        mode=payload.mode,
        date_from=payload.date_from,
        date_to=date_to,
        lecture_nos=lec_json,
        reason=_build_leave_reason(payload, medical_filename=medical_filename),
        status="pending",
        created_at=datetime.now(timezone.utc),
    )
    db.add(leave_req)
    db.commit()
    db.refresh(leave_req)

    if medical_bytes and medical_filename:
        safe_name = Path(medical_filename).name.replace(" ", "_")[:80] or "medical_doc.pdf"
        stored_name = f"leave_{leave_req.id}_{safe_name}"
        save_uploaded_file(f"leave/{stored_name}", medical_bytes, LEAVE_UPLOAD_DIR / stored_name)

    # Notify approver (assigned mentor, or fallback dean of student's department)
    student_user = db.get(UserModel, user_id)
    student_name = student_user.name if student_user else f"Student #{user_id}"
    mentor_ids = list(
        db.scalars(
            select(MentorAssignmentModel.mentor_id).where(
                MentorAssignmentModel.student_id == user_id
            )
        ).all()
    )
    approver_ids: list[int] = []
    if mentor_ids:
        approver_ids = [int(mid) for mid in mentor_ids]
    elif student_user and student_user.department_id:
        approver_ids = list(
            db.scalars(
                select(DeanAssignmentModel.user_id).where(
                    DeanAssignmentModel.department_id == student_user.department_id
                )
            ).all()
        )
    for app_id in approver_ids:
        _upsert_notification(
            db,
            recipient_id=app_id,
            title="New Leave Request Submitted",
            message=f"{student_name} submitted a {leave_req.type} leave request ({leave_req.date_from} to {leave_req.date_to}).",
            kind="reminder",
            dedup_key=f"leave_submit_{leave_req.id}_{app_id}",
        )
    if approver_ids:
        db.commit()

    return _enrich_leave_out(db, leave_req)


@router.post("/requests", response_model=LeaveRequestOut, status_code=status.HTTP_201_CREATED, summary="Submit a leave request")
async def submit_leave_request(
    request: Request,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    content_type = request.headers.get("content-type", "")
    medical_filename: Optional[str] = None
    medical_bytes: Optional[bytes] = None

    if "multipart/form-data" in content_type or "application/x-www-form-urlencoded" in content_type:
        form = await request.form()
        medical_file = form.get("medical_file")
        if medical_file is not None and hasattr(medical_file, "filename") and medical_file.filename:
            medical_filename = medical_file.filename
            if hasattr(medical_file, "read"):
                medical_bytes = await medical_file.read()
        raw = {
            "type": form.get("type"),
            "mode": form.get("mode") or "full_day",
            "date_from": form.get("date_from"),
            "date_to": form.get("date_to") or form.get("date_from"),
            "lecture_nos": _parse_lecture_nos_raw(form.get("lecture_nos")),
            "reason": form.get("reason") or None,
            "event_name": form.get("event_name") or None,
            "club_org": form.get("club_org") or None,
            "duty_detail": form.get("duty_detail") or None,
        }
    else:
        try:
            raw = await request.json()
        except Exception:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail={"code": "INVALID_JSON", "message": "Invalid JSON request body."},
            )

    try:
        payload = LeaveRequestCreate.model_validate(raw)
    except ValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=exc.errors(),
        )

    return await _create_leave_request(
        payload=payload,
        db=db,
        current_user=current_user,
        medical_filename=medical_filename,
        medical_bytes=medical_bytes,
    )


@router.get("/{leave_id}/document", summary="View or download submitted medical document")
async def get_leave_document(
    leave_id: int,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    leave_req = db.get(LeaveRequestModel, leave_id)
    if not leave_req:
        raise NotFoundError("Leave request not found")

    user_id = int(current_user["sub"])
    role = current_user.get("role", "student")
    if role == "student" and leave_req.student_id != user_id:
        raise HTTPException(status_code=403, detail="Not authorized to view this document")

    doc_path = _find_leave_document(leave_id)
    if doc_path and doc_path.is_file():
        display_name = doc_path.name.split("_", 2)[-1]
        return FileResponse(path=doc_path, filename=display_name)

    doc_name = _extract_doc_name_from_reason(leave_req.reason)
    if doc_name:
        safe_doc = Path(doc_name).name.replace(" ", "_")[:80] or "medical_doc.pdf"
        stored_name = f"leave_{leave_req.id}_{safe_doc}"
        remote_bytes = load_uploaded_file(f"leave/{stored_name}", LEAVE_UPLOAD_DIR / stored_name)
        if remote_bytes is not None:
            ext = Path(safe_doc).suffix.lower()
            media = "application/pdf" if ext == ".pdf" else "image/png" if ext == ".png" else "image/jpeg" if ext in (".jpg", ".jpeg") else "application/octet-stream"
            return Response(
                content=remote_bytes,
                media_type=media,
                headers={"Content-Disposition": f'inline; filename="{safe_doc}"'},
            )
    if leave_req.type == "medical" and doc_name:
        student_user = db.get(UserModel, leave_req.student_id)
        student_rec = db.get(StudentModel, leave_req.student_id)
        pdf_bytes = _build_demo_medical_pdf(
            leave_req,
            student_user.name if student_user else f"Student #{leave_req.student_id}",
            student_rec.roll_no if student_rec else "N/A",
            doc_name,
        )
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={"Content-Disposition": f'inline; filename="{doc_name}"'},
        )

    raise HTTPException(status_code=404, detail="No medical document file uploaded for this request.")


@router.get("/my-requests", response_model=List[LeaveRequestOut], summary="List own leave requests")
async def get_my_leave_requests(
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    user_id = int(current_user["sub"]) if "sub" in current_user else current_user.get("id")
    verify_access(current_user, Action.VIEW_LEAVE, {"student_id": user_id})

    rows = db.scalars(
        select(LeaveRequestModel)
        .where(LeaveRequestModel.student_id == user_id)
        .order_by(LeaveRequestModel.created_at.desc())
    ).all()

    return _enrich_leave_out_batch(db, list(rows))


@router.get("/inbox", response_model=List[LeaveRequestOut], summary="List leave requests for mentor/dean inbox")
async def get_leave_inbox(
    status_filter: Optional[str] = Query(None, pattern="^(pending|approved|rejected)$"),
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    user_id = int(current_user["sub"]) if "sub" in current_user else current_user.get("id")
    user_role = current_user.get("role", "")

    # Role capability check
    verify_access(current_user, Action.VIEW_LEAVE)

    query = select(LeaveRequestModel)
    if status_filter:
        query = query.where(LeaveRequestModel.status == status_filter)

    if user_role == Role.ADMIN.value:
        rows = db.scalars(query.order_by(LeaveRequestModel.created_at.desc())).all()
        return _enrich_leave_out_batch(db, list(rows))

    # For mentor: find students assigned to this mentor
    assigned_student_ids = db.scalars(
        select(MentorAssignmentModel.student_id).where(MentorAssignmentModel.mentor_id == user_id)
    ).all()

    # For instructor: find students enrolled in courses taught by this faculty
    instructor_student_ids = db.scalars(
        select(EnrolmentModel.student_id)
        .join(CourseStaffModel, CourseStaffModel.course_id == EnrolmentModel.course_id)
        .where(CourseStaffModel.user_id == user_id)
    ).all()

    # For dean: all students in dean's department
    dean_student_ids = []
    current_db_user = db.get(UserModel, user_id)
    dept_id = current_db_user.department_id if current_db_user else None

    if dept_id and check_is_dean(db, user_id, dept_id):
        dean_student_ids = db.scalars(
            select(UserModel.id).where(
                UserModel.department_id == dept_id,
                UserModel.role == Role.STUDENT.value,
            )
        ).all()

    visible_student_ids = set(assigned_student_ids) | set(instructor_student_ids) | set(dean_student_ids)
    if not visible_student_ids:
        return []

    rows = db.scalars(
        query.where(LeaveRequestModel.student_id.in_(visible_student_ids))
        .order_by(LeaveRequestModel.created_at.desc())
    ).all()

    return _enrich_leave_out_batch(db, list(rows))


@router.get("/requests/{request_id}", response_model=LeaveRequestOut, summary="Get leave request detail")
async def get_leave_request_detail(
    request_id: int,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    user_id = int(current_user["sub"]) if "sub" in current_user else current_user.get("id")
    user_role = current_user.get("role", "")

    req = db.get(LeaveRequestModel, request_id)
    if not req:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "NOT_FOUND", "message": "Leave request not found"},
        )

    # Visibility check: student self, assigned mentor, affected course instructor, dean of dept, or admin
    is_owner = (user_id == req.student_id)
    is_mentor = check_is_mentor(db, user_id, req.student_id)
    is_instructor = check_is_course_instructor(db, user_id, req.student_id)
    student_user = db.get(UserModel, req.student_id)
    is_dean = check_is_dean(db, user_id, student_user.department_id) if student_user and student_user.department_id else False

    is_authorized = is_owner or is_mentor or is_instructor or is_dean or (user_role == Role.ADMIN.value)
    verify_access(current_user, Action.VIEW_LEAVE, {"is_authorized_viewer": is_authorized, "student_id": req.student_id})

    # If dean views record, record audit log per requirement
    if is_dean and not is_owner and not is_mentor and user_role != Role.ADMIN.value:
        await audit_logger.log_event(
            actor_id=user_id,
            actor_role=user_role,
            action=AuditAction.DEAN_RECORD_VIEW,
            resource_type="leave_request",
            resource_id=req.id,
            metadata={"student_id": req.student_id, "view": "leave_detail"},
        )

    return _enrich_leave_out(db, req)


@router.post("/requests/{request_id}/decide", response_model=LeaveRequestOut, summary="Approve or reject a leave request")
async def decide_leave_request(
    request_id: int,
    payload: LeaveRequestDecision,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    user_id = int(current_user["sub"]) if "sub" in current_user else current_user.get("id")
    user_role = current_user.get("role", "")

    req = db.get(LeaveRequestModel, request_id)
    if not req:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "NOT_FOUND", "message": "Leave request not found"},
        )

    # Approver check: student's mentor; if student has no mentor, the dean of student's department.
    # Anyone else gets 403!
    is_authorized_approver = check_can_decide_leave(db, user_id, user_role, req.student_id)
    verify_access(
        current_user,
        Action.DECIDE_LEAVE,
        {"is_authorized_approver": is_authorized_approver},
    )

    req.status = payload.status
    req.decided_by = user_id
    req.decided_at = datetime.now(timezone.utc)
    req.decision_note = payload.decision_note.strip() if payload.decision_note else None

    db.commit()
    db.refresh(req)

    # Audit logging for decision
    audit_action = AuditAction.LEAVE_APPROVAL if payload.status == "approved" else AuditAction.LEAVE_REJECTION
    await audit_logger.log_event(
        actor_id=user_id,
        actor_role=user_role,
        action=audit_action,
        resource_type="leave_request",
        resource_id=req.id,
        outcome="SUCCESS",
        metadata={
            "student_id": req.student_id,
            "type": req.type,
            "status": req.status,
            "decision_note": req.decision_note,
        },
    )

    # Recompute risk snapshot for each enrolled course and invalidate caches on both approve & reject
    enrolled_courses = db.scalars(
        select(EnrolmentModel.course_id).where(EnrolmentModel.student_id == req.student_id)
    ).all()
    for cid in enrolled_courses:
        try:
            persist_risk_snapshot(db, req.student_id, cid)
        except Exception as exc:
            import logging
            logging.getLogger("acadflow.leave").warning("Risk recompute failed after leave decision: %s", exc)

    await _invalidate_dashboard_cache(req.student_id)

    if payload.status == "approved":
        _upsert_notification(
            db,
            recipient_id=req.student_id,
            title="Leave Request Approved",
            message=f"Your {req.type} leave from {req.date_from} to {req.date_to} has been approved.",
            kind="info",
            dedup_key=f"leave_appr_{req.id}",
        )
    else:
        _upsert_notification(
            db,
            recipient_id=req.student_id,
            title="Leave Request Rejected",
            message=f"Your {req.type} leave was rejected: {req.decision_note or 'No reason provided.'}",
            kind="warning",
            dedup_key=f"leave_rej_{req.id}",
        )
    db.commit()

    return _enrich_leave_out(db, req)
