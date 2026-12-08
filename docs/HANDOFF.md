# AcadFlow — Session Handoff

## Current phase
Profile Page & Top-Bar User Menu (`feature/ux-overhaul`)

## Step in progress
Complete (Profile page `/profile`, User Menu, backend endpoints & tests verified)

## Done
- Backend: Added `phone` & `token_version` to `UserModel` (`011_user_phone_token_version.py`), JWT `tv` revocation in `auth.py`/`deps.py`, and `GET /me/profile`, `PATCH /me/profile`, `POST /me/change-password`, `POST /me/sign-out-all` in `me.py` with `PERM_403` scope checks, rate limiting, and audit entries.
- Frontend: Added `profileApi` (`endpoints.js`), `PreferencesPanel.jsx`, `ProfilePage.jsx` (`/profile` with `Overview` & `Account` tabs for student, faculty, dean, admin), and top-bar User Menu (`AppShell.jsx`, role switcher, Profile, Preferences, Sign out).
- Evidence: Captured screenshots in `docs/evidence/profile/`.
- Verified: `pytest -q` (280 passed), `ProfilePage.test.jsx` (4/4), `vitest run` (85 passed, 2 pre-existing failures from `main`), `vite build` (5.22s).

## Next exact action (file names)
Await user review or `PUSH TO GITHUB` / `PUSH TO MAIN` command.

## Files touched
- `backend/app/models/user.py`, `backend/alembic/versions/011_user_phone_token_version.py`, `backend/app/api/deps.py`, `backend/app/api/v1/endpoints/auth.py`, `backend/app/api/v1/endpoints/me.py`, `backend/tests/integration/test_profile.py`
- `frontend/src/api/endpoints.js`, `frontend/src/components/PreferencesPanel.jsx`, `frontend/src/pages/student/StudentPreferences.jsx`, `frontend/src/pages/ProfilePage.jsx`, `frontend/src/components/ui/Input.jsx`, `frontend/src/layouts/AppShell.jsx`, `frontend/src/app/router.jsx`, `frontend/src/pages/__tests__/ProfilePage.test.jsx`
- `docs/evidence/profile/*.png`, `docs/HANDOFF.md`

## How to run tests
- `cd backend; python -m pytest -q` | `cd frontend; npm test -- --run` | `cd frontend; npm run build`

## Known issues
- 2 pre-existing Vitest failures from `main` (`PressureHeatmap.test.jsx`, `Intervention.test.jsx`).
