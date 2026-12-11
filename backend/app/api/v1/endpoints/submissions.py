"""
Submission API endpoints — AcadFlow.

Implements assignment submissions with:
- On-time vs late calculation based on assignment due_at and grace_hours
- Rejection after hard deadline (due_at + grace_hours)
- Deduplication key per assignment, student, and version
- Version tracking on resubmission
- Synchronous risk recalculation trigger
"""

import hashlib
import json
import mimetypes
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import Response
from pydantic import BaseModel, ConfigDict, Field, field_serializer
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import get_current_user_optional
from app.core.deps import can_access, get_db
from app.core.errors import ConflictError, NotFoundError
from app.core.storage import load_uploaded_file, save_uploaded_file
from app.models import AssignmentModel, StudentModel, SubmissionModel, UserModel
from app.services.risk_data import persist_risk_snapshot

router = APIRouter()
SUBMISSION_UPLOAD_DIR = Path("uploads/submissions")
ALLOWED_EXTENSIONS = {".pdf", ".zip", ".docx", ".doc", ".png", ".jpg", ".jpeg", ".txt"}


def _display_filename(file_key: Optional[str]) -> Optional[str]:
    if not file_key:
        return None
    name = Path(file_key).name
    # Strip 10-char hex uuid prefix if present (e.g. "a1b2c3d4e5_lab1.pdf" -> "lab1.pdf")
    if len(name) > 11 and name[10] == "_":
        prefix = name[:10]
        if all(c in "0123456789abcdef" for c in prefix.lower()):
            return name[11:]
    return name


def _load_notes(file_key: Optional[str]) -> Optional[str]:
    if not file_key:
        return None
    safe_name = Path(file_key).name
    notes_name = f"{safe_name}.notes.txt"
    raw = load_uploaded_file(f"submissions/{notes_name}", SUBMISSION_UPLOAD_DIR / notes_name)
    if raw:
        return raw.decode("utf-8", errors="replace")
    if safe_name.endswith("_notes.txt"):
        raw_self = load_uploaded_file(f"submissions/{safe_name}", SUBMISSION_UPLOAD_DIR / safe_name)
        if raw_self:
            return raw_self.decode("utf-8", errors="replace")
    return None


def _load_grade(submission_id: int) -> dict:
    grade_name = f"{submission_id}_grade.json"
    raw = load_uploaded_file(f"submissions/{grade_name}", SUBMISSION_UPLOAD_DIR / grade_name)
    if not raw:
        return {}
    try:
        return json.loads(raw.decode("utf-8"))
    except Exception:
        return {}


class SubmissionCreate(BaseModel):
    assignment_id: int
    student_id: Optional[int] = Field(
        None, description="Student ID (inferred from token if omitted)"
    )
    file_key: Optional[str] = Field(None, description="S3/Storage key of uploaded file")
    file_hash: Optional[str] = Field(None, description="SHA-256 hash of uploaded file")
    file_content: Optional[str] = Field(None, description="Text or content payload")


class SubmissionOut(BaseModel):
    id: int
    assignment_id: int
    student_id: int
    student_name: Optional[str] = None
    roll_no: Optional[str] = None
    version: int
    status: str
    submitted_at: Optional[datetime]
    file_key: Optional[str]
    file_name: Optional[str] = None
    file_url: Optional[str] = None
    has_file: bool = False
    notes: Optional[str] = None
    grade: Optional[str] = None
    feedback: Optional[str] = None
    graded_at: Optional[str] = None
    graded_by_name: Optional[str] = None
    file_hash: Optional[str]
    dedupe_key: str

    model_config = ConfigDict(from_attributes=True)

    @field_serializer("submitted_at")
    def serialize_submitted_at(self, value: Optional[datetime]) -> Optional[str]:
        if value is None:
            return None
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        else:
            value = value.astimezone(timezone.utc)
        return value.isoformat().replace("+00:00", "Z")


