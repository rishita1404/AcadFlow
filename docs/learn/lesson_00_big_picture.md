# Lesson 0 — Big Picture

## A. Goal
After this lesson you will be able to:
- Explain **what problem AcadFlow solves** and **who uses it**, in two sentences each.
- Draw the **system architecture** from memory and label every box.
- Navigate the **repo** and start the app locally.

---

## B. Theory — The Problem and the Solution

### The Problem
Imagine you are a student at the end of semester and you discover you attended only 68% of one subject — the minimum is 75%. You are now barred from the exam. You had no warning until it was too late.

On the faculty side: a lecturer marks attendance on paper, then types it into a spreadsheet, then emails it. By the time it reaches any system, three days have passed and the data may have errors.

### The Solution AcadFlow Provides
AcadFlow is a **unified academic platform** — one website for every stakeholder:

| Stakeholder | Main problem it solves |
|---|---|
| **Student** | See real-time attendance buffer; plan leaves safely; know risk early |
| **Faculty / Trainer** | Mark attendance in one click or upload a spreadsheet; approve leaves |
| **Mentor** | Monitor assigned students; log interventions; recommend condonation |
| **Coordinator / Dean** | Department-wide trends; timetable management; condonation queue |
| **Admin** | User management; risk engine configuration; audit log |

The core insight: **early warning beats late punishment.**

---

## C. Where It Lives — Repo Tour

```
AcadFlow/
├── backend/            ← Python FastAPI server
│   ├── app/
│   │   ├── main.py          ← entry point; wires everything together
│   │   ├── api/v1/          ← all HTTP route handlers (endpoints)
│   │   │   ├── router.py    ← registers all 20 routers
│   │   │   └── endpoints/   ← one file per domain (auth, leave, attendance…)
│   │   ├── core/            ← config, security, auth, errors, middleware
│   │   ├── db/              ← database connection objects (Postgres / SQLite / Mongo / Redis)
│   │   ├── models/          ← SQLAlchemy table definitions
│   │   ├── schemas/         ← Pydantic request/response shapes
│   │   ├── services/        ← business logic (risk, buffer, calendar…)
│   │   ├── repositories/    ← thin data-access wrappers
│   │   └── workers/         ← background tasks (risk recompute, reminders)
│   ├── alembic/             ← database migration scripts
│   └── tests/               ← 260 pytest tests
│
├── frontend/           ← React 18 + Vite single-page application
│   └── src/
│       ├── api/             ← all HTTP calls to the backend (client.js, endpoints.js)
│       ├── app/             ← router, auth context, React Query provider
│       ├── components/      ← reusable UI pieces (BufferCard, StatusBadge…)
│       ├── pages/           ← one folder per role (student/, faculty/, admin/…)
│       ├── layouts/         ← sidebar shell, role-based shells
│       └── styles/          ← CSS tokens, global styles
│
├── ml/                 ← ML service stubs (FastAPI, ONNX, MLflow) — scaffold only
├── scripts/            ← seed_data.py, demo_check.py, bootstrap scripts
├── docs/               ← architecture diagrams, design notes, this learn/ folder
└── deploy/             ← Docker Compose, Kubernetes manifests, NGINX config
```

> **Analogy:** Think of `backend/` as the kitchen of a restaurant (business logic, database), `frontend/` as the dining room (what the customer sees), `scripts/` as the prep crew (data setup), and `deploy/` as the building blueprint.

---

## D. How It Works — Architecture

### The Three-Store Decision
The backend can connect to three kinds of storage. This is documented in `docs/architecture/why-three-stores.md`:

| Store | Type | Used for | Required? |
|---|---|---|---|
| **PostgreSQL / SQLite** | Relational | Users, courses, attendance, everything transactional | **Yes** (SQLite by default) |
| **MongoDB** | Document (NoSQL) | Audit log entries (append-only, flexible schema) | No — falls back gracefully |
| **Redis** | In-memory key-value | Cache for risk scores; session data | No — falls back gracefully |

In development (and in this repo right now) only **SQLite** is used. MongoDB and Redis connections are attempted but the app continues if they are absent.

