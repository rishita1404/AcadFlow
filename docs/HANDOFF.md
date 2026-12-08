# AcadFlow Handoff

## Branch & Status
- Branch: `feature/ux-overhaul` (local only, never push/pull/fetch)
- Latest changes:
  - Original 3D Hero Workspace Stack (`LandingPage.jsx`, `landing.css`): replaced `ProductScene` import with a custom mouse-reactive 3-layer CSS 3D card stack (Timetable v3 back card, Department Operations live pulse front card, Leave & DL/ML dark-navy badge) in the Holst palette.
  - Feature 01 full-screen visibility (`LandingPage.jsx`, `landing.css`): `90vh` first trigger + `rootMargin: '-40% 0px -40% 0px'`.

## Verification
- `npx vitest run src/pages/__tests__/LandingPage.test.jsx src/pages/__tests__/ProfilePage.test.jsx src/pages/__tests__/LoginPage.test.jsx`: 3 files, 23 tests passed.
- `npm run build`: succeeded.
