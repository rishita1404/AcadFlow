# AcadFlow — Glossary

> Every technical term used in the lessons, with a one-line definition and where it appears in this project.
> Updated with each lesson. Terms are sorted alphabetically within each letter group.

---

## A

**Alembic** — A database migration tool for SQLAlchemy. It tracks schema changes (like adding a column) as numbered Python scripts so the DB can be upgraded or rolled back safely.
*In project:* `backend/alembic/` — migration files; `backend/alembic.ini` — config.

**API (Application Programming Interface)** — A contract that says "send me this request, I will send back this response." Here the backend exposes a REST API over HTTP.
*In project:* All routes under `backend/app/api/v1/endpoints/`.

**API Router** — FastAPI's way of grouping related URL routes into one object that can be "mounted" at a prefix. Like Java's servlet or Spring's `@RequestMapping`.
*In project:* `backend/app/api/v1/router.py` — 20 routers assembled at `/api/v1`.

---

## B

**Background Worker** — A long-running coroutine that runs alongside the web server and does periodic work (e.g., recalculate risk every few minutes) without blocking web requests.
*In project:* `backend/app/workers/risk_worker.py`, `reminder_worker.py`, `missed_submission_worker.py`.

**bcrypt** — A password hashing algorithm designed to be slow on purpose, so brute-force attacks take years. Produces a string like `$2b$12$...`.
*In project:* `backend/app/core/security.py` (via `passlib`).

**Buffer (attendance)** — The number of additional classes a student can skip and still stay at or above the target attendance percentage (default 75%).
*In project:* `backend/app/services/buffer.py`, formula explained in Lesson 4.

---

## C

**CORS (Cross-Origin Resource Sharing)** — A browser security rule that blocks a web page from making requests to a different domain. The server must explicitly allow it.
*In project:* `backend/app/main.py` lines 27–33 — `CORSMiddleware` with `allow_origins=["*"]` (dev mode).

**CSRF (Cross-Site Request Forgery)** — An attack where a malicious site tricks a logged-in user's browser into making a request to your site. Mitigated with tokens or `SameSite` cookies.
*In project:* `backend/app/core/csrf.py`.

**Cache** — Temporarily storing the result of an expensive computation (e.g., risk score) so the next request gets it instantly without recomputing.
*In project:* Redis used for caching (see `backend/app/db/redis.py`), TanStack Query for frontend caching.

---

## D

**Dependency Injection (DI)** — Giving a function what it needs (like a database session) automatically, rather than making the function create it. FastAPI does this via `Depends()`.
*In project:* `backend/app/api/deps.py`, `backend/app/core/deps.py` — provide `db`, `current_user`.

**Docker** — A tool that packages an application and all its dependencies into a portable "container" that runs identically on any machine.
*In project:* `backend/Dockerfile`, `frontend/Dockerfile`, `docker-compose.yml` (defined but not required to run locally).

---

## E

**Endpoint** — One specific URL + HTTP method pair that the API handles. Example: `POST /api/v1/auth/login`.
*In project:* Each file in `backend/app/api/v1/endpoints/` contains multiple endpoints.

**Engine (SQLAlchemy)** — The object that knows how to connect to the database. Created once at startup, reused across requests.
*In project:* `backend/app/db/postgres.py` line 31 or 53 — creates `engine`.

---

## F

**FastAPI** — A modern Python web framework for building REST APIs. Faster than Flask, uses Python type hints to auto-generate docs.
*In project:* `backend/app/main.py` — `create_app()` returns a `FastAPI` instance.

**Foreign Key** — A column in one table that points to the primary key of another table. Enforces that the linked record must exist.
*In project:* e.g., `EnrolmentModel.student_id` → `UserModel.id`.

---

## H

**HTTP Methods** — Verbs that describe what the request does: `GET` = read, `POST` = create, `PUT/PATCH` = update, `DELETE` = delete.
*In project:* Used throughout `backend/app/api/v1/endpoints/`.

---

## J

**JWT (JSON Web Token)** — A base64-encoded, cryptographically signed string that proves who you are. The server creates it at login; the client sends it in every request header.
*In project:* `backend/app/core/tokens.py` — creates/decodes JWTs. `backend/app/core/security.py` — verifies.

---

## M

