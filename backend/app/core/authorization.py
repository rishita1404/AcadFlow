"""
Central Authorization & Role-Based Access Control (RBAC) Module for AcadFlow.

Evaluates both role-based capabilities and fine-grained resource scope:
can_access(user, action, resource) -> bool
"""

from enum import Enum
from typing import Any, Callable, Dict, Optional, Set

from fastapi import Depends, HTTPException, status

from app.core.permissions import Role


class Action(str, Enum):
    # Student actions
    VIEW_OWN_DASHBOARD = "view_own_dashboard"
    VIEW_STUDENT_RECORD = "view_student_record"
    SUBMIT_WORK = "submit_work"
    VIEW_OWN_RISK = "view_own_risk"

    # Faculty / Trainer actions
    VIEW_COURSE = "view_course"
    EDIT_COURSE = "edit_course"
    UPLOAD_ATTENDANCE = "upload_attendance"
    EDIT_ATTENDANCE = "edit_attendance"
    CREATE_ASSIGNMENT = "create_assignment"
    GRADE_SUBMISSION = "grade_submission"

    # Mentor actions
    VIEW_MENTEE_RECORDS = "view_mentee_records"
    VIEW_MENTEE_RISK = "view_mentee_risk"

    # Coordinator actions
    VIEW_DEPARTMENT_SUMMARY = "view_department_summary"
    VIEW_COORDINATOR_RECORD = "view_coordinator_record"
    TIMETABLE_WRITE = "timetable:write"

    # Admin actions
    ADMIN_MANAGE = "admin_manage"

    # Leave & Condonation actions (Phase 2)
    SUBMIT_LEAVE = "submit_leave"
    VIEW_LEAVE = "view_leave"
    DECIDE_LEAVE = "decide_leave"
    RECOMMEND_CONDONATION = "recommend_condonation"
    VIEW_CONDONATION = "view_condonation"
    DECIDE_CONDONATION = "decide_condonation"

    # Intervention actions (Phase 3)
    CREATE_INTERVENTION = "create_intervention"
    VIEW_INTERVENTIONS = "view_interventions"
    UPDATE_INTERVENTION = "update_intervention"

    # Dean & Department Trends actions (Phase 4)
    VIEW_DEPARTMENT_TRENDS = "view_department_trends"
    EXPORT_DEPARTMENT_TRENDS = "export_department_trends"
    VIEW_MENTOR_LOAD = "view_mentor_load"

    # Needs Attention & Upload Undo actions (Phase 5)
    VIEW_NEEDS_ATTENTION = "view_needs_attention"
    UNDO_ATTENDANCE = "undo_attendance"

    # Notice actions (Part A)
    VIEW_NOTICES = "view_notices"
    PUBLISH_NOTICE = "publish_notice"
    MANAGE_NOTICES = "manage_notices"

    # Official Circular actions
    PUBLISH_CIRCULAR = "publish_circular"
    EDIT_CIRCULAR = "edit_circular"
    WITHDRAW_CIRCULAR = "withdraw_circular"
    VIEW_CIRCULAR_REGISTER = "view_circular_register"