### Request Flow (what happens when the browser calls the API)

```mermaid
flowchart LR
    Browser["Browser\n(React App)"]
    Vite["Vite Dev Server\nlocalhost:3000"]
    FastAPI["FastAPI Backend\nlocalhost:8000"]
    DB[("SQLite /\nPostgreSQL")]
    Workers["Background\nWorkers"]

    Browser --> Vite
    Vite -- "/api/v1/..." proxy --> FastAPI
    FastAPI -- SQLAlchemy --> DB
    Workers -- SQLAlchemy --> DB
    FastAPI -- JSON response --> Vite
    Vite --> Browser
```

> **What is a proxy?** Vite is configured (`frontend/vite.config.js`) to forward any URL starting with `/api` to `localhost:8000`. This means the browser always talks to port 3000 and never sees cross-origin issues in development.

### Full System Architecture (production target)

```mermaid
flowchart TD
    Client["React Client\n(Vite build)"]
    NGINX["NGINX\nReverse Proxy"]
    Backend["FastAPI Backend\n(uvicorn)"]
    MLServe["FastAPI ML Service\n(ONNX model)"]
    PG[("PostgreSQL 16\nRelational DB")]
    Mongo[("MongoDB\nAudit Logs")]
    Redis[("Redis\nCache / Sessions")]

    Client --> NGINX
    NGINX --> Backend
    NGINX --> MLServe
    Backend --> PG
    Backend -.->|optional| Mongo
    Backend -.->|optional| Redis
    Backend -.->|optional| MLServe
```

> Dashed lines = optional. The app works without MongoDB, Redis and the ML service.

---

## E. Key Files — What They Do

### Line-by-line: `backend/app/main.py`

| Lines | Code | What it does | Why written this way |
|---|---|---|---|
| 17–22 | `def create_app() -> FastAPI:` | Factory function that builds and returns the FastAPI app | Using a factory (not a module-level `app = FastAPI()`) makes it easy to create a fresh app in tests |
| 25 | `app.add_middleware(SecurityHeadersMiddleware)` | Adds security HTTP headers (X-Frame-Options etc.) to every response | Must be added **before** CORS middleware or it doesn't run correctly |
| 27–33 | `CORSMiddleware(allow_origins=["*"])` | Allows the browser on any domain to call this API | `"*"` is fine in dev; in production, restrict to the real frontend domain |
| 35 | `register_error_handlers(app)` | Installs custom error responses (e.g., always return `{"code": "...", "message": "..."}`) | Keeps error format consistent for the frontend |
| 36 | `app.include_router(api_router, prefix=settings.API_V1_STR)` | Mounts all 20 routers under `/api/v1` | One line wires every endpoint in the whole app |
| 39–81 | `@app.on_event("startup")` | Runs when the server boots: creates DB tables, auto-seeds if empty, starts 3 workers | Startup hook ensures the app is self-bootstrapping — `seed_data.py` runs automatically if the DB is empty |
| 47–48 | `if os.environ.get("PYTEST_CURRENT_TEST")...` | Skips startup logic during pytest runs | Tests manage their own DB; auto-seed would corrupt test isolation |
| 72–80 | `loop.create_task(run_risk_recalculation_worker())` | Launches risk, reminder and missed-submission workers as async background tasks | `asyncio.create_task` runs coroutines concurrently with the web server in the same process |
| 85–88 | `@app.get("/ready")` | Health-check endpoint | Used by Docker/Kubernetes to know the app is alive |
| 97 | `app = create_app()` | Module-level `app` that uvicorn imports | uvicorn needs `app.main:app` |

### Function-level summaries of other key files

**`backend/app/api/v1/router.py`** — Imports all 20 endpoint modules and calls `api_router.include_router(x.router, prefix="/x")` for each. No business logic here.

**`backend/app/core/config.py`** — `Settings` class reads environment variables (with defaults). Key settings: `SECRET_KEY` for JWT signing, `DATABASE_URL`, `LOCKOUT_THRESHOLD` (5 failed logins), `ACCESS_TOKEN_EXPIRE_MINUTES` (60). In production, it validates that `SECRET_KEY` is at least 32 characters.

