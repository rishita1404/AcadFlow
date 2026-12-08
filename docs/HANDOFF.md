# AcadFlow — Session Handoff

## Current phase
Setup (`feature/ux-overhaul` branch initialization & governance docs)

## Step in progress
Setup task complete (awaiting next UX overhaul instruction)

## Done
- Created `docs/AGENT_RULES.md` with local-only, push-gate, frozen-login, theme, quality, handoff, and low-quota rules.
- Created `docs/FROZEN.md` listing every login page file, style, test, asset/font, shared component, and CSS token used by login.
- Captured baseline login screenshot at `docs/evidence/frozen/login-baseline.png` (1440x900 desktop).
- Created `docs/HANDOFF.md`.
- Created local branch `feature/ux-overhaul` from `main` and committed setup deliverables locally.

## Next exact action (file names)
Wait for the user's next numbered UX overhaul step. Before editing any UI file, check `docs/FROZEN.md` to ensure no frozen login files or tokens are altered without scoping.

## Files touched
- `docs/AGENT_RULES.md` (created)
- `docs/FROZEN.md` (created)
- `docs/evidence/frozen/login-baseline.png` (created)
- `docs/HANDOFF.md` (created)

## Decisions made
- Branched `feature/ux-overhaul` locally from `main` (`1ca53a7`).
- No application code, tests, migrations, or `.env` files were modified during setup.
- All `docs/FROZEN.md` token dependencies were extracted directly from `frontend/src/features/auth/auth.css`, `ProductScene.css`, `Dialog.jsx`, and `Button.jsx`.

## How to run tests
- **Backend (pytest):**
  ```powershell
  cd backend
  pytest -q
  ```
- **Frontend (vitest):**
  ```powershell
  cd frontend
  npm test -- --run
  ```
- **Demo smoke check:**
  ```powershell
  python scripts/demo_check.py
  ```

## Known issues
- None introduced in this setup task.

## Notes for the next model
- Read `docs/AGENT_RULES.md` and `docs/FROZEN.md` before making any changes.
- Stay on local branch `feature/ux-overhaul`. Never run `git push`, `git pull`, or `git fetch` unless explicitly commanded (`PUSH TO GITHUB` or `PUSH TO MAIN`).
- Update `docs/PROGRESS.md` and `docs/HANDOFF.md` and commit locally after every numbered step.
