from fastapi import APIRouter

from app.api.v1.endpoints import (
    admin,
    assignments,
    attendance,
    auth,
    circulars,
    condonation,
    coordinator,
    courses,
    departments,
    health,
    interventions,
    leave,
    me,
    mentor,
    notices,
    notifications,
    risk,
    students,
    submissions,
    timetable,
)

api_router = APIRouter()

api_router.include_router(health.router, prefix="/health", tags=["Health"])
api_router.include_router(auth.router, prefix="/auth", tags=["Auth"])
api_router.include_router(me.router, prefix="/me", tags=["Personal Dashboard"])
api_router.include_router(leave.router, prefix="/leave", tags=["Leave"])
api_router.include_router(condonation.router, prefix="/condonation", tags=["Condonation"])
api_router.include_router(interventions.router, prefix="/interventions", tags=["Interventions"])
api_router.include_router(departments.router, prefix="/departments", tags=["Departments & Dean"])
api_router.include_router(courses.router, prefix="/courses", tags=["Courses"])
api_router.include_router(courses.faculty_router, prefix="/faculty", tags=["Faculty"])
api_router.include_router(students.router, prefix="/students", tags=["Students"])
api_router.include_router(attendance.router, prefix="/attendance", tags=["Attendance"])
api_router.include_router(
    assignments.router, prefix="/assignments", tags=["Assignments"]
)
api_router.include_router(
    submissions.router, prefix="/submissions", tags=["Submissions"]
)
api_router.include_router(
    notifications.router, prefix="/notifications", tags=["Notifications"]
)
api_router.include_router(risk.router, prefix="/risk", tags=["Risk"])
api_router.include_router(mentor.router, prefix="/mentor", tags=["Mentor"])
api_router.include_router(
    coordinator.router, prefix="/coordinator", tags=["Coordinator"]
)
api_router.include_router(admin.router, prefix="/admin", tags=["Admin"])
api_router.include_router(timetable.router, prefix="/timetable", tags=["Timetable"])
api_router.include_router(notices.router, prefix="/notices", tags=["Notices"])
api_router.include_router(circulars.router, prefix="/circulars", tags=["Circulars"])