# Base role capabilities mapping (Role -> Allowed Actions)
ROLE_CAPABILITIES: Dict[str, Set[Action]] = {
    Role.STUDENT.value: {3,
        Action.VIEW_OWN_DASHBOARD,
        Action.VIEW_STUDENT_RECORD,
        Action.SUBMIT_WORK,
        Action.VIEW_OWN_RISK,
        Action.SUBMIT_LEAVE,
        Action.VIEW_LEAVE,
        Action.VIEW_CONDONATION,
        Action.VIEW_NOTICES,
        # Note: Students CANNOT see interventions
    },
    Role.FACULTY.value: {
        Action.VIEW_COURSE,
        Action.EDIT_COURSE,
        Action.UPLOAD_ATTENDANCE,
        Action.EDIT_ATTENDANCE,
        Action.CREATE_ASSIGNMENT,
        Action.GRADE_SUBMISSION,
        Action.VIEW_STUDENT_RECORD,
        Action.VIEW_LEAVE,
        Action.DECIDE_LEAVE,
        Action.RECOMMEND_CONDONATION,
        Action.VIEW_CONDONATION,
        Action.DECIDE_CONDONATION,
        Action.CREATE_INTERVENTION,
        Action.VIEW_INTERVENTIONS,
        Action.UPDATE_INTERVENTION,
        Action.VIEW_DEPARTMENT_TRENDS,
        Action.EXPORT_DEPARTMENT_TRENDS,
        Action.VIEW_MENTOR_LOAD,
        Action.VIEW_NEEDS_ATTENTION,
        Action.UNDO_ATTENDANCE,
        Action.VIEW_NOTICES,
        Action.PUBLISH_NOTICE,
        Action.MANAGE_NOTICES,
    },
    Role.TRAINER.value: {
        Action.VIEW_COURSE,
        Action.EDIT_COURSE,
        Action.UPLOAD_ATTENDANCE,
        Action.EDIT_ATTENDANCE,
        Action.CREATE_ASSIGNMENT,
        Action.GRADE_SUBMISSION,
        Action.VIEW_STUDENT_RECORD,
        Action.VIEW_LEAVE,
        Action.RECOMMEND_CONDONATION,
        Action.VIEW_CONDONATION,
        Action.CREATE_INTERVENTION,
        Action.VIEW_INTERVENTIONS,
        Action.UPDATE_INTERVENTION,
        Action.VIEW_NEEDS_ATTENTION,
        Action.UNDO_ATTENDANCE,
        Action.VIEW_NOTICES,
        Action.PUBLISH_NOTICE,
    },
    Role.MENTOR.value: {
        Action.VIEW_COURSE,
        Action.VIEW_MENTEE_RECORDS,
        Action.VIEW_MENTEE_RISK,
        Action.VIEW_STUDENT_RECORD,
        Action.VIEW_LEAVE,
        Action.DECIDE_LEAVE,
        Action.RECOMMEND_CONDONATION,
        Action.VIEW_CONDONATION,
        Action.CREATE_INTERVENTION,
        Action.VIEW_INTERVENTIONS,
        Action.UPDATE_INTERVENTION,
        Action.VIEW_NEEDS_ATTENTION,
        Action.VIEW_NOTICES,
        Action.PUBLISH_NOTICE,
    },
    Role.COORDINATOR.value: {
        Action.VIEW_COURSE,
        Action.VIEW_DEPARTMENT_SUMMARY,
        Action.VIEW_COORDINATOR_RECORD,
        Action.VIEW_STUDENT_RECORD,
        Action.TIMETABLE_WRITE,
        Action.VIEW_LEAVE,
        Action.DECIDE_LEAVE,
        Action.RECOMMEND_CONDONATION,
        Action.VIEW_CONDONATION,
        Action.DECIDE_CONDONATION,
        Action.VIEW_INTERVENTIONS,  # Dean has read-only access to interventions
        Action.VIEW_DEPARTMENT_TRENDS,
        Action.EXPORT_DEPARTMENT_TRENDS,
        Action.VIEW_MENTOR_LOAD,
        Action.VIEW_NEEDS_ATTENTION,
        Action.UNDO_ATTENDANCE,
        Action.VIEW_NOTICES,
        Action.PUBLISH_NOTICE,
        Action.MANAGE_NOTICES,
        Action.PUBLISH_CIRCULAR,
        Action.EDIT_CIRCULAR,
        Action.WITHDRAW_CIRCULAR,
        Action.VIEW_CIRCULAR_REGISTER,
    },
    Role.ADMIN.value: set(Action),  # Admin has full capabilities across all actions
}

COORDINATOR_APPROVED_FIELDS = {
    "student_id",
    "name",
    "roll_no",
    "batch",
    "email",
    "department_id",
    "attendance_percentage",
    "buffer_classes",
    "risk_level",
    "risk_score",
    "enrolled_courses",
}


def _get_val(obj: Any, key: str, default: Any = None) -> Any:
    """Safely extract value whether obj is a dict or an object."""
    if obj is None:
        return default
    if isinstance(obj, dict):
        return obj.get(key, default)
    return getattr(obj, key, default)


