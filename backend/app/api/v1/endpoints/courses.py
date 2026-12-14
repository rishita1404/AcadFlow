from datetime import date
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Query, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user_optional
from app.core.authorization import Action, verify_access
from app.core.deps import can_access, get_db
from app.core.errors import ConflictError, ForbiddenError, NotFoundError
from app.models import (
    CourseModel,
    CourseStaffModel,
    EnrolmentModel,
    StudentModel,
    UserModel,
)
from app.schemas.common import PaginatedResponse
from app.schemas.course import CourseCreate, CourseOut, CourseUpdate
from app.schemas.enrollment import EnrolmentBatchCreate, EnrolmentOut
from app.services.attendance_stats import (
    get_course_attendance_summary,
    get_courses_attendance_summary_batch,
)

router = APIRouter()


@router.get("", response_model=PaginatedResponse[CourseOut])
def list_courses(
    page: int = Query(1, ge=1, description="Page number"),
    page_size: int = Query(20, ge=1, le=100, description="Items per page (max 100)"),
    department_id: Optional[int] = Query(None, description="Filter by department ID"),
    code: Optional[str] = Query(None, description="Partial match filter by code"),
    sort: Optional[str] = Query(
        None,
        description="Sort field (prefix with - for desc, e.g. -total_classes)",
    ),
    db: Session = Depends(get_db),
    current_user: Optional[dict] = Depends(get_current_user_optional),
):
    can_access(user=current_user, action="list", resource="courses")

    query = select(CourseModel)

    if department_id is not None:
        if not hasattr(department_id, "default"):
            query = query.where(CourseModel.department_id == int(department_id))
    if code is not None:
        if not hasattr(code, "default"):
            query = query.where(CourseModel.code.ilike(f"%{code}%"))

    # Total count before pagination
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0

    # Sorting
    if sort:
        descending = sort.startswith("-")
        field_name = sort[1:] if descending else sort
        col = getattr(CourseModel, field_name, None)
        if col is not None:
            query = query.order_by(col.desc() if descending else col.asc())
    else:
        query = query.order_by(CourseModel.id.asc())

    # Pagination
    offset = (page - 1) * page_size
    items = db.scalars(query.offset(offset).limit(page_size)).all()

    summaries = get_courses_attendance_summary_batch(db, [item.id for item in items])
    out_items = []
    for item in items:
        c_out = CourseOut.model_validate(item)
        c_summary = summaries.get(item.id, {"enrolled": 0, "avg_attendance_pct": None})
        c_out.enrolled_count = c_summary["enrolled"]
        c_out.avg_attendance = c_summary["avg_attendance_pct"]
        out_items.append(c_out)

    return PaginatedResponse(
        items=out_items,
        total=total,
        page=page,
        page_size=page_size,
    )


@router.post("", response_model=CourseOut, status_code=status.HTTP_201_CREATED)
def create_course(
    payload: CourseCreate,
    db: Session = Depends(get_db),
    current_user: Optional[dict] = Depends(get_current_user_optional),
):
    can_access(user=current_user, action="create", resource="courses")

    # Check unique code
    existing = db.scalar(select(CourseModel).where(CourseModel.code == payload.code))
    if existing:
        raise ConflictError(f"Course with code '{payload.code}' already exists")

    course = CourseModel(**payload.model_dump())
    db.add(course)
    db.commit()
    db.refresh(course)
    return CourseOut.model_validate(course)


def get_needs_attention(
    course_id: Optional[int] = Query(None, description="Optional course filter"),
    db: Session = Depends(get_db),
    current_user: Optional[dict] = Depends(get_current_user_optional),
):
    """
    Returns students who missed 2 or more consecutive classes or dropped a risk band since last week.
    Central scope enforcement: students get 403, faculty can only access assigned courses.
    """
    verify_access(user=current_user, action=Action.VIEW_NEEDS_ATTENTION, resource=None)

    from app.services.attendance_stats import get_needs_attention_for_faculty
    return get_needs_attention_for_faculty(
        db=db,
        user=current_user or {},
        course_id=course_id,
    )


@router.get("/{course_id}", response_model=CourseOut)
def get_course(
    course_id: int,
    db: Session = Depends(get_db),
    current_user: Optional[dict] = Depends(get_current_user_optional),
):
    can_access(user=current_user, action="read", resource="courses")

    course = db.get(CourseModel, course_id)
    if not course:
        raise NotFoundError(f"Course with id {course_id} not found")
    c_out = CourseOut.model_validate(course)
    c_summary = get_course_attendance_summary(db, course_id)
    c_out.enrolled_count = c_summary["enrolled"]
    c_out.avg_attendance = c_summary["avg_attendance_pct"]
    students_query = (
        db.execute(
            select(StudentModel.user_id, StudentModel.roll_no, UserModel.name, UserModel.email)
            .join(EnrolmentModel, EnrolmentModel.student_id == StudentModel.user_id)
            .join(UserModel, UserModel.id == StudentModel.user_id)
            .where(EnrolmentModel.course_id == course_id)
            .order_by(StudentModel.roll_no)
        ).all()
    )
    c_out.students = [
        {"student_id": sid, "id": sid, "roll_no": rno, "name": name, "email": email}
        for sid, rno, name, email in students_query
    ]
    staff_query = (
        db.execute(
            select(UserModel.id, UserModel.name, UserModel.email, CourseStaffModel.role)
            .join(CourseStaffModel, CourseStaffModel.user_id == UserModel.id)
            .where(CourseStaffModel.course_id == course_id)
            .order_by(UserModel.name)
        ).all()
    )
    c_out.instructors = [
        {"id": uid, "name": name, "email": email, "role": role}
        for uid, name, email, role in staff_query
    ]
    return c_out


