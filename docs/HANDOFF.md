# AcadFlow Handoff

## Branch & Status
- Branch: `feature/ux-overhaul` (local only, never push/pull/fetch)
- Latest changes:
  - Fixed Feature 01 full-screen scroll window (`landing.css`): adjusted `.landing-triggers` offset to `calc(-65vh + var(--topbar-h))` and `.landing-trigger:first-child` height to `75vh` so Feature `01 / 06` stays pinned full-screen cleanly before advancing to `02 / 06`.

## Verification
- `npx vitest run src/pages/__tests__/LandingPage.test.jsx`: 1 file, 4 tests passed.
- `npm run build`: succeeded.
