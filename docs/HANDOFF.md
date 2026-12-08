# AcadFlow Handoff

## Branch & Status
- Branch: `feature/ux-overhaul` (local only, never push/pull/fetch)
- Latest changes:
  - Removed Circulars / Circular Register sidebar links from all role navigation lists (`STUDENT_NAV`, `FACULTY_NAV`, `COORDINATOR_NAV`, `ADMIN_NAV`) in `frontend/src/layouts/AppShell.jsx`.

## Verification
- `npx vitest run src/pages/__tests__/ProfilePage.test.jsx src/pages/__tests__/LoginPage.test.jsx src/pages/__tests__/LandingPage.test.jsx`: 3 files, 23 tests passed.
- `npm run build`: succeeded.