**Migration** — A script that changes the database schema (adds/removes tables or columns) in a controlled, versioned way. Alternative to dropping and recreating the DB.
*In project:* `backend/alembic/versions/` — numbered migration files.

**Middleware** — Code that runs on every request/response, before or after the route handler. Like an interceptor in Spring or a servlet filter in Java.
*In project:* `backend/app/core/middleware.py` — `SecurityHeadersMiddleware` adds security HTTP headers.

**Model (SQLAlchemy)** — A Python class whose attributes map to columns in a database table. The ORM translates Python operations into SQL.
*In project:* `backend/app/models/` — one file per domain entity (user, course, attendance, etc.).

**MongoDB** — A document-oriented (NoSQL) database that stores JSON-like documents. Used here for audit logs.
*In project:* `backend/app/db/mongo.py` — optional; falls back gracefully if not running.

---

## O

**ORM (Object-Relational Mapper)** — A library that lets you work with database rows as Python objects. No raw SQL needed for most operations.
*In project:* SQLAlchemy is the ORM used throughout the backend.

---

## P

**Pydantic** — A Python library for data validation using type hints. Used in FastAPI to validate request bodies and shape response JSON.
*In project:* `backend/app/schemas/` — all schema classes inherit from Pydantic's `BaseModel`.

**Primary Key** — A column (or set of columns) that uniquely identifies a row in a table. Usually an auto-incrementing integer `id`.
*In project:* e.g., `UserModel.id`.

---

## R

**RBAC (Role-Based Access Control)** — A permission system where users are assigned roles (Student, Faculty, Admin…), and each role has a set of allowed actions.
*In project:* `backend/app/core/authorization.py` — `ROLE_CAPABILITIES` dict, `can_access()`, `verify_access()`.

**React** — A JavaScript library for building user interfaces from reusable "components". Each component is a function that returns HTML-like JSX.
*In project:* `frontend/src/` — all `.jsx` files.

**Redis** — An in-memory key-value store used as a cache or message broker. Very fast (microsecond reads).
*In project:* `backend/app/db/redis.py` — optional; risk scores and sessions can be cached here.

**REST (Representational State Transfer)** — An architectural style for APIs: each URL represents a resource; HTTP methods describe what to do with it.
*In project:* All backend routes follow REST conventions.

**Risk Score** — A number 0–100 representing academic risk for a student, computed from attendance, assignment submission, and deadline behaviour.
*In project:* `backend/app/services/risk_data.py` — deterministic rule-based computation.

---

## S

**Schema (Pydantic)** — A class that defines the expected shape of JSON data coming in (request body) or going out (response). Pydantic validates and serialises automatically.
*In project:* `backend/app/schemas/` — e.g., `UserOut`, `LeaveRequestCreate`.

**Seed Data** — Realistic fake data inserted into the database so the app can be demonstrated without real student records.
*In project:* `scripts/seed_data.py` — creates users, courses, attendance, timetable, etc.

**Session (SQLAlchemy)** — A unit-of-work object that tracks all changes to database objects until you call `commit()`. Like a shopping cart for DB operations.
*In project:* Created per request via `Depends(get_db)` in `backend/app/core/deps.py`.

**SQLAlchemy** — A Python SQL toolkit and ORM. Provides both raw SQL and ORM-style access to relational databases.
*In project:* Used throughout `backend/app/models/` and all endpoint files.

**SQLite** — A lightweight, file-based relational database (no server needed). Used here as the default development DB (`backend/acadflow.db`).
*In project:* `backend/app/db/postgres.py` lines 46–68 — fallback when PostgreSQL is unavailable.

---

## T

**TanStack Query (React Query)** — A React library that handles fetching, caching, synchronising and updating server data. Prevents redundant API calls.
*In project:* `frontend/src/app/providers.jsx` — wraps the app with `QueryClientProvider`.

**Token** — See **JWT**. In this project, the access token is returned on login and must be sent as `Authorization: Bearer <token>` on every protected request.
*In project:* `backend/app/core/tokens.py`.

---

## V

**Vite** — A fast front-end build tool and dev server for React/Vue/etc. Replaces Webpack. Hot-reloads the browser when you save a file.
*In project:* `frontend/vite.config.js` — config; `frontend/package.json` — `"dev": "vite"`.

---

*Updated after: Lesson 0*
