# AcadFlow Handoff

## Branch & Status
- Branch: `feature/ux-overhaul` (local only, never push/pull/fetch)
- Latest changes:
  - Medical document persistence & viewing (`backend/app/api/v1/endpoints/leave.py`, `backend/app/schemas/leave.py`, `frontend/src/pages/faculty/FacultyLeaveInbox.jsx`): saved uploaded `medical_file` bytes to `uploads/leave/`, exposed `document_url`/`document_name` and `GET /leave/{leave_id}/document`, and added a "View Medical Document" button in Faculty Leave Inbox.
  - Light text on all dark-green `var(--ok-bg)` pills/badges (`AdminML.jsx`, `AdminRiskConfig.jsx`, `AdminUsers.jsx`, `DeanCondonationQueue.jsx`, `CoordinatorSummary.jsx`, `CoordinatorTimetable.jsx`, `FacultyLeaveInbox.jsx`, `StudentLeave.jsx`, `StaffNotices.jsx`, `StatusBadge.jsx`): updated foreground color to `var(--on-dark)` (`#FFFDF5`).

## Verification
- `npx vitest run src/pages/__tests__/LandingPage.test.jsx src/pages/__tests__/ProfilePage.test.jsx src/pages/__tests__/LoginPage.test.jsx src/pages/__tests__/AdminConsolePage.test.jsx`: 4 files, 26 tests passed.
- `npm run build`: succeeded.
