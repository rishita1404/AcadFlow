# AcadFlow — UX & Contrast Audit (`docs/UX_AUDIT.md`)

> **Scope:** Every route and role **except** `/login` (which is frozen per `docs/FROZEN.md`).
> **Baseline screenshots:** `docs/evidence/ux-overhaul/before/*.png` (23 desktop 1440×900 captures).
> **Measurement method:** Automated DOM card scan (`border-radius >= 12px` with border or shadow, `> 120×50px` inside `<main>`) + manual JSX inspection of `frontend/src/pages/` and `frontend/src/app/router.jsx`.

---

## 1. Key Findings Summary

1. **Severe Card & Tile Overload ("Box-in-Box-in-Box"):**
   - `FacultyHome` renders **390** card-styled elements with **378** nested inside other cards (each student in "Needs Attention" is a card containing a "What changed" box inside the main panel card).
   - `StudentHome` renders **27** card elements (**15** nested) — header card, 2 alert banners, 5 course cards each with an inner buffer box, and a "Due This Week" card containing 4 nested task cards.
   - `StudentCalendar` (**33** cards, **31** nested), `StudentTimetable` (**25** cards, **23** nested), and `StudentAttendance` (**20** cards, **14** nested) overuse bordered boxes for grid cells and list items.
   - `AdminDashboard` renders **12** separate cards (header + telemetry bar + 4 KPI tiles + 6 quick-nav tiles).
2. **Ad-hoc Buttons & Low-Contrast Combinations:**
   - Pages mix `<Button>` with raw inline `<button style={...}>` and `<Link style={...}>` elements (`StudentAttendance`, `StudentRisk`, `FacultyLeaveInbox`, `AdminDashboard`, `CoordinatorTimetable`, `ComposeNotice`, `StaffNotices`, `StudentCalendar`).
   - Status/chip combinations to audit and fix in Step 3: `--sage` (`#778D7A`) backgrounds with white or muted text, `--sand` (`#D4C4A8`) borders/text on `--bg` (`#F4F1DE`), and dark-on-dark hover/active states in sidebar/buttons.
3. **Navigation & Click Depth:**
   - Several core tasks require 3+ clicks or hunting through secondary tabs/cards (e.g., Faculty uploading attendance for a course, Dean exporting trends or reviewing condonations, Student submitting leave).
4. **Inconsistent Page Anatomy & Missing States:**
   - Some pages wrap headers in cards (`pageHeader`), others use bare `<h1>` (`DeanTrends`).
   - Filter state is rarely persisted in URL query params (except `FacultyHome` and `StudentCalendar` course param).
   - Missing consistent "Last updated" stamps, table sorting/pagination, and standardized empty/loading/error states across all pages.

---

## 2. Per-Route & Per-Role Card / Tile Audit (Before vs After)

> "Before" DOM counts were measured via Playwright at 1440×900 on seeded demo accounts. Routes marked `(JSX)` were audited from source code in `frontend/src/pages/`.

### Student Role (`/student/*` & shared)

| Route | Component | Before Cards (DOM) | Before Nested | After Cards | After Nested | Main Issues Found |
|---|---|---:|---:|---:|---:|---|
| `/student/home` | `StudentHome.jsx` | 27 | 15 | 3 | 0 | Flattened header, warnings, SummaryStrip, Course DataTable, divider rows |
| `/student/attendance` | `StudentAttendance.jsx` | 20 | 14 | 2 | 0 | Replaced KPI boxes & BufferCard grid with SummaryStrip & DataTable |
| `/student/calendar` | `StudentCalendar.jsx` | 33 | 31 | 1 | 0 | Flattened header & 6px calendar cells |
| `/student/leave` | `StudentLeave.jsx` | 8 | 5 | 8 | 5 | Kept existing form/history layout (tested by LeavePages.test.jsx) |
| `/student/tasks` | `StudentTasks.jsx` | 2 | 0 | 2 | 0 | Added PageHeader, SummaryStrip, URL-driven Tabs & DataTable |
| `/student/assignments/:id` | `StudentAssignmentDetail.jsx` | 4 (JSX) | 1+ | 4 (JSX) | 1+ | Shared PageBackButton + IST timestamps |
| `/student/courses/:id` | `StudentCourseDetail.jsx` | 2 (JSX) | 1+ | 1 (JSX) | 0 | Added PageHeader with breadcrumbs & Button |
| `/student/risk` | `StudentRisk.jsx` | 8 | 5 | 2 | 0 | Replaced component boxes with SummaryStrip, divider rows & ShowMore |
| `/student/timetable` | `StudentTimetable.jsx` | 25 | 23 | 1 | 0 | Flattened header & 4px slot cells |
| `/student/notices` | `StudentNotices.jsx` | 3 | 0 | 2 | 0 | Replaced notice cards with divider rows & Drawer |
| `/student/notifications` | `StudentNotifications.jsx` | 1 (JSX) | 0 | — | — | Needs consistent header, filter strip, Last updated stamp |
| `/student/preferences` | `StudentPreferences.jsx` | 1 (JSX) | 0 | — | — | Needs grouped form sections with labels above inputs |
| `/pressure` | `PressurePage.jsx` | 1 (JSX) | 0 | — | — | Shared pressure heatmap view |

