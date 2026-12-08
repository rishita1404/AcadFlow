# AcadFlow Handoff

## Branch & Status
- Branch: `feature/ux-overhaul` (local only, never push/pull/fetch)
- Latest changes:
  - Hero upgraded (`LandingPage.jsx`, `landing.css`): added the lazy-loaded 3D `ProductScene` (reused read-only from login), Fraunces `<em>` accent headline, and capability pills (`Notices`, `Timetable`, `Attendance buffer`, `Early warnings`).
  - Feature 01 full-screen visibility (`LandingPage.jsx`, `landing.css`): increased `.landing-trigger:first-child` to `90vh` and tuned `IntersectionObserver` to `rootMargin: '-40% 0px -40% 0px'` so Feature `01 / 06` stays pinned full-screen cleanly before advancing to `02 / 06`.

## Verification
- `npx vitest run src/pages/__tests__/LandingPage.test.jsx src/pages/__tests__/ProfilePage.test.jsx src/pages/__tests__/LoginPage.test.jsx`: 3 files, 23 tests passed.
- `npm run build`: succeeded.