def _serialize_submission(
    sub: SubmissionModel,
    user_map: Optional[dict[int, UserModel]] = None,
    student_map: Optional[dict[int, StudentModel]] = None,
) -> SubmissionOut:
    out = SubmissionOut.model_validate(sub)
    if user_map and sub.student_id in user_map:
        out.student_name = user_map[sub.student_id].name
    if student_map and sub.student_id in student_map:
        out.roll_no = student_map[sub.student_id].roll_no
    out.file_name = _display_filename(sub.file_key)
    out.notes = _load_notes(sub.file_key)
    safe_name = Path(sub.file_key).name if sub.file_key else None
    is_real_file = bool(
        safe_name
        and not safe_name.endswith("_notes.txt")
        and (SUBMISSION_UPLOAD_DIR / safe_name).is_file()
    )
    out.has_file = is_real_file or bool(sub.file_key and not (safe_name or "").endswith("_notes.txt"))
    out.file_url = f"/api/v1/submissions/{sub.id}/file" if out.has_file else None
    grade_info = _load_grade(sub.id)
    if grade_info:
        out.grade = grade_info.get("grade")
        out.feedback = grade_info.get("feedback")
        out.graded_at = grade_info.get("graded_at")
        out.graded_by_name = grade_info.get("graded_by_name")
    return out


@router.post("/upload", summary="Upload assignment submission file (PDF/ZIP/DOCX/Image)")
async def upload_submission_file(
    file: UploadFile = File(...),
    current_user: Optional[dict] = Depends(get_current_user_optional),
):
    filename = file.filename or "submission.pdf"
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{ext}'. Allowed: PDF, ZIP, DOCX, PNG, JPG, TXT.",
        )

    raw = await file.read()
    if len(raw) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File must be 10 MB or smaller.")

    safe_base = "".join(ch if ch.isalnum() or ch in ("-", "_", ".") else "_" for ch in Path(filename).name)[:100]
    stored_name = f"{uuid.uuid4().hex[:10]}_{safe_base}"
    content_type = file.content_type or mimetypes.guess_type(filename)[0] or "application/octet-stream"
    save_uploaded_file(
        f"submissions/{stored_name}",
        raw,
        SUBMISSION_UPLOAD_DIR / stored_name,
        content_type=content_type,
    )
    file_hash = hashlib.sha256(raw).hexdigest()
    return {
        "file_key": stored_name,
        "filename": Path(filename).name,
        "file_hash": file_hash,
    }


@router.get("", response_model=List[SubmissionOut], summary="List submissions")
def list_submissions(
    assignment_id: Optional[int] = Query(None, description="Filter by assignment"),
    student_id: Optional[int] = Query(None, description="Filter by student"),
    db: Session = Depends(get_db),
    current_user: Optional[dict] = Depends(get_current_user_optional),
):
    query = select(SubmissionModel)
    if assignment_id is not None:
        query = query.where(SubmissionModel.assignment_id == assignment_id)

    # Students may only view their own submission history
    if current_user and current_user.get("role") == "student" and "sub" in current_user:
        query = query.where(SubmissionModel.student_id == int(current_user["sub"]))
    elif student_id is not None:
        query = query.where(SubmissionModel.student_id == student_id)

    query = query.order_by(SubmissionModel.submitted_at.desc(), SubmissionModel.id.desc())
    records = db.scalars(query).all()
    if not records:
        return []

    sids = list({r.student_id for r in records})
    user_map = {u.id: u for u in db.scalars(select(UserModel).where(UserModel.id.in_(sids))).all()}
    student_map = {s.user_id: s for s in db.scalars(select(StudentModel).where(StudentModel.user_id.in_(sids))).all()}
    return [_serialize_submission(r, user_map=user_map, student_map=student_map) for r in records]