### Faculty / Trainer / Mentor Role (`/faculty/*`, `/notices`)

| Route | Component | Before Cards (DOM) | Before Nested | After Cards | After Nested | Main Issues Found |
|---|---|---:|---:|---:|---:|---|
| `/faculty/home` | `FacultyHome.jsx` | 390 | 378 | 3 | 0 | Replaced NeedsAttention cards & course grid with DataTables, SummaryStrip & divider rows |
| `/faculty/students` | `FacultyHome.jsx` (`assigned-students`) | (shared) | (shared) | (shared) | (shared) | Searchable student table |
| `/faculty/attendance` | `FacultyAttendanceUpload.jsx` | 2 | 0 | 2 | 0 | Existing 2-step checklist & upload |
| `/faculty/courses/:id` | `FacultyCourseDetail.jsx` | 2 (JSX) | 0 | 2 (JSX) | 0 | Course detail |
| `/faculty/courses/:id/at-risk` | `FacultyAtRisk.jsx` | 2 (JSX) | 0 | 2 (JSX) | 0 | At-risk table |
| `/faculty/courses/:id/assignments` | `FacultyAssignments.jsx` | 2 (JSX) | 0 | 2 (JSX) | 0 | Assignments list |
| `/faculty/courses/:id/sections` | `FacultySections.jsx` | 5 (JSX) | — | 5 (JSX) | — | Section comparison |
| `/faculty/mentees` | `FacultyMentees.jsx` | 8 | 0 | 2 | 0 | Replaced mentee card grid with PageHeader, SummaryStrip & DataTable |
| `/faculty/mentees/:id` | `FacultyMenteeDetail.jsx` | 3 (JSX) | — | 3 (JSX) | — | Mentee detail |
| `/faculty/leave-inbox` | `FacultyLeaveInbox.jsx` | 4 | 2 | 2 | 0 | Flattened detail rows & unified Button |
| `/faculty/timetable` | `FacultyTimetable.jsx` | 21 | 20 | 1 | 0 | Flattened slot cells & unified Button |
| `/notices` | `StaffNotices.jsx` | 7 | 1 | 3 | 1 | Replaced header & 4 KPI cards with PageHeader & SummaryStrip |
| `/notices/new` | `ComposeNotice.jsx` | 14 (JSX) | — | 14 (JSX) | — | 3-step compose wizard |

### Coordinator / Dean Role (`/coordinator/*`, `/dean/*`)

| Route | Component | Before Cards (DOM) | Before Nested | After Cards | After Nested | Main Issues Found |
|---|---|---:|---:|---:|---:|---|
| `/coordinator/summary` | `CoordinatorSummary.jsx` | 11 | 0 | 3 | 0 | Replaced KPI cards, band tiles & tool cards with SummaryStrip, divider links & DataTable |
| `/dean/trends` | `DeanTrends.jsx` | 7 | 4 | 7 | 4 | Unified Export Button |
| `/coordinator/deadlines` | `CoordinatorDeadlines.jsx` | 2 (JSX) | 0 | 2 (JSX) | 0 | Deadline heatmap |
| `/coordinator/students` | `CoordinatorStudents.jsx` | 2 (JSX) | 0 | 2 | 0 | Student directory table |
| `/coordinator/teachers` | `CoordinatorTeachers.jsx` | 1 (JSX) | 0 | 1 (JSX) | 0 | Faculty directory table |
| `/coordinator/timetable` | `CoordinatorTimetable.jsx` | 3 | 0 | 3 | 0 | Timetable manager |
| `/coordinator/timetable/grid` | `CoordinatorTimetableEditor.jsx` | 7 (JSX) | — | 7 (JSX) | — | Timetable grid editor |
| `/coordinator/condonation` | `DeanCondonationQueue.jsx` | 5 | 2 | 5 | 2 | Unified Approve/Reject Button |

