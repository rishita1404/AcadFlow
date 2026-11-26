# AcadFlow Learning Curriculum

This curriculum teaches the project in a viva-friendly order. Begin with Lesson 0, then continue one lesson per session. **Lessons are produced one per session.** Each session should write only the next unchecked lesson, update `GLOSSARY.md`, tick that lesson here, commit locally, and stop. Never push this repository.

## Reading order and checklist

- [x] Lesson 0 — `lesson_00_big_picture.md`: problem, roles, architecture, repository tour, local startup
- [x] Lesson 1 — `lesson_01_backend_foundations.md`: FastAPI structure, routes, Pydantic, dependency injection, config, errors
- [x] Lesson 2 — `lesson_02_data_layer.md`: PostgreSQL, SQLAlchemy, relationships, transactions, Alembic, MongoDB, Redis
- [x] Lesson 3 — `lesson_03_auth_security.md`: password storage, tokens, lockout, rate limits, CSRF, XSS, permissions and audit
- [x] Lesson 4 — `lesson_04_attendance_risk.md`: attendance buffer, risk score, evidence threshold, leave, worker and cache behavior
- [x] Create `TRACES.md` after Lesson 4: the eight requested action traces, each with exact file/function steps and a Mermaid sequence diagram
- [ ] Lesson 5 — `lesson_05_notices.md`: audience building, filters, scopes, recipient snapshots, notifications, read tracking and deadlines
- [ ] Lesson 6 — `lesson_06_timetable.md`: data model, versions, clash detection, diffs, publishing and wizard
- [ ] Lesson 7 — `lesson_07_leave_condonation.md`: leave, condonation, interventions, needs-attention, upload preview and undo
- [ ] Lesson 8 — `lesson_08_dean_admin.md`: dean views, trends and admin configuration
- [ ] Lesson 9 — `lesson_09_frontend.md`: React, Vite, routing, menus, API client, query cache, forms, calendar, login scene and accessibility
- [ ] Lesson 10 — `lesson_10_testing.md`: pytest fixtures, test groups, Vitest and `scripts/demo_check.py`
- [ ] Lesson 11 — `lesson_11_gaps_honesty.md`: implemented versus planned work, limits and honest presentation
- [ ] Lesson 12 — `lesson_12_viva_prep.md`: short and long project explanations, demo, 50 questions and answers, weak points

## How to use the lessons

You know Java and data structures, with basic Python and JavaScript. New terms will be defined the first time they appear and explained with plain-language analogies. Every code claim should be checked against the current repository and include a path and line number. A planned feature is not evidence that it is implemented. Unknown behavior must be marked **NOT VERIFIED**. Do not copy secrets into the lessons.

The source repository is `C:\Users\rishi\OneDrive\Desktop\AcadFlow`. Learning files belong only in `docs/learn/`. Keep each lesson under about 3,500 words. Leave checkboxes unchecked until their lesson is completed.
