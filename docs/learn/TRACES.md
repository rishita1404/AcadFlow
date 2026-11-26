# AcadFlow action traces

These traces follow the local implementation from the user action through the frontend API client and backend functions. The API router is mounted under `settings.API_V1_STR`, default `/api/v1` (`backend/app/main.py:36`; `backend/app/core/config.py:17`). Diagrams show the normal UI path; notes call out code paths that are optional, best-effort or not wired as the UI wording might suggest.

## 1. User logs in

```mermaid
sequenceDiagram
    actor User
    participant Form as SignInCard.jsx
    participant Auth as AuthContext.jsx
    participant API as apiClient.js
    participant Route as auth.py login
    participant DB as SQL database
    User->>Form: Enter email and password
    Form->>Auth: onLogin(email, password)
    Auth->>API: POST /api/v1/auth/login
    API->>Route: JSON credentials
    Route->>DB: Find user; check lockout; verify hash
    Route-->>API: Access token JSON + refresh cookie
    API-->>Auth: TokenResponse
    Auth->>Auth: Store access token in localStorage
    Auth->>API: GET /api/v1/me and /api/v1/me/permissions
    Auth-->>Form: User and role
    Form->>User: Redirect to role home
```

1. `SignInCard.handleSubmit` validates the fields and calls `onLogin(email.trim(), password)` (`frontend/src/features/auth/SignInCard.jsx:102–137`).
2. `LoginPage.handleLogin` delegates to the context and selects a role-safe destination (`frontend/src/pages/LoginPage.jsx:48–60`).
3. `AuthContext.login` calls `authApi.login`; the API helper posts to `/auth/login` (`frontend/src/app/AuthContext.jsx:36–42`; `frontend/src/api/endpoints.js:4–8`). `apiClient` prefixes `/api/v1` and attaches any stored Bearer token on requests (`frontend/src/api/client.js:3–15`).
4. `login` in `backend/app/api/v1/endpoints/auth.py:159–249` looks up the user, checks the lockout counter, verifies the password and creates access and refresh credentials. It sets a refresh cookie and returns token data in JSON.
5. The context stores the access token and user/permissions in local storage, sets the Authorization header, fetches `/me` and `/me/permissions`, then prefetches the student or faculty dashboard (`AuthContext.jsx:36–83`). `LoginPage` redirects based on role (`LoginPage.jsx:15–28, 48–60`).

**Implementation note:** the frontend stores the access token in `localStorage`; the login response also includes the refresh token in JSON as well as the cookie (`AuthContext.jsx:38–42`; `auth.py:242–249`). See Lesson 3 for the security consequences.

## 2. Student opens the dashboard

```mermaid
sequenceDiagram
    actor Student
    participant Page as StudentHome.jsx
    participant API as dashboardApi / apiClient
    participant Route as me.py get_dashboard
    participant Stats as risk_data and attendance_stats
    participant DB as SQL database
    Student->>Page: Open /student/home
    Page->>API: GET /api/v1/me/dashboard
    API->>Route: Bearer access token
    Route->>DB: Resolve user and enrolled courses
    Route->>Stats: Calculate course attendance and risk
    Stats->>DB: Read sessions, records, leave, submissions, config
    Stats-->>Route: Course card inputs
    Route-->>Page: Dashboard JSON
    Page-->>Student: Course cards and summary
```

1. The React router renders `StudentHome` at `/student/home` for student/admin roles (`frontend/src/app/router.jsx:123–128`).
2. `StudentHome` uses React Query with key `student-dashboard`; `dashboardApi.getDashboard()` calls `/me/dashboard` (`frontend/src/pages/student/StudentHome.jsx:14–20`; `frontend/src/api/endpoints.js:10–15`). The API client adds the Bearer token.
3. `get_dashboard` requires `get_current_user`, resolves the user/student, then reads enrolments (`backend/app/api/v1/endpoints/me.py:318–350`).
4. For each course it calls `calculate_student_course_risk` and `get_student_course_attendance`, then builds course cards with attendance, buffer, band, score and leave counts (`me.py:352–420`). Those services read the related SQL rows and configuration.
5. `StudentHome` also issues separate queries for warnings, tasks, timetable and notices (`StudentHome.jsx:22–45`). The page is not populated by one dashboard endpoint alone.