**`backend/app/db/postgres.py`** — Tries to connect to PostgreSQL if `USE_POSTGRES=true`. On failure (or by default) falls back to SQLite at `backend/acadflow.db`. Sets six SQLite PRAGMAs for performance and correctness (WAL mode, foreign keys on, 64 MB cache). Returns `SessionLocal` — a factory for database sessions.

**`scripts/seed_data.py`** — Creates all demo users, courses, enrolments, attendance sessions, timetable, notices, leave requests, etc. Run with `--reset` to drop and recreate. Called automatically by `main.py` if the DB is empty. After our recent change: creates 20 synthetic students (was 500).

**`frontend/vite.config.js`** — Configures the Vite dev server: proxies `/api` calls to `http://127.0.0.1:8000`, sets the port to 3000. NOT VERIFIED line-by-line (file not read in this session — read in Lesson 9).

---

## F. Design Decisions

### Why FastAPI instead of Django or Flask?
- **Django** is "batteries included" but tightly coupled; overkill for an API-only backend.
- **Flask** is minimal but requires many extra libraries for validation, async, docs.
- **FastAPI** gives automatic OpenAPI docs (`/api/v1/openapi.json`), Pydantic validation built-in, native async support, and Python type hints that serve as documentation. It is now the most-downloaded Python web framework.

### Why SQLite as default?
Zero setup. Any developer can clone the repo and run the app immediately with no database server. PostgreSQL is opt-in (`USE_POSTGRES=true`). This matters for a college project where teammates may not all have PostgreSQL installed.

### Why three stores instead of just one?
- **PostgreSQL/SQLite**: transactional integrity (ACID) — critical for attendance counts and grades.
- **MongoDB**: audit logs are append-only and schema-flexible (each action type has different metadata). A document store is natural here.
- **Redis**: cache reads in microseconds vs milliseconds for SQL. Risk scores are read on every dashboard load; recomputing SQL every time would be slow.

The honest truth: in this codebase, MongoDB and Redis connections are attempted at startup and silently skipped if unavailable. The audit log falls back to a SQL table, and risk scores are recomputed from SQL each time. The three-store design is architecturally correct but only partially implemented in the running code.

---

## G. Bugs and Lessons From This Project

| Issue | What happened | How it was fixed |
|---|---|---|
| `acadflow.db malformed` | SQLite file corrupted after a crash during writes | Deleted the file, ran `alembic upgrade head` + `seed_data.py --reset` to recreate from scratch |
| `PERM_403` on faculty leave approval | `check_can_decide_leave()` was using a raw scalar query that didn't match the faculty user's ID correctly | Rewrote to use `check_is_mentor()` and added `faculty@acadflow.edu` as a mentor in the seed data |
| 119 students shown as "assigned" to faculty | Admin endpoint was counting all *enrolled* students across the faculty's courses, not just their mentees | Fixed the query to read from `mentor_assignments` table instead of `enrolment` table |
| Hardcoded October 2026 in calendar | `useState(10)` hardcoded the month | Changed to `useState(() => new Date().getMonth() + 1)` |

---

## H. Check Yourself

1. What is AcadFlow's core problem statement in one sentence?
2. Which database is used by default and why?
3. What is the role of `main.py`'s `create_app()` factory?
4. Name the three background workers and what each one does.
5. What does the NGINX reverse proxy do in production?

### ANSWERS
1. Students discover attendance shortfalls too late; AcadFlow provides real-time early warnings to all stakeholders.
2. SQLite — requires zero setup; any developer can run the app by cloning the repo.
3. It builds the FastAPI application object: adds middleware, registers error handlers, mounts all routers, and sets up startup hooks. Using a factory (not a module-level `app`) makes the app testable.
4. `risk_worker` — periodically recomputes risk scores; `reminder_worker` — sends deadline reminders; `missed_submission_worker` — flags students who missed submission deadlines.
5. It terminates SSL, routes `/api` traffic to the FastAPI backend, and serves the React static files. It is the single entry point to the whole system.

---

## I. Practice Exercises

