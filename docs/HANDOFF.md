# AcadFlow — Session Handoff

## Current phase
UX Overhaul (`feature/ux-overhaul`)

## Step in progress
Step 1 (Audit) complete → Starting Step 2 (Patterns & Shared Components)

## Done
- **Setup (`12617cb`)**: Created `docs/AGENT_RULES.md`, `docs/FROZEN.md`, `docs/evidence/frozen/login-baseline.png`, `docs/HANDOFF.md`, and branched `feature/ux-overhaul` from `main`.
- **Step 1 (Audit)**:
  - Audited all routes and roles in `docs/UX_AUDIT.md` (card counts, nested card counts, 5-task click counts per role, contrast/button issues).
  - Captured 23 baseline screenshots in `docs/evidence/ux-overhaul/before/*.png` at 1440×900.
  - Verified baseline tests: backend `pytest -q` 277/277 passed; frontend `vite build` succeeded; `vitest` 76/78 passed (2 pre-existing failures in `PressureHeatmap.test.jsx` and `Intervention.test.jsx`).

## Next exact action (file names)
**Step 2 (Patterns):**
1. Write `docs/UI_PATTERNS.md` documenting the 4-figure summary strip, flat list/table vs card rules, section dividers, page anatomy, dashboard priority, table features, form layout, and toast/confirm feedback.
2. Implement shared UI components under `frontend/src/components/ui/`:
   - `PageHeader.jsx`, `SummaryStrip.jsx`, `Section.jsx`, `DataTable.jsx`, `Tabs.jsx`, `Drawer.jsx`, `Toast.jsx`, `ConfirmDialog.jsx`, `FormField.jsx` (and check existing `Skeleton.jsx`, `Button.jsx`, `Dialog.jsx` — keeping `Dialog.jsx` and `Button.jsx` backward-compatible for frozen `AuthDialogs.jsx`!).

## Files touched
- `docs/UX_AUDIT.md` (created)
- `docs/evidence/ux-overhaul/before/*.png` (23 screenshots created)
- `docs/PROGRESS.md` (updated)
- `docs/HANDOFF.md` (updated)

## Decisions made
- Recreated local `backend/acadflow.db` via `scripts/seed_data.py --reset` after encountering a malformed SQLite schema (`orphan index` on `notices`) from the pulled DB; kept `backend/acadflow.db` unstaged (gitignored/excluded from feature commits).
- Kept existing `Dialog.jsx` and `Button.jsx` props backward-compatible so `docs/FROZEN.md` login files render pixel-identically.

## How to run tests
- **Backend (pytest):** `cd backend; pytest -q` (currently 277 passed)
- **Frontend (vitest):** `cd frontend; npm test -- --run` (currently 76 passed, 2 pre-existing failures)
- **Frontend build:** `cd frontend; npm run build`

## Known issues
- 2 pre-existing Vitest failures from `main` before UX overhaul:
  1. `src/components/__tests__/PressureHeatmap.test.jsx`: expects `'SRS Review due in 2 days'`, DOM renders `'SRS Review due in 2 days (2 x 0.5)'`.
  2. `src/components/__tests__/Intervention.test.jsx`: `InterventionModal` submit spy assertion fails.

## Notes for the next model
- Never edit files in `docs/FROZEN.md` or alter login CSS tokens without scoping.
- Commit locally after each numbered step (`Step 2`, `Step 3`, etc.).
