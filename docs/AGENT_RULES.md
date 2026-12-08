1. Local only: never git push, pull or fetch, and never touch remotes or CI. Work on branch feature/ux-overhaul and commit locally after each step.
2. Push only when I type "PUSH TO GITHUB" (current branch) or "PUSH TO MAIN" (merge, then push main). Before pushing: tests pass, no .env, secrets, *.db, .pgdata or node_modules among pushed files, and show git status and the commit list. Never force push.
3. Do not edit .env files. Local databases and synthetic data only.
4. The login page is frozen (files in docs/FROZEN.md). Shared changes must leave it identical.
5. Reuse existing theme tokens, fonts and components. No new colours, fonts or libraries. Desktop only. Supportive wording.
6. Existing tests keep passing. New endpoints use the central permission check, with 403 tests and audit entries.
7. After each step: commit, and update docs/HANDOFF.md (under 40 lines, replace the content, do not append history). If a step is incomplete, commit it as "WIP: <what is left>".
8. If you may run out of quota: stop, make the code consistent, update HANDOFF.md, commit, and tell me.
9. Keep replies short. Do not paste code or file contents. Open only the files a step needs and do not re-read files already read.
