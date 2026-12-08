# AcadFlow — Session Handoff

## Current phase
Scroll-Driven Vertical 3D Coverflow Landing Page (`feature/ux-overhaul`)

## Step in progress
Complete (Larger vertical 3D cards, warm header/footer, tests & build verified)

## Done
- Updated `frontend/src/features/landing/landing.css`:
  - Cards move vertically (`translate3d(0, ±250px/±400px, -150px/-300px) rotateX(±24deg/±34deg)`) and are larger (`clamp(520px, 42vw, 640px)` × `430px`) with fuller stage width (`padding: 0 56px`).
  - Header (`var(--surface)`) and final Roles/Footer section (`var(--bg)`) match the app's warm light background while framing the dark 3D stage.
- Verified: `LandingPage.test.jsx` (4/4), `LoginPage.test.jsx` (15/15), `vite build` (`6.22s`, JS `1,343.97 kB` / `334.70 kB` gzip, CSS `33.74 kB` / `6.84 kB` gzip); `/login`, `router.jsx`, and API untouched.

## Next exact action (file names)
Await user review or `PUSH TO GITHUB` / `PUSH TO MAIN` command.

## Files touched
- `frontend/src/features/landing/landing.css`, `docs/HANDOFF.md`

## How to run tests
- `cd backend; python -m pytest -q` | `cd frontend; npm test -- --run` | `cd frontend; npm run build`

## Known issues
- 2 pre-existing Vitest failures from `main` (`PressureHeatmap.test.jsx`, `Intervention.test.jsx`).
