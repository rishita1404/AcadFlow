# AcadFlow Handoff

## Branch & Status
- Branch: `feature/ux-overhaul` (local only, never push/pull/fetch)
- Latest changes:
  - Global query cache sync (`providers.jsx`): added `QueryCacheSync` inside `AuthProvider` to call `queryClient.clear()` whenever `user?.id` changes (across logout, login, or role/user switches) so stale Dean/Coordinator data can never appear in Student views.
  - Hero layout & card styling (`LandingPage.jsx`, `landing.css`): replaced absolute left/right hero positioning with `.landing-hero-grid` (removing the empty center gap) and styled `.hero-panel-*` classes to match the JSX.
  - Faster, smoother scroll (`LandingPage.jsx`, `landing.css`): reduced `.landing-trigger` height to `48vh`, card transitions to `380ms`, `IntersectionObserver` to `threshold: 0.05, rootMargin: '-18% 0px -18% 0px'`, and hid `.landing-rail` on the final Roles/Footer section.
  - Single-viewport Roles & Amazon footer (`landing.css`): compacted `.landing-roles-screen`, `.landing-roles-table`, and `.amazon-footer` to fit cleanly inside one viewport.

## Verification
- `npx vitest run src/pages/__tests__/LandingPage.test.jsx src/pages/__tests__/ProfilePage.test.jsx src/pages/__tests__/LoginPage.test.jsx`: 3 files, 23 tests passed.
- `npm run build`: succeeded.