## 3. Faculty previews, uploads and undoes attendance

```mermaid
sequenceDiagram
    actor Faculty
    participant UI as FacultyAttendanceUpload.jsx
    participant API as endpoints.js / apiClient
    participant Preview as courses.py preview
    participant Ingest as csv_ingest.py
    participant Upload as attendance.py upload
    participant Undo as courses.py undo
    participant DB as SQL database
    Faculty->>UI: Select CSV/XLSX
    UI->>API: POST /courses/{id}/attendance/preview
    API->>Preview: File + Bearer token
    Preview->>Ingest: ingest_attendance_file(dry_run=True)
    Ingest-->>UI: Validation, diffs, warnings
    Faculty->>UI: Confirm upload
    UI->>API: POST /attendance/upload
    API->>Upload: File + course + change reason
    Upload->>Ingest: ingest_attendance_file()
    Ingest->>DB: Write records, batch backup and audit row
    Upload-->>UI: Result + batch_id
    Faculty->>UI: Undo upload
    UI->>API: POST /courses/{id}/attendance/undo?batch_id=...
    API->>Undo: undo_attendance_upload()
    Undo->>DB: Restore backup, flag batch undone, audit
    Undo-->>UI: Reverted row counts
```

1. On file selection, `FacultyAttendanceUpload.handleFileSelected` calls `facultyApi.previewUpload` (`frontend/src/pages/faculty/FacultyAttendanceUpload.jsx:219–244`). That helper posts the file to `/courses/{course_id}/attendance/preview` (`frontend/src/api/endpoints.js:203–209`).
2. `preview_attendance_upload` checks the upload permission, reads the file and calls `ingest_attendance_file(..., dry_run=True)` (`backend/app/api/v1/endpoints/courses.py:251–281`). It returns valid/quarantined counts, warnings, diffs and leave matches (`courses.py:291–351`). The ingestion function takes its dry-run branch before writing attendance rows and does not create the persistent upload batch (`backend/app/services/csv_ingest.py:428–448, 515–553`). It can flush a temporary session in the current transaction; the request dependency closes the SQLAlchemy session without an endpoint commit (`backend/app/core/deps.py:8–14`).
3. On confirmation, `handleDirectFileUpload` calls `attendanceApi.uploadFile` (`FacultyAttendanceUpload.jsx:247–275`), which posts to `/attendance/upload` (`endpoints.js:20–31`). `upload_attendance_file` calls the ingestion function without dry-run, then recalculates risk for course enrolments (`backend/app/api/v1/endpoints/attendance.py:420–515`).
4. `ingest_attendance_file` stores created record IDs, prior statuses of updated records and newly created session IDs in `AttendanceUploadBatchModel.backup_data`; it also creates an audit row and commits (`csv_ingest.py:515–553`). The returned `batch_id` is retained by the UI.
5. `handleUndoUpload` calls `facultyApi.undoUpload` (`FacultyAttendanceUpload.jsx:277–302`; `endpoints.js:219–220`). The backend route calls `undo_attendance_upload` (`courses.py:360–408`). It permits only the latest active batch to be undone; then deletes created records, restores prior statuses, deletes empty sessions created by that batch, marks the batch undone, recalculates risk and attempts an audit log (`csv_ingest.py:556–682`).

**Implementation note:** the live upload route calls `can_access(...)` but discards its Boolean (`attendance.py:446`); this is not the same as enforcing the result. The preview and undo handlers use `verify_access` (`courses.py:263, 371`).

## 4. Faculty sends a notice to a targeted audience

