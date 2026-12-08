# AcadFlow Handoff

## Branch & Status
- Branch: `feature/ux-overhaul` (local only, never push/pull/fetch)
- Latest changes:
  - Enforced hard deadline on `StudentAssignmentDetail.jsx`: `isClosed` now checks both `is_active === false` and `nowMs > dueMs + graceHours * 3600 * 1000`, hiding the submission form and showing `Submissions Closed` once the hard deadline passes (matching backend `submissions.py`).

## Verification
- `npx vitest run src/pages/__tests__/LandingPage.test.jsx src/pages/__tests__/ProfilePage.test.jsx src/pages/__tests__/LoginPage.test.jsx`: 3 files, 23 tests passed.
- `npm run build`: succeeded.