def can_access(user: Any, action: Action | str, resource: Any = None) -> bool:
    """
    Central authorization decision engine.

    Checks:
    1. Valid authenticated user and action capability for the role.
    2. Specific resource ownership and scope bounds.
    """
    if not user:
        return False

    # Extract role from trusted principal
    user_role = _get_val(user, "role")
    if not user_role:
        return False

    # Admin bypass for operational emergency and system configuration
    if user_role == Role.ADMIN.value:
        return True

    # Normalize action with friendly alias mapping
    ACTION_ALIASES = {
        "mark": Action.UPLOAD_ATTENDANCE,
        "upload_attendance": Action.UPLOAD_ATTENDANCE,
        "create": Action.UPLOAD_ATTENDANCE,
        "edit": Action.EDIT_ATTENDANCE,
        "read": Action.VIEW_COURSE,
        "list": Action.VIEW_COURSE,
        "view_course": Action.VIEW_COURSE,
        "update": Action.EDIT_COURSE,
    }
    if isinstance(action, str):
        if action in ACTION_ALIASES:
            action = ACTION_ALIASES[action]
        else:
            try:
                action = Action(action)
            except ValueError:
                # Custom or unmapped action, allow if user has base role
                return True

    # 1. Check role capability matrix
    allowed_actions = ROLE_CAPABILITIES.get(user_role, set())
    if isinstance(action, Action) and action not in allowed_actions:
        return False

    # If no resource specified, role permission is sufficient for global actions
    if resource is None:
        return True

    user_id = _get_val(user, "id") or _get_val(user, "user_id") or _get_val(user, "sub")

    # 2. Check Action-Specific Resource Scope Constraints
    if action == Action.SUBMIT_LEAVE:
        target_student_id = _get_val(resource, "student_id")
        if target_student_id is not None and str(target_student_id) != str(user_id):
            return False
        return True

    if action == Action.DECIDE_LEAVE:
        is_approver = _get_val(resource, "is_authorized_approver")
        return bool(is_approver)

    if action == Action.RECOMMEND_CONDONATION:
        is_recommender = _get_val(resource, "is_authorized_recommender")
        return bool(is_recommender)

    if action == Action.DECIDE_CONDONATION:
        is_dean = _get_val(resource, "is_authorized_dean")
        return bool(is_dean)

    if action in (Action.VIEW_LEAVE, Action.VIEW_CONDONATION):
        is_viewer = _get_val(resource, "is_authorized_viewer")
        if is_viewer is False:
            return False
        if user_role == Role.STUDENT.value:
            target_student_id = _get_val(resource, "student_id")
            if target_student_id is not None and str(target_student_id) != str(user_id):
                return False
        if is_viewer is True:
            return True

    if action in (
        Action.PUBLISH_CIRCULAR,
        Action.EDIT_CIRCULAR,
        Action.WITHDRAW_CIRCULAR,
        Action.VIEW_CIRCULAR_REGISTER,
    ):
        if user_role == Role.COORDINATOR.value:
            if _get_val(resource, "is_all_departments"):
                return False
            user_dept_id = _get_val(user, "department_id")
            target_depts = _get_val(resource, "target_department_ids")
            if target_depts is not None:
                if not user_dept_id or not target_depts or any(int(d) != int(user_dept_id) for d in target_depts):
                    return False
        return True

    # Phase 3: Interventions Visibility Rules
    if action == Action.CREATE_INTERVENTION:
        if user_role == Role.STUDENT.value:
            return False
        is_creator = _get_val(resource, "is_authorized_creator")
        return bool(is_creator)

    if action == Action.VIEW_INTERVENTIONS:
        if user_role == Role.STUDENT.value:
            return False
        is_viewer = _get_val(resource, "is_authorized_viewer")
        return bool(is_viewer)

    if action == Action.UPDATE_INTERVENTION:
        if user_role in (Role.STUDENT.value, Role.COORDINATOR.value):
            return False  # students cannot see/update; dean has read-only access
        is_updater = _get_val(resource, "is_authorized_updater")
        return bool(is_updater)

    # Phase 4: Department Trends & Mentor Load Visibility Rules
    if action in (
        Action.VIEW_DEPARTMENT_TRENDS,
        Action.EXPORT_DEPARTMENT_TRENDS,
        Action.VIEW_MENTOR_LOAD,
    ):
        if user_role == Role.STUDENT.value:
            return False
        is_dean = _get_val(resource, "is_authorized_dean")
        return bool(is_dean)

    # Phase 5: Needs Attention & Attendance Undo Rules
    if action == Action.VIEW_NEEDS_ATTENTION:
        if user_role == Role.STUDENT.value:
            return False
        is_viewer = _get_val(resource, "is_authorized_viewer")
        if is_viewer is not None:
            return bool(is_viewer)
        return True

    if action == Action.UNDO_ATTENDANCE:
        if user_role == Role.STUDENT.value:
            return False
        is_authorized = _get_val(resource, "is_authorized")
        if is_authorized is not None:
            return bool(is_authorized)
        return True

    # Scenario 1: Student accessing student-specific resources (dashboard, marks, buffer)
    if user_role == Role.STUDENT.value:
        target_student_id = (
            _get_val(resource, "student_id")
            or _get_val(resource, "owner_id")
            or _get_val(resource, "id")
        )
        if target_student_id is not None and str(target_student_id) != str(user_id):
            return False
        return True

    # Scenario 2: Faculty/Trainer editing or managing course or attendance
    if user_role in (Role.FACULTY.value, Role.TRAINER.value):
        course_id = _get_val(resource, "course_id") or _get_val(resource, "id")
        assigned_courses = _get_val(user, "assigned_course_ids")
        if course_id is not None and assigned_courses is not None:
            assigned_set = {str(cid) for cid in assigned_courses}
            if len(assigned_set) > 0 and str(course_id) not in assigned_set:
                return False
        return True

    # Scenario 3: Mentor accessing student records or mentee risk
    if user_role == Role.MENTOR.value:
        if action in (Action.VIEW_MENTEE_RECORDS, Action.VIEW_MENTEE_RISK):
            target_student_id = (
                _get_val(resource, "student_id")
                or _get_val(resource, "mentee_id")
                or _get_val(resource, "id")
            )
            if target_student_id is not None:
                mentee_ids = _get_val(user, "mentee_ids") or []
                mentee_set = {str(mid) for mid in mentee_ids}
                if len(mentee_set) > 0 and str(target_student_id) not in mentee_set:
                    return False
        return True

    # Scenario 4 & 5: Coordinator accessing department records
    if user_role == Role.COORDINATOR.value:
        user_dept = _get_val(user, "department_id")
        res_dept = _get_val(resource, "department_id")
        if user_dept is not None and res_dept is not None:
            if str(user_dept) != str(res_dept):
                return False
        return True

    return True