@router.post(
    "",
    response_model=SubmissionOut,
    status_code=status.HTTP_201_CREATED,
    summary="Submit work for an assignment",
)
def create_submission(
    payload: SubmissionCreate,
    db: Session = Depends(get_db),
    current_user: Optional[dict] = Depends(get_current_user_optional),
):
    student_id = payload.student_id
    if student_id is None and current_user and "sub" in current_user:
        student_id = int(current_user["sub"])
    elif student_id is None:
        student_id = 1  # Default for testing

    can_access(
        user=current_user,
        action="submit_work",
        resource={"student_id": student_id, "assignment_id": payload.assignment_id},
    )

    has_file = bool(payload.file_key and payload.file_key.strip())
    has_content = bool(payload.file_content and payload.file_content.strip())
    if not has_file and not has_content:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Please attach a file or provide submission notes before submitting.",
        )

    assignment = db.get(AssignmentModel, payload.assignment_id)
    if not assignment:
        raise NotFoundError(f"Assignment {payload.assignment_id} not found")

    if not db.get(StudentModel, student_id):
        raise NotFoundError(f"Student {student_id} not found")

    now = datetime.now(timezone.utc)
    due = assignment.due_at
    if due.tzinfo is None:
        due = due.replace(tzinfo=timezone.utc)

    hard_deadline = due + timedelta(hours=assignment.grace_hours)

    if now > hard_deadline:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Hard deadline has passed. Grace window ended at {hard_deadline.isoformat()}.",
        )

    sub_status = "on_time" if now <= due else "late"

    file_hash = payload.file_hash
    if not file_hash and payload.file_content:
        file_hash = hashlib.sha256(payload.file_content.encode()).hexdigest()

    stored_file_key = payload.file_key
    if payload.file_content and payload.file_content.strip():
        notes_bytes = payload.file_content.strip().encode("utf-8")
        if stored_file_key:
            safe_name = Path(stored_file_key).name
            notes_name = f"{safe_name}.notes.txt"
        else:
            notes_name = f"{uuid.uuid4().hex[:10]}_notes.txt"
            stored_file_key = notes_name
        save_uploaded_file(
            f"submissions/{notes_name}",
            notes_bytes,
            SUBMISSION_UPLOAD_DIR / notes_name,
            content_type="text/plain; charset=utf-8",
        )

    # Guard against accidental duplicate resubmissions (double-click / retry within 3 seconds)
    latest_sub = db.scalar(
        select(SubmissionModel)
        .where(
            SubmissionModel.assignment_id == payload.assignment_id,
            SubmissionModel.student_id == student_id,
        )
        .order_by(SubmissionModel.version.desc(), SubmissionModel.id.desc())
        .limit(1)
    )
    if latest_sub and latest_sub.submitted_at is not None:
        latest_ts = latest_sub.submitted_at
        if latest_ts.tzinfo is None:
            latest_ts = latest_ts.replace(tzinfo=timezone.utc)
        if (
            (now - latest_ts).total_seconds() < 3.0
            and latest_sub.file_key == payload.file_key
            and latest_sub.file_hash == file_hash
        ):
            raise ConflictError(
                "Duplicate submission detected within 3 seconds. Please wait before resubmitting."
            )

    # Compute next version race-safely using MAX(version) + 1
    max_version = db.scalar(
        select(func.max(SubmissionModel.version)).where(
            SubmissionModel.assignment_id == payload.assignment_id,
            SubmissionModel.student_id == student_id,
        )
    )
    next_version = (max_version or 0) + 1

    dedupe_key = f"{payload.assignment_id}:{student_id}:{next_version}"

    sub = SubmissionModel(
        assignment_id=payload.assignment_id,
        student_id=student_id,
        version=next_version,
        status=sub_status,
        submitted_at=now,
        file_key=stored_file_key,
        file_hash=file_hash,
        dedupe_key=dedupe_key,
    )
    db.add(sub)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise ConflictError(f"Duplicate submission detected for key {dedupe_key}")
    db.refresh(sub)

    # Recalculate risk snapshot synchronously
    try:
        persist_risk_snapshot(db, student_id, assignment.course_id)
    except Exception:
        pass

    user_obj = db.get(UserModel, student_id)
    stu_obj = db.get(StudentModel, student_id)
    return _serialize_submission(
        sub,
        user_map={student_id: user_obj} if user_obj else None,
        student_map={student_id: stu_obj} if stu_obj else None,
    )