```mermaid
sequenceDiagram
    actor Faculty
    participant Compose as ComposeNotice.jsx
    participant API as noticeApi / apiClient
    participant Resolve as notices.py audience resolver
    participant DB as SQL database
    participant Inbox as StudentNotices.jsx
    Faculty->>Compose: Set message and audience filters
    Compose->>API: POST /notices/audience/preview
    API->>Resolve: Audience spec
    Resolve->>DB: Apply role, department, course and user filters
    Resolve-->>Compose: Count, sample, excluded and warning
    Faculty->>Compose: Review and send
    Compose->>API: POST /notices
    API->>Resolve: Resolve audience again
    Resolve->>DB: Save Notice + NoticeRecipient rows
    API->>DB: Create in-app Notification rows
    API-->>Compose: Notice id and recipient count
    Student->>Inbox: Open notice inbox
    Inbox->>API: GET /notices/me; later POST /notices/{id}/seen
    API->>DB: Read recipient snapshot; update seen_at/read_at
```

1. `ComposeNotice` builds a spec from recipient type, course, section, batch, semester, mentees, course assignments, attendance band, pending assignment, staff duty and optional roll numbers (`frontend/src/pages/notices/ComposeNotice.jsx:43–55, 112–133`). A debounced effect calls `/notices/audience/preview` (`ComposeNotice.jsx:135–165`; `endpoints.js:172–190`).
2. `preview_audience` invokes `_resolve_targeted_audience` and returns recipient/student/staff counts, up to 20 sample recipients, exclusions, a summary and a reach warning (`backend/app/api/v1/endpoints/notices.py:457–524`). The resolver applies department and assigned-course scope, enrolment, section, batch, mentee, semester, pending-assignment, risk-band, duty and explicit-roll filters (`notices.py:111–220, 222–419`). Global/department broadcasts have role restrictions.
3. Before sending, the UI requires a title/body, a nonempty preview and confirmation for broad audiences (`ComposeNotice.jsx:231–268`). It submits the current spec as JSON.
4. `create_notice` checks the daily send count, parses the submitted spec, resolves recipients again, rejects an empty set, saves a `NoticeModel`, then inserts one `NoticeRecipientModel` per recipient with a reason and `delivered_at` timestamp (`notices.py:537–624`). This per-user table is the **recipient snapshot**: the target list is stored at send time rather than recalculated for each later inbox view. Model fields are in `backend/app/models/notice.py:10–38`.
5. The backend optionally stores confirmed deadline rows, adds a SQL audit row and commits the notice/snapshot. It then creates one in-app notification per recipient; notification failures are logged after the notice has already committed (`notices.py:626–671`; notification insert in `backend/app/services/notification_service.py:74–97`).
6. `StudentNotices` fetches `/notices/me` and calls `noticeApi.markSeen` when a selected item was not yet seen (`frontend/src/pages/student/StudentNotices.jsx:14–20, 90`). `get_my_notices` selects the current user's recipient rows and associated notices (`notices.py:771–822`). `mark_read_or_seen` sets both `seen_at` and `read_at` (`notices.py:1138–1159`). These are notice read fields; the separate `/notifications/{id}/read` route updates `NotificationModel.is_read` (`backend/app/api/v1/endpoints/notifications.py:114–131`).

**Implementation note:** preview and create use `get_current_user_optional` and default a missing identity to user ID 1 with faculty role (`notices.py:461–467, 541–545`). From this route code alone, authentication is not required for publishing; deployment-level protection is NOT VERIFIED. The notice read handler also returns success when no recipient row exists (`notices.py:1145–1159`).

## 5. Coordinator/dean publishes a timetable with a clash

```mermaid
sequenceDiagram
    actor Coordinator as Dean / Coordinator
    participant UI as CoordinatorTimetable.jsx
    participant API as timetableApi
    participant Preview as timetable.py publish_preview
    participant Publish as timetable.py publish_timetable
    participant DB as SQL database
    participant Notify as notification_service
    Coordinator->>UI: Open publish dialog for draft
    UI->>API: POST /timetable/publish-preview
    API->>Preview: version_id
    Preview->>DB: Read draft slots and prior published slots
    Preview-->>UI: Clash list, diff and affected counts
    Coordinator->>UI: Confirm publish with conflicts
    UI->>API: POST /timetable/publish (publish_with_conflicts=true)
    API->>Publish: Recheck clashes
    Publish->>DB: Archive old, publish new, audit, commit
    Publish->>Notify: Notify affected staff and students
    Publish-->>UI: Published with conflicts
```

