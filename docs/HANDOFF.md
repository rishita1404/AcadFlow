# AcadFlow — Session Handoff

## Current phase
UX Polish, Landing 3D Motion, DL Details, Faculty Sections & Bottom-Left Profile (`feature/ux-overhaul`)

## Step in progress
Complete (All requested refinements implemented, DB re-seeded cleanly, and tests verified)

## Done
- Landing Page: Added interactive 3D floating + mouse-tilt hero scene, workspace preview switcher pills, larger 3D visuals, and larger/clearer typography (`LandingPage.jsx`, `landing.css`); `/login` untouched.
- Navigation & Profile: Removed desktop top-bar profile icon and made the bottom-left sidebar avatar/name a clickable link to `/profile` (`AppShell.jsx`).
- Home Layouts & Theme Polish: Balanced 2-column home layouts (`StudentHome.jsx`, `FacultyHome.jsx`) and framed `ProfilePage.jsx` and `AdminConsolePage.jsx` in warm `var(--surface)` cards matching the Holst theme.
- DL & Faculty Sections: Fixed `_build_leave_reason` (`leave.py`) and `StudentLeave.jsx` to always preserve/show event name, club/org, duty role, and reason; fixed `FacultySections.jsx` when opened via `/faculty/sections` without `:id`; re-seeded `acadflow.db` cleanly.
- Verified: `pytest -q` (286 passed), 5 targeted Vitest files (27/27 passed), `vite build` (7.71s).

## Next exact action (file names)
Await user review or `PUSH TO GITHUB` / `PUSH TO MAIN` command.

## Files touched
- `backend/app/api/v1/endpoints/leave.py`
- `frontend/src/pages/LandingPage.jsx`, `frontend/src/features/landing/landing.css`, `frontend/src/layouts/AppShell.jsx`, `frontend/src/pages/student/StudentHome.jsx`, `frontend/src/pages/faculty/FacultyHome.jsx`, `frontend/src/pages/faculty/FacultySections.jsx`, `frontend/src/pages/student/StudentLeave.jsx`, `frontend/src/pages/ProfilePage.jsx`, `frontend/src/pages/admin/AdminConsolePage.jsx`, `frontend/src/pages/__tests__/ProfilePage.test.jsx`
- `docs/HANDOFF.md`

## How to run tests
- `cd backend; python -m pytest -q` | `cd frontend; npm test -- --run` | `cd frontend; npm run build`

## Known issues
- 2 pre-existing Vitest failures from `main` (`PressureHeatmap.test.jsx`, `Intervention.test.jsx`).