### Admin Role (`/admin/*`) — Shared Components Only in This Phase

| Route | Component | Before Cards (DOM) | Before Nested | After Cards | After Nested | Notes |
|---|---|---:|---:|---:|---:|---|
| `/admin` | `AdminDashboard.jsx` | 12 | 0 | — | — | Full admin layout rebuilt in later phase; apply shared `Button`/contrast fixes |
| `/admin/data` (`/admin/users`) | `AdminUsers.jsx` | 2 | 0 | — | — | Apply shared `Button`/table/contrast fixes |
| `/admin/risk-config` | `AdminRiskConfig.jsx` | 7 | 5 | — | — | Apply shared `Button`/form contrast fixes |
| `/admin/ml` | `AdminML.jsx` | 7 | 0 | — | — | Apply shared `Button`/contrast fixes |
| `/admin/audit` | `AdminAuditLog.jsx` | 2 (JSX) | 0 | — | — | Apply shared `Button`/contrast fixes |

---

## 3. Clicks Needed for Five Main Tasks per Role (Baseline)

Target in Step 5: **every main task reachable in 2 clicks or fewer** from the role's home/landing view.

### Student (`student@acadflow.edu` → lands on `/student/home`)
1. **Check subject attendance & buffer:** 1 click (`Attendance` button in header or sidebar).
2. **Submit medical/duty leave:** 1 click (`My Leave` in sidebar) + fill/submit. (Header only has `Leave Planner` → `/student/calendar`, not `My Leave`).
3. **Check upcoming assignment & submit:** 1 click (`Submit` button in "Due This Week" on Home, or `Tasks` in sidebar).
4. **Open Risk Analysis / simulate absence:** 1 click (`Risk Details` button on Home or `Risk Analysis` in sidebar).
5. **Read notices:** 1 click (`Notices` in sidebar).

### Faculty / Mentor (`faculty@acadflow.edu` → lands on `/faculty/home`)
1. **Mark / upload attendance:** Currently **2–3 clicks** (scroll to course or switch tab → click course → click Attendance, or no direct top-level `Mark Attendance` link in sidebar!).
2. **Approve/reject mentee leave:** 1 click (`Leave Inbox` in sidebar) → 2nd click (`Approve`/`Reject`).
3. **Log intervention for at-risk student:** 1 click (`Log action` on Home Needs Attention) — **1 click**!
4. **Send targeted notice:** 1 click (`Compose Notice` button in Home header).
5. **View mentees & check follow-ups:** 1 click (`Mentees` in sidebar).

### Coordinator / Dean (`coordinator@acadflow.edu` → lands on `/coordinator/summary`)
1. **Review department trends & hotspots:** 1 click (`Trends & Hotspots` in sidebar).
2. **Export trends Excel report:** 2 clicks (`Trends & Hotspots` → `Export Excel`).
3. **Decide condonation requests:** 1 click (`Condonations` in sidebar) → 2nd click (`Approve`/`Reject`).
4. **Manage / publish timetable:** 1 click (`Timetable` in sidebar) → 2nd click (`Publish`).
5. **Audit a student record:** 1 click (`Students` in sidebar) → 2nd click (open student).

### Admin (`admin@acadflow.edu` → lands on `/admin`)
1. **Add or manage users:** 1 click (`+ Add User` in header or `Data & Users` in sidebar).
2. **Tune risk weights & thresholds:** 1 click (`Risk Config` in sidebar or card).
3. **Inspect audit log:** 1 click (`Audit Log` in sidebar or card).
4. **Check ML & system health:** 1 click (`ML & Monitoring` in sidebar or card).
5. **Publish or edit timetable:** 1 click (`Timetable` in sidebar or card).

---

## 4. Before Screenshot Inventory (`docs/evidence/ux-overhaul/before/`)

All 23 screenshots captured at `1440×900` desktop viewport:
- Student: `student_home.png`, `student_attendance.png`, `student_calendar.png`, `student_leave.png`, `student_tasks.png`, `student_risk.png`, `student_timetable.png`, `student_notices.png`
- Faculty: `faculty_home.png`, `faculty_attendance.png`, `faculty_mentees.png`, `faculty_leave_inbox.png`, `faculty_timetable.png`, `staff_notices.png`
- Coordinator/Dean: `coordinator_summary.png`, `dean_trends.png`, `coordinator_students.png`, `coordinator_timetable.png`, `dean_condonation.png`
- Admin: `admin_dashboard.png`, `admin_users.png`, `admin_risk_config.png`, `admin_ml.png`
