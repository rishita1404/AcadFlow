# AcadFlow — Session Handoff

## Current phase
3 Departments + Department-wise Circulars (`feature/ux-overhaul`)

## Step in progress
Complete (3 departments seeded, Circulars backend/UI/tests & `demo_check.py` verified)

## Done
- Seed (`scripts/seed_data.py`, `docs/DEMO_ACCOUNTS.md`): 3 departments (`CSE`, `ECE`, `ME`), each with dean (`coordinator@acadflow.edu`, `dean_ece@acadflow.edu`, `dean_me@acadflow.edu`), 3 faculty (including mentor & course coordinator), ~40 students across Sections A & B, 3+ courses, rooms, and published timetable.
- Backend: Added `CircularModel`, `CircularDepartmentModel`, `CircularRecipientModel`, `CircularRevisionModel` (`012_circulars.py`), `Action` permissions in `authorization.py`, and `/circulars` endpoints (`preview`, `create`, `feed`, `register`, `detail`, `read`, `update`, `withdraw`, `meta`) with `PERM_403` scope checks, `DEPT_CODE/YEAR/NNN` numbering, plain-text stripping, revisions, notifications, daily rate limit, and audit entries.
- Frontend: Added `circularsApi` (`endpoints.js`), `CircularsFeedPage.jsx` (`/circulars`), `CircularRegisterPage.jsx` (`/circulars/register` with composer, live recipient count, preview, edit history, withdraw), nav links (`AppShell.jsx`), and routes (`router.jsx`).
- Verified: `pytest -q` (283 passed), `scripts/demo_check.py` (11/11 passed), `CircularsPages.test.jsx` (2/2), `vitest run` (87 passed, 2 pre-existing failures from `main`), `vite build` (9.50s), screenshots in `docs/evidence/circulars/`.

## Next exact action (file names)
Await user review or `PUSH TO GITHUB` / `PUSH TO MAIN` command.

## Files touched
- `scripts/seed_data.py`, `scripts/demo_check.py`, `docs/DEMO_ACCOUNTS.md`, `docs/evidence/circulars/*.png`, `docs/HANDOFF.md`
- `backend/app/models/circular.py`, `backend/app/models/__init__.py`, `backend/alembic/versions/012_circulars.py`, `backend/app/core/authorization.py`, `backend/app/api/v1/endpoints/circulars.py`, `backend/app/api/v1/router.py`, `backend/tests/integration/test_circulars.py`
- `frontend/src/api/endpoints.js`, `frontend/src/pages/CircularsFeedPage.jsx`, `frontend/src/pages/CircularRegisterPage.jsx`, `frontend/src/layouts/AppShell.jsx`, `frontend/src/app/router.jsx`, `frontend/src/pages/__tests__/CircularsPages.test.jsx`

## How to run tests
- `cd backend; python -m pytest -q` | `python scripts/demo_check.py` | `cd frontend; npm test -- --run` | `cd frontend; npm run build`

## Known issues
- 2 pre-existing Vitest failures from `main` (`PressureHeatmap.test.jsx`, `Intervention.test.jsx`).