@router.get(
    "/{submission_id}/file",
    summary="View or download a student's submitted file",
)
def get_submission_file(
    submission_id: int,
    db: Session = Depends(get_db),
    current_user: Optional[dict] = Depends(get_current_user_optional),
):
    sub = db.get(SubmissionModel, submission_id)
    if not sub:
        raise NotFoundError(f"Submission {submission_id} not found")

    if current_user:
        role = current_user.get("role", "student")
        uid = int(current_user.get("sub", 0)) if "sub" in current_user else None
        if role == "student" and uid != sub.student_id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden")
        can_access(
            user=current_user,
            action="view_student_record",
            resource={"student_id": sub.student_id},
        )

    if not sub.file_key:
        raise HTTPException(status_code=404, detail="No file attached to this submission.")

    safe_name = Path(sub.file_key).name
    raw = load_uploaded_file(f"submissions/{safe_name}", SUBMISSION_UPLOAD_DIR / safe_name)
    if raw is None:
        raise HTTPException(
            status_code=404,
            detail="Submitted file not found on storage (this submission may only contain filename metadata).",
        )

    display_name = _display_filename(safe_name) or safe_name
    media_type = mimetypes.guess_type(display_name)[0] or "application/octet-stream"
    return Response(
        content=raw,
        media_type=media_type,
        headers={"Content-Disposition": f'inline; filename="{display_name}"'},
    )


@router.get(
    "/{submission_id}",
    response_model=SubmissionOut,
    summary="Get submission by ID",
)
def get_submission(
    submission_id: int,
    db: Session = Depends(get_db),
    current_user: Optional[dict] = Depends(get_current_user_optional),
):
    sub = db.get(SubmissionModel, submission_id)
    if not sub:
        raise NotFoundError(f"Submission {submission_id} not found")

    can_access(
        user=current_user,
        action="view_student_record",
        resource={"student_id": sub.student_id},
    )
    user_obj = db.get(UserModel, sub.student_id)
    stu_obj = db.get(StudentModel, sub.student_id)
    return _serialize_submission(
        sub,
        user_map={sub.student_id: user_obj} if user_obj else None,
        student_map={sub.student_id: stu_obj} if stu_obj else None,
    )


class ExcuseSubmissionRequest(BaseModel):
    reason: str


@router.post(
    "/{submission_id}/excuse",
    response_model=SubmissionOut,
    summary="Excuse an existing submission with audited reason",
)
def excuse_submission(
    submission_id: int,
    payload: ExcuseSubmissionRequest,
    db: Session = Depends(get_db),
    current_user: Optional[dict] = Depends(get_current_user_optional),
):
    if not payload.reason or not payload.reason.strip():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"code": "VALIDATION_ERROR", "message": "Excuse reason is required"},
        )
    sub = db.get(SubmissionModel, submission_id)
    if not sub:
        raise NotFoundError(f"Submission {submission_id} not found")

    old_status = sub.status
    sub.status = "excused"

    from app.models.audit import AuditLogModel

    actor_id = int(current_user["sub"]) if current_user and "sub" in current_user else 1
    audit = AuditLogModel(
        entity="submissions",
        entity_id=str(sub.id),
        action="excuse_submission",
        old_value=old_status,
        new_value=f"excused: {payload.reason.strip()}",
        actor_id=actor_id,
        created_at=datetime.now(timezone.utc),
    )
    db.add(audit)
    db.commit()
    db.refresh(sub)

    assignment = db.get(AssignmentModel, sub.assignment_id)
    if assignment:
        try:
            persist_risk_snapshot(db, sub.student_id, assignment.course_id)
        except Exception:
            pass

    return SubmissionOut.model_validate(sub)


