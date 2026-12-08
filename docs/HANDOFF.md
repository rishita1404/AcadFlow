# AcadFlow Handoff

## Branch & Status
- Branch: `feature/ux-overhaul` (local only, never push/pull/fetch)
- Latest changes:
  - Standalone Hero section (`LandingPage.jsx`, `landing.css`): moved `.landing-hero-section` out of `.landing-sticky-stage` into its own section above `#features` so it scrolls naturally and can never overlap feature texts (`01..06`) or squeeze `.cf-stage`.
  - Added `flex-shrink: 0` on `.cf-stage` so the 3D coverflow cards always render at full width (`500–600px`).
  - Left rail (`.landing-rail`) only appears while browsing features `01..06` (`activeIndex >= 0 && activeIndex < FEATURES.length`).
  - Global `QueryCacheSync` in `providers.jsx` clears React Query cache whenever `user?.id` changes.

## Verification
- `npx vitest run src/pages/__tests__/LandingPage.test.jsx src/pages/__tests__/ProfilePage.test.jsx src/pages/__tests__/LoginPage.test.jsx`: 3 files, 23 tests passed.
- `npm run build`: succeeded.
