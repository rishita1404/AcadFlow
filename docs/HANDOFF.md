# AcadFlow Handoff

## Branch & Status
- Branch: `feature/ux-overhaul` (local only, never push/pull/fetch)
- Latest changes:
  - Fixed `/me/tasks` (`backend/app/api/v1/endpoints/me.py`): excluded `SubmissionModel.status == "missed"` when marking assignments `submitted=True`, so missed assignments no longer appear under the Submitted tab.
  - Restored `--ok-fg: #0D1B2A` in `tokens.css` so SummaryStrip counts on light `--surface` cards remain visible, and set `color: var(--on-dark)` directly on dark-green `var(--ok-bg)` badges/buttons (`StudentTasks.jsx`, `StudentAssignmentDetail.jsx`, `NotificationsPage.jsx`).

## Verification
- `npx vitest run src/pages/__tests__/LandingPage.test.jsx src/pages/__tests__/ProfilePage.test.jsx src/pages/__tests__/LoginPage.test.jsx`: 3 files, 23 tests passed.
- `npm run build`: succeeded.
