# AcadFlow Handoff

## Branch & Status
- Branch: `feature/ux-overhaul` (local only, never push/pull/fetch)
- Latest changes:
  - Fixed login stuck-loading bug (`providers.jsx`, `AppShell.jsx`): `QueryCacheSync` now clears `queryClient` only on logout/user switch (`prevIdRef.current !== null && prevIdRef.current !== nextId`), never on initial `null -> user` login mount.
  - Landing page header & scroll (`LandingPage.jsx`, `landing.css`): added `BookOpen` logo badge next to `AcadFlow`; reduced feature triggers (`45vh`, first `55vh`), `300ms` transitions, and `rootMargin: '-25% 0px -25% 0px'`.
  - Dark green text contrast (`tokens.css`): changed `--ok-fg` from `#0D1B2A` to `#FFFDF5`.
  - Tasks detail (`StudentAssignmentDetail.jsx`): shows `Submitted` badge and filters out synthetic `missed` rows once a real submission exists.
  - Faculty nav & Leave Inbox (`AppShell.jsx`, `FacultyLeaveInbox.jsx`): removed `Sections` tab from `FACULTY_NAV` and parsed/displayed Duty Leave details (`Event`, `Organizer`, `Duty`, `Notes`).
  - Optional notice PDF upload (`notices.py`, `endpoints.js`, `ComposeNotice.jsx`): added `POST /notices/upload` and `GET /notices/files/{filename}` plus optional PDF upload alongside the link field.
  - Audit log visibility (`admin_console.py`, `admin.py`): falls back to `audit_logger.get_recent_events()` when `audit_log` SQL table has 0 rows.

## Verification
- `npx vitest run src/pages/__tests__/LandingPage.test.jsx src/pages/__tests__/ProfilePage.test.jsx src/pages/__tests__/LoginPage.test.jsx src/pages/__tests__/AdminConsolePage.test.jsx src/pages/__tests__/ComposeNotice.test.jsx`: 5 files, 29 tests passed.
- `npm run build`: succeeded.