@router.patch("/{course_id}", response_model=CourseOut)
def update_course(
    course_id: int,
    payload: CourseUpdate,
    db: Session = Depends(get_db),
    current_user: Optional[dict] = Depends(get_current_user_optional),
):
    can_access(user=current_user, action="update", resource="courses")

    course = db.get(CourseModel, course_id)
    if not course:
        raise NotFoundError(f"Course with id {course_id} not found")

    update_data = payload.model_dump(exclude_unset=True)
    if "code" in update_data and update_data["code"] != course.code:
        existing = db.scalar(
            select(CourseModel).where(CourseModel.code == update_data["code"])
        )
        if existing:
            raise ConflictError(
                f"Course with code '{update_data['code']}' already exists"
            )

    for key, value in update_data.items():
        setattr(course, key, value)

    db.commit()
    db.refresh(course)
    return CourseOut.model_validate(course)


@router.delete("/{course_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_course(
    course_id: int,
    db: Session = Depends(get_db),
    current_user: Optional[dict] = Depends(get_current_user_optional),
):
    can_access(user=current_user, action="delete", resource="courses")

    course = db.get(CourseModel, course_id)
    if not course:
        raise NotFoundError(f"Course with id {course_id} not found")

    db.delete(course)
    db.commit()
    return None


@router.post(
    "/{course_id}/enrolments",
    response_model=List[EnrolmentOut],
    status_code=status.HTTP_201_CREATED,
)
def enrol_students(
    course_id: int,
    payload: EnrolmentBatchCreate,
    db: Session = Depends(get_db),
    current_user: Optional[dict] = Depends(get_current_user_optional),
):
    can_access(user=current_user, action="enrol", resource="courses")

    course = db.get(CourseModel, course_id)
    if not course:
        raise NotFoundError(f"Course with id {course_id} not found")

    student_ids = [item.student_id for item in payload.students]

    # Verify all students exist
    existing_students = db.scalars(
        select(StudentModel.user_id).where(StudentModel.user_id.in_(student_ids))
    ).all()
    missing_students = set(student_ids) - set(existing_students)
    if missing_students:
        raise NotFoundError(f"Students not found: {sorted(list(missing_students))}")

    # Check for duplicate enrolments
    existing_enrolments = db.scalars(
        select(EnrolmentModel.student_id).where(
            EnrolmentModel.course_id == course_id,
            EnrolmentModel.student_id.in_(student_ids),
        )
    ).all()
    if existing_enrolments:
        raise ConflictError(
            f"Students already enrolled in course {course_id}: {sorted(list(existing_enrolments))}"
        )

    # Insert enrolments
    created_records = []
    today = date.today()
    for item in payload.students:
        enrolment = EnrolmentModel(
            student_id=item.student_id,
            course_id=course_id,
            enrolled_on=item.enrolled_on or today,
        )
        db.add(enrolment)
        created_records.append(enrolment)

    db.commit()
    return [EnrolmentOut.model_validate(rec) for rec in created_records]