1. In `CoordinatorTimetable`, opening the publish modal triggers `timetableApi.publishPreview` (`frontend/src/pages/coordinator/CoordinatorTimetable.jsx:68–73`; `frontend/src/api/endpoints.js:164–169`).
2. `publish_preview` loads slots and period configuration, calls `detect_clashes`, compares against the previous published version and returns clash details, diff summary and affected counts (`backend/app/api/v1/endpoints/timetable.py:1118–1178`).
3. `detect_clashes` checks same-day time overlaps for double-booked teachers, rooms and sections. `_times_overlap` uses `max(start1,start2) < min(end1,end2)`, so back-to-back classes do not clash (`timetable.py:255–261, 264–384`).
4. The UI shows the conflicts and requires the explicit confirmation checkbox; `handlePublishSubmit` sends `publish_with_conflicts` (`CoordinatorTimetable.jsx:148–155, 595–668`).
5. `publish_timetable` re-runs clash detection. If a clash exists without confirmation it returns HTTP 422 and the clash list; with confirmation it records the conflict JSON and flag, archives the previous version, changes the new version to published and writes a SQL audit row (`timetable.py:1181–1276`).
6. If there is a diff, it sends grouped in-app notifications to affected teachers and students (`timetable.py:1278–1314`). Notification exceptions are swallowed. The response says `published: true` and returns conflict counts/details (`timetable.py:1316–1327`).

## 6. Student submits a leave request

```mermaid
sequenceDiagram
    actor Student
    participant UI as StudentLeave.jsx
    participant API as leaveApi / apiClient
    participant Route as leave.py submit_leave_request
    participant Create as _create_leave_request
    participant DB as SQL database
    participant Mentor as Notification service
    Student->>UI: Choose type, dates and mode
    UI->>API: POST /leave/requests multipart form
    API->>Route: Bearer token + form fields
    Route->>Create: Validated LeaveRequestCreate
    Create->>DB: Save pending request
    Create->>DB: Find mentor(s), or dean fallback
    Create->>Mentor: In-app approval notification(s)
    Route-->>UI: LeaveRequestOut (pending)
```

1. `StudentLeave.handleSubmit` validates dates, leave type and lecture selection, then calls `leaveApi.submit` (`frontend/src/pages/student/StudentLeave.jsx:303–323, 354–375`).
2. `leaveApi.submit` builds `FormData` and posts to `/leave/requests` (`frontend/src/api/endpoints.js:272–290`). The shared client attaches the Bearer access token.
3. `submit_leave_request` requires `get_current_user`, parses form fields and calls `_create_leave_request` (`backend/app/api/v1/endpoints/leave.py:200–249`). The helper verifies the student is submitting for themselves, checks lecture-mode/date rules, creates a `pending` `LeaveRequestModel` and commits (`leave.py:120–162`).
4. It looks up assigned mentor IDs; if there are none, it looks up dean assignments for the student's department. It creates an in-app notification for each approver (`leave.py:164–197`).

## 7. Mentor approves leave; attendance statistics change

```mermaid
sequenceDiagram
    actor Mentor
    participant Inbox as FacultyLeaveInbox.jsx
    participant API as leaveApi
    participant Decision as leave.py decide_leave_request
    participant DB as SQL database
    participant Risk as risk_data.py
    participant Stats as attendance_stats.py
    Mentor->>Inbox: Open assigned leave request
    Inbox->>API: GET /leave/inbox
    API->>DB: Query requests for mentees
    Mentor->>Inbox: Approve
    Inbox->>API: POST /leave/requests/{id}/decide
    API->>Decision: status=approved
    Decision->>DB: Check approver; update status; commit audit
    Decision->>Risk: Recompute each enrolled course
    Risk->>Stats: Count qualifying leave-covered absences
    Stats->>DB: Read approved leave + absent attendance rows
    Decision-->>Inbox: Approved request
```