> Do these on a scratch branch (`git checkout -b scratch/lesson-0`). Do not push.

1. **Add a new config value.** In `backend/app/core/config.py`, add a `MAX_LEAVE_DAYS: int = 14` setting (read from env `MAX_LEAVE_DAYS`). Print it at startup in `main.py`. Observe the printed value when you run the server.

2. **Add a health endpoint.** In `backend/app/api/v1/endpoints/health.py`, add `GET /health/version` that returns `{"version": settings.VERSION, "env": settings.ENVIRONMENT}`. Visit `http://127.0.0.1:8000/api/v1/health/version` to verify.

3. **Explore the auto-seed.** Delete `backend/acadflow.db`, start the server with `uvicorn app.main:app --reload`, and watch the logs. Confirm auto-seeding runs and the student login works. This shows what happens on a fresh deployment.

---

## J. Viva Q&A

**Q1: What problem does AcadFlow solve?**
Students and faculty lack real-time visibility into attendance and academic risk. AcadFlow centralises attendance marking, leave management, early-warning risk scoring, targeted notices and timetable management in one platform for all stakeholders.

**Q2: Explain your tech stack and why you chose each part.**
FastAPI (Python) for the backend — fast, auto-validated, great docs. React + Vite for the frontend — component model, fast dev server, large ecosystem. SQLite in development, PostgreSQL in production — zero setup locally, full ACID guarantees in production. JWT for authentication — stateless, standard, works across domains.

**Q3: What is the difference between a model and a schema in your project?**
A **model** (`backend/app/models/`) is a SQLAlchemy class — it represents a database table and is used to read/write database rows. A **schema** (`backend/app/schemas/`) is a Pydantic class — it validates incoming JSON and shapes the outgoing JSON response. The same data passes through both: read from DB as a model, returned to the client as a schema.

**Q4: How does the app start and seed data?**
`uvicorn` imports `app.main:app`. The `create_app()` factory runs; on startup, `Base.metadata.create_all()` creates any missing tables, then checks if any user exists. If not, it calls `seed_all()` from `scripts/seed_data.py` to populate demo data. Workers are then launched as asyncio background tasks.

**Q5: What is the role of NGINX in production?**
NGINX is a reverse proxy. It receives all browser requests on port 80/443, terminates SSL/TLS, serves the React static files directly, and forwards `/api/...` requests to the FastAPI uvicorn process. This means FastAPI never handles SSL and can focus purely on application logic.

**Q6: Why are MongoDB and Redis "optional" in this project?**
The app was designed to work in constrained environments (a college laptop) without requiring every service. The code tries to connect to MongoDB and Redis at startup and silently skips them if unavailable. The audit log has a SQL fallback; risk scores are recomputed from SQL if Redis is absent. This is a pragmatic trade-off between architectural completeness and ease of running.

**Q7: What is the purpose of `docs/architecture/why-three-stores.md`?**
It documents the architectural decision to use three different storage systems, explaining why each was chosen for its data type. These are called Architecture Decision Records (ADRs) — a way of recording *why* a decision was made, not just what was decided, so future maintainers understand the reasoning.

**Q8: How many API endpoints does AcadFlow have, approximately?**
The router registers 20 router modules. Each module contains multiple endpoints. The full count can be seen at `http://127.0.0.1:8000/api/v1/openapi.json` or the interactive docs at `/docs`. NOT VERIFIED — exact count not checked in this session.

**Q9: What is the difference between `SessionLocal` and `engine` in `postgres.py`?**
`engine` is the connection pool — it knows how to open raw connections to the database. `SessionLocal` is a factory that creates `Session` objects — each session is a unit-of-work (tracks changes, commits or rolls back as a group). Every web request gets its own session via `Depends(get_db)`.

**Q10: What would you change first if this project went to production?**
1. Set `allow_origins` in CORS to the real frontend domain (not `"*"`).
2. Set a strong `SECRET_KEY` (the config already validates this in production mode).
3. Enable PostgreSQL instead of SQLite.
4. Set up proper monitoring (the Grafana/Prometheus stack is already defined in `deploy/`).