@router.post("/{course_id}/attendance/preview")
async def preview_attendance_upload(
    course_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: Optional[dict] = Depends(get_current_user_optional),
):
    """
    Step 2 of the 4-step upload wizard:
    Validates CSV or Excel file without persisting to database.
    Returns matched students, quarantined rows with reasons, diffs, and warnings.
    """
    verify_access(user=current_user, action=Action.UPLOAD_ATTENDANCE, resource=None)
    course = db.get(CourseModel, course_id)
    if not course:
        raise NotFoundError(f"Course {course_id} not found")

    from app.services.csv_ingest import ingest_attendance_file
    content = await file.read()
    filename = file.filename or "attendance.csv"
    actor_id = int(current_user["sub"]) if current_user and "sub" in current_user else 1

    try:
        result = ingest_attendance_file(
            db=db,
            file_bytes=content,
            filename=filename,
            course_id=course_id,
            marked_by_user_id=actor_id,
            dry_run=True,
        )
        from datetime import date as _date

        from app.models.leave import LeaveRequestModel
        from app.models.user import StudentModel
        from app.services.attendance_stats import (
            _leave_covers_session,
            derive_lecture_no_from_timetable,
        )

        leave_approved_count = 0
        enriched_diffs = []
        roll_nos = [d.get("roll_no") for d in (result.diffs or []) if d.get("roll_no")]
        stu_by_roll = {}
        if roll_nos:
            for st_row in db.scalars(select(StudentModel).where(StudentModel.roll_no.in_(roll_nos))).all():
                stu_by_roll[st_row.roll_no] = st_row.user_id

        stu_ids = list(set(stu_by_roll.values()))
        leaves_by_stu: dict[int, list] = {}
        if stu_ids:
            for lv in db.scalars(
                select(LeaveRequestModel).where(
                    LeaveRequestModel.student_id.in_(stu_ids),
                    LeaveRequestModel.status == "approved",
                )
            ).all():
                leaves_by_stu.setdefault(lv.student_id, []).append(lv)

        for d in (result.diffs or []):
            d_copy = dict(d)
            new_st = str(d_copy.get("new_status") or d_copy.get("status") or "").lower()
            d_copy["leave_type"] = None
            if new_st == "absent":
                sid = stu_by_roll.get(d_copy.get("roll_no"))
                date_str = d_copy.get("date")
                if sid and date_str:
                    try:
                        parsed_d = _date.fromisoformat(str(date_str))
                        lec_no = derive_lecture_no_from_timetable(db, course_id, parsed_d)
                        for lv in leaves_by_stu.get(sid, []):
                            if _leave_covers_session(lv, parsed_d, lec_no):
                                d_copy["leave_type"] = "DL approved" if lv.type == "duty" else "ML approved"
                                leave_approved_count += 1
                                break
                    except Exception:
                        pass
            enriched_diffs.append(d_copy)

        return {
            "preview": True,
            "course_id": course_id,
            "total_rows": result.total_rows,
            "valid_rows": result.processed,
            "quarantined_rows": len(result.errors),
            "sessions_to_create": result.sessions_created,
            "warnings": result.warnings,
            "warning_messages": result.warning_messages,
            "leave_approved_count": leave_approved_count,
            "errors": [
                {
                    "row": e.row_number,
                    "roll_no": e.roll_no,
                    "date": e.date_str,
                    "status": e.status_str,
                    "reason": e.reason,
                }
                for e in result.errors
            ],
            "diffs": enriched_diffs,
        }
    except ValueError as e:
        from fastapi import HTTPException
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"code": "VALIDATION_ERROR", "message": str(e)},
        )


@router.post("/{course_id}/attendance/undo", summary="Undo an attendance upload batch (faculty)")
def undo_attendance(
    course_id: int,
    batch_id: Optional[int] = Query(None, description="Optional batch ID to undo"),
    db: Session = Depends(get_db),
    current_user: Optional[dict] = Depends(get_current_user_optional),
):
    """
    Undo the latest or specified attendance upload batch for this course.
    Restores previous records, removes newly created ones, and cleans up empty sessions.
    """
    verify_access(user=current_user, action=Action.UNDO_ATTENDANCE, resource=None)

    course = db.get(CourseModel, course_id)
    if not course:
        raise NotFoundError(f"Course {course_id} not found")

    actor_id = int(current_user["sub"]) if current_user and "sub" in current_user else 1
    user_role = current_user.get("role") if current_user else None

    # Scope check: faculty must teach or be assigned to the course
    if user_role in ("faculty", "trainer"):
        from app.models.course import CourseStaffModel
        assigned = db.scalar(
            select(CourseStaffModel).where(
                CourseStaffModel.course_id == course_id,
                CourseStaffModel.user_id == actor_id,
            )
        ) is not None
        if not assigned:
            raise ForbiddenError("You are not assigned to instruct or undo attendance for this course.")

    from app.core.errors import ConflictError
    from app.services.csv_ingest import undo_attendance_upload
    try:
        return undo_attendance_upload(
            db=db,
            course_id=course_id,
            user_id=actor_id,
            batch_id=batch_id,
        )
    except ConflictError:
        raise
    except ValueError as exc:
        from fastapi import HTTPException
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "UNDO_FAILED", "message": str(exc)},
        )


@router.get("/{course_id}/needs-attention", summary="Students needing attention this week for a specific course (faculty)")
def get_course_needs_attention(
    course_id: int,
    db: Session = Depends(get_db),
    current_user: Optional[dict] = Depends(get_current_user_optional),
):
    """
    Returns students needing attention this week for this specific course.
    """
    verify_access(user=current_user, action=Action.VIEW_NEEDS_ATTENTION, resource=None)

    from app.services.attendance_stats import get_needs_attention_for_faculty
    return get_needs_attention_for_faculty(
        db=db,
        user=current_user or {},
        course_id=course_id,
    )


faculty_router = APIRouter()
faculty_router.add_api_route(
    "/needs-attention",
    get_needs_attention,
    methods=["GET"],
    summary="Students needing attention this week across courses (faculty alias)",
)