1. The leave inbox calls `/leave/inbox`; backend `get_leave_inbox` filters students by mentor assignments, instructor courses and/or dean department scope (`frontend/src/pages/faculty/FacultyLeaveInbox.jsx:276–279`; `backend/app/api/v1/endpoints/leave.py:267–321`).
2. The UI sends `leaveApi.decide(id, {status, decision_note})` (`FacultyLeaveInbox.jsx:281–303`; `frontend/src/api/endpoints.js:287–290`). `decide_leave_request` calls `check_can_decide_leave` and enforces it with `verify_access`; then changes status, records decider/time/note, commits and writes an audit event (`backend/app/api/v1/endpoints/leave.py:364–413`).
3. For each course the student is enrolled in, the route calls `persist_risk_snapshot`, then attempts cache invalidation (`leave.py:415–426`).
4. `compute_leave_counts_for_course` only counts an approved leave when there is a matching **absent** attendance record and the leave covers that date (and lecture number for lecture-only mode). Held count remains unchanged (`backend/app/services/attendance_stats.py:90–112, 115–206`).

For example, if one of 40 held sessions was recorded absent and becomes covered by an approved leave, attended can move from 30 to 31 while held remains 40. Attendance becomes `31/40 = 77.5%`. For a 60-session course at a 75% threshold, required stays 45, still needed falls from 15 to 14, and the buffer rises from 5 to 6 (ignoring holidays, as in the student buffer path; see Lesson 4).

## 8. Dean/coordinator opens a student profile; access is audited

```mermaid
sequenceDiagram
    actor Coordinator as Dean / Coordinator
    participant UI as CoordinatorStudents.jsx
    participant API as coordinatorApi / apiClient
    participant Route as coordinator.py get_coordinator_student_detail
    participant DB as SQL database
    Coordinator->>UI: Select a student row
    UI->>API: GET /coordinator/students/{student_id}
    API->>Route: Request with current user if available
    Route->>DB: Check student and department scope
    Route->>DB: Insert AuditLogModel profile-view row
    Route->>DB: Read attendance, course buffers and latest risk snapshot
    Route-->>UI: Sanitized student record
```

1. The coordinator students page loads a directory; selecting a row sets `selectedStudentId` and enables a React Query detail request (`frontend/src/pages/coordinator/CoordinatorStudents.jsx:10–23, 98–104`). The UI route is restricted to `coordinator` and `admin` roles (`frontend/src/app/router.jsx:336–343`).
2. `coordinatorApi.getStudentDetail` calls `/coordinator/students/{id}` (`frontend/src/api/endpoints.js:239–250`).
3. `get_coordinator_student_detail` loads the student and user. If a non-admin `current_user` is present, it compares the student department with the caller's department, with special exceptions for department IDs 1 and 4 (`backend/app/api/v1/endpoints/coordinator.py:276–296`).
4. It inserts and commits an SQL `AuditLogModel` row identifying the student, action `view_student_profile_coordinator`, actor and timestamp (`coordinator.py:297–308`). It then collects overall attendance, minimum course buffer and the most recent risk snapshot (or a fallback band), returns only the approved fields through `sanitize_coordinator_view` (`coordinator.py:310–364`).

**Implementation note:** this is the profile/audit path found in code; it is named and mounted under `coordinator`, while the UI role is labelled “Dean / Coordinator” in the sign-in demo. The endpoint uses `get_current_user_optional`; when no user is present, its department check is skipped and actor ID defaults to 1 (`coordinator.py:276–308`). For an authenticated non-admin, the handler checks department but does not itself require the coordinator role. So this route does not establish authenticated dean-only access. Whether a deployment adds protection outside this router is NOT VERIFIED. The audit row is written when this backend endpoint is requested; the UI's row click only changes the selected student ID (`CoordinatorStudents.jsx:98–104`).

---

*All paths and line references above were checked against the local source. No application code or tests were changed or run for these traces.*