def check_is_mentor(db, mentor_user_id: int, student_id: int) -> bool:
    from sqlalchemy import select

    from app.models.user import MentorAssignmentModel
    return db.scalar(
        select(MentorAssignmentModel.mentor_id).where(
            MentorAssignmentModel.mentor_id == mentor_user_id,
            MentorAssignmentModel.student_id == student_id,
        )
    ) is not None


def check_is_dean(db, user_id: int, department_id: int) -> bool:
    from sqlalchemy import select

    from app.models.user import DeanAssignmentModel, UserModel
    if db.scalar(
        select(DeanAssignmentModel.user_id).where(
            DeanAssignmentModel.user_id == user_id,
            DeanAssignmentModel.department_id == department_id,
        )
    ) is not None:
        return True
    u = db.get(UserModel, user_id)
    if u and u.role in ("coordinator", "admin"):
        if u.role == "admin" or u.department_id == department_id:
            return True
    return False


def check_is_course_instructor(db, user_id: int, student_id: int) -> bool:
    from sqlalchemy import select

    from app.models.course import CourseStaffModel
    from app.models.enrollment import EnrolmentModel
    return db.scalar(
        select(CourseStaffModel.course_id)
        .join(EnrolmentModel, EnrolmentModel.course_id == CourseStaffModel.course_id)
        .where(
            CourseStaffModel.user_id == user_id,
            EnrolmentModel.student_id == student_id,
        )
    ) is not None