@router.post(
    "/assignments/{assignment_id}/students/{student_id}/excuse",
    response_model=SubmissionOut,
    summary="Excuse an assignment for a student with audited reason",
)
def excuse_assignment_for_student(
    assignment_id: int,
    student_id: int,
    payload: ExcuseSubmissionRequest,
    db: Session = Depends(get_db),
    current_user: Optional[dict] = Depends(get_current_user_optional),
):
    if not payload.reason or not payload.reason.strip():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"code": "VALIDATION_ERROR", "message": "Excuse reason is required"},
        )
    assignment = db.get(AssignmentModel, assignment_id)
    if not assignment:
        raise NotFoundError(f"Assignment {assignment_id} not found")

    student = db.get(StudentModel, student_id)
    if not student:
        raise NotFoundError(f"Student {student_id} not found")

    sub = db.scalar(
        select(SubmissionModel)
        .where(
            SubmissionModel.assignment_id == assignment_id,
            SubmissionModel.student_id == student_id,
        )
        .order_by(SubmissionModel.version.desc())
    )

    from app.models.audit import AuditLogModel

    actor_id = int(current_user["sub"]) if current_user and "sub" in current_user else 1

    if sub:
        old_status = sub.status
        sub.status = "excused"
        db.add(
            AuditLogModel(
                entity="submissions",
                entity_id=str(sub.id),
                action="excuse_submission",
                old_value=old_status,
                new_value=f"excused: {payload.reason.strip()}",
                actor_id=actor_id,
                created_at=datetime.now(timezone.utc),
            )
        )
    else:
        dedupe = f"{assignment_id}:{student_id}:1"
        sub = SubmissionModel(
            assignment_id=assignment_id,
            student_id=student_id,
            version=1,
            status="excused",
            submitted_at=datetime.now(timezone.utc),
            dedupe_key=dedupe,
        )
        db.add(sub)
        db.flush()
        db.add(
            AuditLogModel(
                entity="submissions",
                entity_id=str(sub.id),
                action="excuse_submission",
                old_value="none",
                new_value=f"excused: {payload.reason.strip()}",
                actor_id=actor_id,
                created_at=datetime.now(timezone.utc),
            )
        )

    db.commit()
    db.refresh(sub)

    try:
        persist_risk_snapshot(db, student_id, assignment.course_id)
    except Exception:
        pass

    return SubmissionOut.model_validate(sub)


class GradeSubmissionRequest(BaseModel):
    grade: str = Field(..., min_length=1, max_length=50, description="Grade or marks (e.g. '92/100' or 'A')")
    feedback: Optional[str] = Field(None, max_length=1000, description="Optional feedback for student")


@router.post(
    "/{submission_id}/grade",
    response_model=SubmissionOut,
    summary="Grade a student submission and notify the student",
)
def grade_submission(
    submission_id: int,
    payload: GradeSubmissionRequest,
    db: Session = Depends(get_db),
    current_user: Optional[dict] = Depends(get_current_user_optional),
):
    if current_user and current_user.get("role") == "student":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Students cannot grade submissions.",
        )

    sub = db.get(SubmissionModel, submission_id)
    if not sub:
        raise NotFoundError(f"Submission {submission_id} not found")

    grade_val = payload.grade.strip()
    if not grade_val:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Grade cannot be empty.",
        )
    feedback_val = payload.feedback.strip() if payload.feedback and payload.feedback.strip() else None

    actor_id = int(current_user["sub"]) if current_user and "sub" in current_user else 1
    actor = db.get(UserModel, actor_id)
    actor_name = actor.name if actor else "Faculty"

    grade_payload = {
        "grade": grade_val,
        "feedback": feedback_val,
        "graded_by": actor_id,
        "graded_by_name": actor_name,
        "graded_at": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
    }
    grade_name = f"{sub.id}_grade.json"
    save_uploaded_file(
        f"submissions/{grade_name}",
        json.dumps(grade_payload).encode("utf-8"),
        SUBMISSION_UPLOAD_DIR / grade_name,
        content_type="application/json",
    )

    # Notify the student
    assignment = db.get(AssignmentModel, sub.assignment_id)
    if assignment:
        from app.services.notification_service import _upsert_notification

        msg = f"Your submission for '{assignment.title}' was graded: {grade_val}."
        if feedback_val:
            msg += f" Feedback: {feedback_val}"
        _upsert_notification(
            db,
            recipient_id=sub.student_id,
            title=f"Grade Posted — {assignment.title}",
            message=msg,
            kind="reminder",
            dedup_key=f"sub_grade_{sub.id}_{grade_val}",
            course_id=assignment.course_id,
            assignment_id=assignment.id,
        )
        db.commit()

    user_obj = db.get(UserModel, sub.student_id)
    stu_obj = db.get(StudentModel, sub.student_id)
    return _serialize_submission(
        sub,
        user_map={sub.student_id: user_obj} if user_obj else None,
        student_map={sub.student_id: stu_obj} if stu_obj else None,
    )

