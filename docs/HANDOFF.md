# AcadFlow — Session Handoff

## Current phase
Production Admin Console (`feature/ux-overhaul`)

## Step in progress
Complete (Admin Console backend, 10-section frontend, tests & `demo_check.py` verified)

## Done
- Migrations & Auth: Added `is_active`, `must_change_password` (`UserModel`), `sections_json` (`CourseModel`), policy/timetable defaults (`RiskConfigModel`) in `013_admin_console.py`; blocked deactivated logins (`auth.py`, `deps.py`); cleared `must_change_password` on password change (`me.py`) with `AppShell.jsx` route guard.
- Backend (`admin_console.py` mounted in `admin.py`): Added `Action.ADMIN_MANAGE` endpoints for Overview, System Health, Users (paginated, create with 1-time temp pw, self/last-admin guardrails, bulk actions, CSV import/export), Departments, Courses & Sections, Assignments Hub (staff, mentor CSV, impact preview), Rooms, Risk & Policies (validation, dry-run impact preview, version history, diff, restore), Circulars, and Audit Log (paged, PII-redacted, CSV export).
- Frontend: Added `adminConsoleApi` (`endpoints.js`), `AdminConsolePage.jsx` with 10-section secondary nav + section modules (`AdminOverviewSection.jsx`, `AdminUsersSection.jsx`, `AdminAcademicsSection.jsx`, `AdminGovernanceSection.jsx`), wired in `router.jsx`.
- Verified: `pytest -q` (286 passed), `scripts/demo_check.py` (12/12 passed), `AdminConsolePage.test.jsx` (3/3), `vitest run` (90 passed, 2 pre-existing `main` failures), `vite build` (6.89s), screenshots in `docs/evidence/admin/`.

## Next exact action (file names)
Await user review or `PUSH TO GITHUB` / `PUSH TO MAIN` command.

## Files touched
- `backend/alembic/versions/013_admin_console.py`, `backend/app/models/{user,course,risk}.py`, `backend/app/api/{deps,v1/endpoints/auth,v1/endpoints/me,v1/endpoints/admin,v1/endpoints/admin_console}.py`, `backend/tests/integration/test_admin_console.py`, `scripts/demo_check.py`
- `frontend/src/api/endpoints.js`, `frontend/src/layouts/AppShell.jsx`, `frontend/src/app/router.jsx`, `frontend/src/pages/admin/{AdminConsolePage.jsx,sections/*.jsx}`, `frontend/src/pages/__tests__/AdminConsolePage.test.jsx`
- `docs/evidence/admin/*.png`, `docs/HANDOFF.md`

## How to run tests
- `cd backend; python -m pytest -q` | `python scripts/demo_check.py` | `cd frontend; npm test -- --run` | `cd frontend; npm run build`

## Known issues
- 2 pre-existing Vitest failures from `main` (`PressureHeatmap.test.jsx`, `Intervention.test.jsx`).
