# AcadFlow — Session Handoff

## Current phase
Scroll-Driven Vertical 3D Coverflow Landing Page (`feature/ux-overhaul`)

## Step in progress
Complete (Header/footer warm tokens, visible before/after cards, tests & build verified)

## Done
- Updated `frontend/src/features/landing/landing.css`:
  - Header (`var(--bg)`) and footer bar (`var(--surface)` with `var(--border)`) match the app's warm Holst palette.
  - Tuned `.cf-stage` height (`360px`) and `data-pos="-1"` / `"1"` (`±195px`, `opacity: 0.65`, `scale(0.78)`) so the before and after feature cards are clearly visible above and below the active card.
- Verified: `LandingPage.test.jsx` (4/4), `vite build` (`6.05s`, JS `1,343.97 kB` / `334.70 kB` gzip, CSS `33.81 kB` / `6.85 kB` gzip); `/login`, `router.jsx`, and API untouched.

## Next exact action (file names)
Await user review or `PUSH TO GITHUB` / `PUSH TO MAIN` command.

## Files touched
- `frontend/src/features/landing/landing.css`, `docs/HANDOFF.md`

## How to run tests
- `cd backend; python -m pytest -q` | `cd frontend; npm test -- --run` | `cd frontend; npm run build`

## Known issues
- 2 pre-existing Vitest failures from `main` (`PressureHeatmap.test.jsx`, `Intervention.test.jsx`).
