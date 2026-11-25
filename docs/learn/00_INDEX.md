# AcadFlow — Learning Curriculum

> **How to use this guide**
> Read one lesson per session. Each lesson builds on the previous one.
> When you say "next lesson", the agent reads this file, writes the next unchecked lesson,
> updates GLOSSARY.md, ticks the box here, and commits locally. Then it stops.
> Lessons are produced one per session.

---

## Reading Order & Checklist

| # | File | Topic | Done? |
|---|------|--------|-------|
| 0 | `lesson_00_big_picture.md` | Big picture — problem, roles, architecture, repo tour, how to run | - [ ] |
| 1 | `lesson_01_backend_foundations.md` | FastAPI app structure, routing, Pydantic, dependency injection, config, errors | - [ ] |
| 2 | `lesson_02_data_layer.md` | PostgreSQL, SQLAlchemy models & relationships, Alembic, ER diagram, MongoDB & Redis | - [ ] |
| 3 | `lesson_03_auth_security.md` | Password hashing, JWT, lockout, rate limiting, CSRF/XSS, RBAC, audit log | - [ ] |
| 4 | `lesson_04_attendance_risk.md` | Buffer formula, risk score, bands, minimum-evidence rule, leave counting, workers, cache | - [ ] |
| — | `TRACES.md` | End-to-end flow traces (created after Lesson 4) | - [ ] |
| 5 | `lesson_05_notices.md` | Audience builder, filter resolution, scope rules, recipient snapshots, notifications | - [ ] |
| 6 | `lesson_06_timetable.md` | Data model, versions, clash detection, diff, publish flow, wizard | - [ ] |
| 7 | `lesson_07_leave_condonation.md` | Leave, condonation, interventions, needs-attention, upload preview & undo | - [ ] |
| 8 | `lesson_08_dean_admin.md` | Dean views, trends, admin configuration | - [ ] |
| 9 | `lesson_09_frontend.md` | React/Vite basics, routing, role menus, API client, TanStack Query, forms, calendar grid, login scene, a11y | - [ ] |
| 10 | `lesson_10_testing.md` | pytest fixtures, test groups, Vitest, demo_check.py | - [ ] |
| 11 | `lesson_11_gaps_honesty.md` | Implemented vs planned (ML, Docker, CI), known limitations, how to present them | - [ ] |
| 12 | `lesson_12_viva_prep.md` | 2-min & 5-min pitch, demo script, 50 Q&A, weak points | - [ ] |

---

## Prerequisites You Already Have
- Java and data structures — you understand OOP, collections, algorithms.
- Basic Python — you can read Python syntax.
- Basic JavaScript — you can read JS/JSX.

## What You Will Learn
- How a real production web API is structured (FastAPI / Python).
- How databases are modelled and migrated safely (SQLAlchemy / Alembic).
- How identity and permissions work (JWT, RBAC).
- How the frontend talks to the backend (React, TanStack Query).
- How to test a full-stack application.
- How to present and defend an engineering project in a viva.

---

*Last updated: Lesson 0 written.*
