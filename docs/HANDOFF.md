# AcadFlow — Session Handoff

## Current phase
Scroll-Driven Coverflow Landing Page (`feature/ux-overhaul`)

## Step in progress
Complete (Dark navy scroll-driven 3D coverflow landing page at `/` verified)

## Done
- Replaced landing page with full-screen, scroll-driven 3D coverflow (`LandingPage.jsx`, `LandingCards.jsx`, `landing.css`), deleting old `LandingScenes.jsx`.
- Dark navy (`var(--ink-900)`), cream (`var(--on-dark)`), muted cream (`var(--sand)`), light cards (`var(--surface)`), `IntersectionObserver` + `scroll-snap-type: y proximity`, fixed `data-pos` 3D transforms (`-2|-1|0|1|2|hidden` + `hero-0..5`), left progress rail `01..06`, final Roles table, and `prefers-reduced-motion` stacked fallback.
- Verified: `LandingPage.test.jsx` (4/4), `LoginPage.test.jsx` (15/15), `vite build` (`6.24s`, JS `1,343.97 kB` / `334.70 kB` gzip, CSS `33.25 kB` / `6.76 kB` gzip); `/login`, `router.jsx`, and API untouched.

## Next exact action (file names)
Await user review or `PUSH TO GITHUB` / `PUSH TO MAIN` command.

## Files touched
- `frontend/src/features/landing/LandingCards.jsx`, `frontend/src/features/landing/landing.css`, `frontend/src/pages/LandingPage.jsx`, `frontend/src/pages/__tests__/LandingPage.test.jsx`, `docs/HANDOFF.md`
- Deleted: `frontend/src/features/landing/LandingScenes.jsx`

## How to run tests
- `cd backend; python -m pytest -q` | `cd frontend; npm test -- --run` | `cd frontend; npm run build`

## Known issues
- 2 pre-existing Vitest failures from `main` (`PressureHeatmap.test.jsx`, `Intervention.test.jsx`).