def check_can_decide_leave(db, user_id: int, user_role: str, student_id: int) -> bool:
    if user_role == Role.ADMIN.value:
        return True
    if check_is_mentor(db, user_id, student_id):
        return True
    # Dean of student's department (fallback when no mentor, or department override)
    from app.models.user import UserModel
    student_user = db.get(UserModel, student_id)
    if student_user and student_user.department_id:
        return check_is_dean(db, user_id, student_user.department_id)
    return False


def check_can_recommend_condonation(db, user_id: int, user_role: str, student_id: int) -> bool:
    if user_role == Role.ADMIN.value:
        return True
    if check_is_mentor(db, user_id, student_id):
        return True
    if check_is_course_instructor(db, user_id, student_id):
        return True
    return False


def check_can_decide_condonation(db, user_id: int, user_role: str, student_id: int) -> bool:
    if user_role == Role.ADMIN.value:
        return True
    from app.models.user import UserModel
    student_user = db.get(UserModel, student_id)
    if student_user and student_user.department_id:
        return check_is_dean(db, user_id, student_user.department_id)
    return False


def check_can_create_intervention(db, user_id: int, user_role: str, student_id: int, course_id: Optional[int] = None) -> bool:
    if user_role == Role.ADMIN.value:
        return True
    if user_role == Role.STUDENT.value or user_role == Role.COORDINATOR.value:
        return False  # students forbidden; dean is read-only
    if check_is_mentor(db, user_id, student_id):
        return True
    if course_id:
        from sqlalchemy import select

        from app.models.course import CourseStaffModel
        if db.scalar(select(CourseStaffModel.course_id).where(CourseStaffModel.user_id == user_id, CourseStaffModel.course_id == course_id)) is not None:
            return True
    else:
        if check_is_course_instructor(db, user_id, student_id):
            return True
    return False


def check_can_view_interventions(db, user_id: int, user_role: str, student_id: int) -> bool:
    if user_role == Role.ADMIN.value:
        return True
    if user_role == Role.STUDENT.value:
        return False
    # Creator / Mentor / Course Instructor
    if check_is_mentor(db, user_id, student_id):
        return True
    if check_is_course_instructor(db, user_id, student_id):
        return True
    # Dean of student's department (read-only)
    from app.models.user import UserModel
    student_user = db.get(UserModel, student_id)
    if student_user and student_user.department_id:
        if check_is_dean(db, user_id, student_user.department_id):
            return True
    return False


def check_can_update_intervention(db, user_id: int, user_role: str, intervention: Any) -> bool:
    if user_role == Role.ADMIN.value:
        return True
    if user_role in (Role.STUDENT.value, Role.COORDINATOR.value):
        return False  # dean is read-only
    if intervention.created_by == user_id:
        return True
    if check_is_mentor(db, user_id, intervention.student_id):
        return True
    if intervention.course_id:
        from sqlalchemy import select

        from app.models.course import CourseStaffModel
        if db.scalar(select(CourseStaffModel.course_id).where(CourseStaffModel.user_id == user_id, CourseStaffModel.course_id == intervention.course_id)) is not None:
            return True
    elif check_is_course_instructor(db, user_id, intervention.student_id):
        return True
    return False


def verify_access(user: Any, action: Action | str, resource: Any = None) -> None:
    """
    Verify access or raise standard 403 Forbidden with PERM_403 error code.
    """
    if not can_access(user, action, resource):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "PERM_403",
                "message": "Forbidden / Role or scope lacks permission to perform action",
            },
        )


def sanitize_coordinator_view(record: Dict[str, Any]) -> Dict[str, Any]:
    """
    Restricts individual record view for coordinators to approved fields only.
    Prevents exposure of student submission content, passwords, or private notes.
    """
    if not isinstance(record, dict):
        return record
    return {k: v for k, v in record.items() if k in COORDINATOR_APPROVED_FIELDS}


def require_access(
    action: Action | str, resource_getter: Optional[Callable[..., Any]] = None
):
    """
    FastAPI dependency factory enforcing central RBAC with optional resource resolver.
    """
    from app.api.deps import get_current_user

    async def _dependency(
        current_user: dict = Depends(get_current_user),
    ):
        resource = None
        if resource_getter is not None:
            resource = (
                await resource_getter()
                if callable(resource_getter)
                else resource_getter
            )
        verify_access(current_user, action, resource)
        return current_user

    return _dependency
