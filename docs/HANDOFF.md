# AcadFlow — Session Handoff

## Current phase
UX Overhaul + Static Landing Page (`feature/ux-overhaul`)

## Step in progress
Complete (Static landing page at `/`, UX overhaul Steps 1–6 verified)

## Done
- UX Overhaul Steps 1–6 (`12617cb`..`2fc8902`).
- Static Landing Page (`/`):
  - Created `LandingPage.jsx`, `LandingScenes.jsx`, `landing.css`, and `LandingPage.test.jsx`.
  - Wired `/` in `router.jsx` to show `LandingPage` when logged out and redirect to role dashboard when signed in; `/login` untouched.
  - Captured screenshots in `docs/evidence/landing/` (`landing_hero.png`, `landing_features.png`, `landing_roles.png`, `landing_full.png`).
  - Verified `LandingPage.test.jsx` (3/3), `LoginPage.test.jsx` (15/15), `ContrastAudit.test.jsx` (2/2), `vite build` (9.67s), CLS `0.0015`, and frozen `/login` header/footer 0px diff.

## Next exact action (file names)
Await user review or `PUSH TO GITHUB` / `PUSH TO MAIN` command.

## Files touched
- `frontend/src/pages/LandingPage.jsx`, `frontend/src/features/landing/LandingScenes.jsx`, `frontend/src/features/landing/landing.css`, `frontend/src/app/router.jsx`, `frontend/src/pages/__tests__/LandingPage.test.jsx`, `docs/evidence/landing/*.png`, `docs/HANDOFF.md`

## How to run tests
- `node scripts/check-contrast.mjs` | `cd backend; pytest -q` | `cd frontend; npm test -- --run` | `cd frontend; npm run build`

## Known issues
- 2 pre-existing Vitest failures from `main` (`PressureHeatmap.test.jsx`, `InterventionModal` spy in `Intervention.test.jsx`).
