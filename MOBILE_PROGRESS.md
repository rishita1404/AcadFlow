# AcadFlow Mobile Progress (`feature/mobile-capacitor`)

**Last commit:** `2d4ad12` *(updated after every step)*

## Design Rules (Mobile `< 768px` Only)
- **Desktop (`>= 768px`) untouched:** Same theme (Holst tokens, fonts, colours), features, permissions, and API calls.
- **Register / timetable feel:** Flat lists with thin dividers (`1px solid var(--border)`). Use cards only for items needing action. No coloured left stripes, minimal pills and shadows.
- **Copy & icons:** Short human text, no repeated sentences, no emojis (`lucide-react` icons only).
- **Accessibility & touch:** Body text `>= 15px`, tap targets `>= 44px` (`.mob-tap`), strong contrast, never colour alone for status, subtle motion only and respect `prefers-reduced-motion`.
- **Attendance formula:** Use shared helpers (`formatAttendanceAdvice` / `compute_attendance_buffer`) everywhere. **Only `buffer < 0` may be called unrecoverable.**
- **Dates:** Local India time (`formatLocalDateISO`, `formatShortDate` -> e.g. `9 Dec`, `1 Sep`). Never use `.toISOString().slice(0, 10)` for local dates.
- **States:** Every list must have loading, empty, and error states (with retry where applicable).

---

## Screen Checklist

### Foundation & Quick Fixes
- [x] Mobile shell & bottom navigation (`MobileShell.jsx` / `mobile.css`)
- [x] Mobile login (`LoginPage.jsx` — clean, no demo buttons/debug override in release)
- [x] Student Home (`StudentHome.jsx` — register layout, Today timeline, course bars, grouped warnings, Overdue / Due soon)
- [x] Faculty Attendance (`FacultyAttendanceUpload.jsx` — compact register, P/A toggle, All present/absent + Undo, absentee confirmation sheet)
- [x] Quick Fix: Student Home header summary (`"7 overdue"` and `"n due soon"` when relevant instead of `"0 due"`)
- [x] Quick Fix: Faculty Attendance course selector crisp ellipsis truncation + full name in dropdown

### Group A: Student
- [x] Attendance (`StudentAttendance.jsx`)
- [x] Course detail (`StudentCourseDetail.jsx`)
- [x] Tasks (`StudentTasks.jsx`)
- [x] Assignment detail (`StudentAssignmentDetail.jsx` — file upload & version history)
- [x] Leave (`StudentLeave.jsx` — Medical with file, Duty leave, status tracking)
- [x] Calendar (`StudentCalendar.jsx`)
- [x] Timetable (`StudentTimetable.jsx`)
- [x] Risk (`StudentRisk.jsx`)
- [x] Notices (`StudentNotices.jsx`)
- [x] Notifications (`StudentNotifications.jsx`)
- [x] Preferences (`StudentPreferences.jsx`)
- [x] Profile & password change (`ProfilePage.jsx`)

### Group B: Faculty / Mentor
- [x] Faculty Home (`FacultyHome.jsx`)
- [x] Faculty Course detail (`FacultyCourseDetail.jsx`)
- [x] Faculty At-risk (`FacultyAtRisk.jsx`)
- [x] Faculty Assignments & submissions (`FacultyAssignments.jsx`)
- [x] Faculty Mentees & Mentee detail (`FacultyMentees.jsx`, `FacultyMenteeDetail.jsx`)
- [x] Faculty Timetable (`FacultyTimetable.jsx`)
- [x] Faculty Leave inbox (`FacultyLeaveInbox.jsx` — approve/reject, view documents)
- [x] Compose notice (`ComposeNotice.jsx`)

### Group C: Coordinator, Dean, Admin
- [x] Coordinator (`CoordinatorSummary.jsx`, `CoordinatorStudents.jsx`, `CoordinatorTeachers.jsx`, `CoordinatorDeadlines.jsx`, `CoordinatorTimetable.jsx`, `CoordinatorTimetableEditor.jsx`)
- [x] Dean (`DeanCondonationQueue.jsx`, `DeanTrends.jsx`)
- [x] Admin (`AdminDashboard.jsx`, `AdminConsolePage.jsx`, `AdminUsers.jsx`, `AdminRiskConfig.jsx`, `AdminAuditLog.jsx`, `AdminML.jsx`)
- [x] Notices / Staff (`StaffNotices.jsx`, `CircularsFeedPage.jsx`, `CircularRegisterPage.jsx`)

### Group D: Capacitor Android
- [ ] Install & configure Capacitor (`appName: AcadFlow`, `webDir: dist`, `androidScheme: https`, Android platform)
- [ ] Hardware back button (history, close sheets/dialogs first, confirm exit on home)
- [ ] Native file view/download (`Filesystem` + `Share` / `Browser` on native, keep web behaviour on web)
- [ ] Offline banner, retry on failed requests, session persistence across app restarts
- [ ] App icon & splash screen in AcadFlow theme
- [ ] Build-time API URL (`https` required in release, debug Wi-Fi override in debug builds only, no secrets in app)

### Group E: Build Guide
- [ ] Beginner-friendly APK build & install guide (`MOBILE_BUILD_GUIDE.md` or section in docs)

---

## Decisions Made
- **Mobile detection:** `useIsMobile()` (`(max-width: 767px)`) paired with `@media (max-width: 767px)` rules in `frontend/src/styles/mobile.css` so desktop (`>= 768px`) remains completely untouched.
- **Attendance recoverability & summary:** `buffer < 0` is the sole condition for unrecoverable (`"Can't reach 75% this semester"`). Below 75% with `buffer >= 0` uses `"Attend X of the Y classes left"`. Above target uses `"Can miss X of the Y classes left"`. Both laptop and mobile Attendance summary tiles count: On track (`>= target`), Below target recoverable (`< target && buffer >= 0`), and Can't reach target (`buffer < 0`).
- **Attended wording & percentage format:** All courses use `"X of Y attended (Z ML/DL included)"` and `formatPct()` (`68.0%`).
- **Detail back button:** `AppShell.jsx` already renders `<PageBackButton />` on mobile, so detail pages (`StudentAssignmentDetail`, `StudentCourseDetail`) do not render a duplicate back link.
- **No database/schema changes:** All UI/API fixes preserve existing database schema and demo data.

---

## How to Run & Test
- **Backend:**
  ```powershell
  cd backend
  python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
  pytest -q
  ```
- **Frontend:**
  ```powershell
  cd frontend
  npm run dev -- --host 127.0.0.1 --port 5173
  npx vitest run
  npm run build
  ```
