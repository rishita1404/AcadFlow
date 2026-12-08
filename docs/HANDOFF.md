# AcadFlow Handoff

## Branch & Status
- Branch: `feature/ux-overhaul` (local only, never push/pull/fetch)
- Latest changes:
  - Route-level code splitting (`frontend/src/app/router.jsx`) and vendor chunking (`frontend/vite.config.js`): converted 45 role/feature pages to `React.lazy` with `<Suspense fallback={<RouteFallback />}>` while keeping `LandingPage`, `LoginPage`, `ForbiddenPage`, and `AppShell` eager. Split `react-vendor`, `query-vendor`, and `icons` into cacheable chunks.
  - Main entry bundle reduced from `1,349.42 kB` (`335.90 kB` gzip) to `92.32 kB` (`24.10 kB` gzip); heavy routes like `DeanTrends` (`391.95 kB`) now load only on demand.

## Verification
- `npx vitest run src/pages/__tests__/LandingPage.test.jsx src/pages/__tests__/ProfilePage.test.jsx src/pages/__tests__/LoginPage.test.jsx src/pages/__tests__/AdminConsolePage.test.jsx`: 4 files, 26 tests passed.
- `npm run build`: succeeded.
