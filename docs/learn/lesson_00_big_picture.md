# Lesson 0 — AcadFlow at a glance

## A. Goal

After this lesson, you can:

- Explain the student problem AcadFlow is intended to address and the human-decision principle in its PRD.
- Sketch the verified local application path from browser to API and database.
- Find the main parts of the repository and start the documented development servers.

## B. Theory — What problem is this trying to solve?

Imagine course information, attendance and deadlines live in different places. A student may only discover near the end of term that a subject's attendance is below its requirement. The project requirements describe a shared system where students can see academic information earlier and staff can manage attendance and communicate through one application. Think of it as a shared campus noticeboard and record desk: each person uses the view their work requires.

The **PRD (Product Requirements Document)** is the file that describes intended product behavior. Its key boundary is that a risk score is a **decision-support signal**: it may help a human notice a situation, but it must not itself decide exam eligibility, grades or discipline. The PRD also proposes future modules and deployment work, so a requirement is not proof that a feature is finished. Lesson 11 will compare those plans against implementation.

This is a **full-stack** project, meaning it includes both the browser-facing application and the server-side API. An **API (application programming interface)** is a defined way for programs to request data or actions from one another. They live in the same repository. The frontend uses **React**, a library for building browser interfaces from components, and **Vite**, a development server and build tool. The backend uses **FastAPI**, a Python framework for building HTTP APIs. Its normal data connection is **SQLite**, a relational database stored in a file, with an optional **PostgreSQL** relational database server. The project also contains a separate `ml/` area and deployment files, but their degree of integration is NOT VERIFIED in this lesson.

### People and responsibilities

The PRD describes these people and scopes. This is a product-level summary, not a claim that every described screen or permission has been verified in code:

| Person | Intended responsibility in the product |
|---|---|
| Student | Check own attendance and academic information; submit requests or work where supported. |
| Faculty | Manage course activity such as attendance and communication. |
| Mentor | Support assigned students and review their needs. |
| Dean / department coordinator | Review department information within an assigned department. |
| Admin | Configure and administer the platform. |

The PRD distinguishes a person's login role from duties such as mentor or course coordinator. Exact current permissions and UI behavior are for Lesson 3 and later; NOT VERIFIED here.

## C. Where it lives — repository tour

| Path | What is verified here |
|---|---|
| `backend/app/main.py` | Creates the FastAPI application, installs middleware and handlers, mounts API routes, and defines startup behavior. |
| `backend/app/api/v1/router.py` | Combines endpoint routers under the API version prefix. |
| `backend/app/api/v1/endpoints/` | Route modules such as `auth.py`, `attendance.py`, `leave.py`, `notices.py` and `timetable.py`. |
| `backend/app/core/` | Configuration, security, errors and other shared backend concerns. |
| `backend/app/models/` | SQLAlchemy database model files. |
| `backend/app/schemas/` | Pydantic schema files. Pydantic is a Python library that validates data against declared types. |
| `backend/app/services/` | Domain logic, including attendance buffer and risk-related modules. |
| `backend/app/workers/` | Three worker modules imported during backend startup. |
| `backend/alembic/` | Database migration setup and version scripts. |
| `frontend/src/` | React app code, including `api/`, `app/`, `components/`, `pages/` and `layouts/`. |
| `ml/` | Model training, serving and related files. Integration with the main backend is NOT VERIFIED here. |
| `deploy/` | Deployment assets. Whether a complete deployment works is NOT VERIFIED here. |
| `scripts/` | Setup, seed and demonstration utilities. |
| `docs/` | Architecture, project notes, and this learning curriculum. |

The README gives a useful top-level map, but it is documentation rather than an implementation guarantee. Check the current files before making claims about an individual feature.

## D. How it works — verified local architecture

An **HTTP request** is a message the browser sends to ask the server to do something. A **response** is the server's reply. Vite's development server serves the frontend and forwards `/api` paths to the backend. FastAPI mounts the versioned API router, a collection of related routes. Backend database code creates either a SQLite engine (the object SQLAlchemy uses to connect to a database) or, when configured and reachable, a PostgreSQL engine. SQLAlchemy is the ORM (object-relational mapper): it lets Python code work with database records as objects.

```mermaid
flowchart LR
    Browser[Browser]
    Vite[Vite dev server :3000]
    API[FastAPI / Uvicorn :8000]
    Router[API router /api/v1]
    SQLAlchemy[SQLAlchemy engine]
    SQLite[(SQLite file)]
    PostgreSQL[(Optional PostgreSQL)]
    Workers[Background workers]

    Browser --> Vite
    Vite -->|/api proxy| API
    API --> Router
    Router --> SQLAlchemy
    SQLAlchemy --> SQLite
    SQLAlchemy -. configured and connected .-> PostgreSQL
    Workers --> SQLAlchemy
    API -->|JSON response| Vite
    Vite --> Browser
```

The diagram follows `frontend/vite.config.js`, `backend/app/main.py`, `backend/app/api/v1/router.py` and `backend/app/db/postgres.py`. The PRD additionally proposes MongoDB for flexible records and Redis for temporary fast data. The source files configure clients for those stores, but their substantive use is reserved for Lesson 2; do not infer from configuration alone that they store the PRD's proposed data.

### Startup, in order

1. The README starts the backend from the `backend` directory with Uvicorn, which runs the Python web application.
2. `backend/app/main.py` calls `create_app()` and FastAPI gets the configured title, version and OpenAPI URL.
3. The app adds security-header and CORS middleware, registers error handlers and includes the `/api/v1` router.
4. On startup outside test mode, the app imports models, creates missing tables, checks whether a user exists and calls the seed function if not.
5. The app starts reminder, missed-submission and risk worker coroutines.
6. The README starts Vite from `frontend`; its development proxy forwards `/api` calls to the backend.

The source's `create_all()` behavior does not run Alembic migrations. Whether deployment separately applies migrations is NOT VERIFIED here. The README also says PostgreSQL falls back to SQLite; the inspected code is more specific: PostgreSQL is attempted only when `USE_POSTGRES` is truthy, and SQLite is used if it is disabled or the connection fails.

### How to run locally

The README documents Python 3.11+, Node.js 18+ and Git. From a PowerShell terminal, follow its backend steps:

```powershell
cd C:\Users\rishi\OneDrive\Desktop\AcadFlow\backend
python -m venv venv
.\venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

In another terminal:

```powershell
cd C:\Users\rishi\OneDrive\Desktop\AcadFlow\frontend
npm install
npm run dev
```

The README says the app opens at `http://localhost:3000` (Vite may report its actual port). These are documented commands; they were not run in this lesson. Do not expose demo credentials from the README in shared material. Use only local synthetic demo data.

## E. Key code — `backend/app/main.py`

An **application factory** is a function that builds an application object. A **middleware** is code that wraps requests and responses for shared handling. **OpenAPI** is a standard description of an HTTP API that tools can use to display or generate API documentation. A **worker** is a background task running alongside the API. A **coroutine** is an asynchronous function that can pause while waiting for work and let other tasks run. These analogies help locate the code; Lesson 1 will explain FastAPI concepts in depth.

| Lines | Code | What it does | Why it is written this way |
|---|---|---|---|
| 17–22 | `def create_app() -> FastAPI:`<br>`app = FastAPI(...)` | Defines a function that creates a FastAPI app and sets metadata including the versioned OpenAPI path. | Keeping setup in one function makes the wiring easy to find. Test isolation benefits are NOT VERIFIED from this file alone. |
| 25–36 | `app.add_middleware(...)`<br>`register_error_handlers(app)`<br>`app.include_router(...)` | Adds shared request handling, installs error handlers, then mounts all versioned routes. | The application entry point centralizes these connections. The comment says security-header middleware must be added before CORS. |
| 39–48 | `@app.on_event("startup")`<br>`if ... PYTEST_CURRENT_TEST ...` | Registers startup work and skips it when the test environment markers are set. | Avoids production startup initialization during marked test runs. |
| 50–68 | `Base.metadata.create_all(bind=engine)`<br>`if not first_user: ... seed_all(...)` | Loads models, creates missing tables, checks for a user, then seeds an empty database and commits. | Supports first-run demo setup. This is separate from the Alembic migration system. |
| 72–81 | `loop.create_task(...)` | Starts reminder, missed-submission and risk recalculation worker coroutines. | These tasks run without making an individual browser request start each worker. Their internal behavior is reserved for later lessons. |
| 85–97 | `@app.get("/ready")`<br>`app = create_app()` | Adds a readiness route and exposes the created app as the module-level `app` object. | Uvicorn's README command imports `app.main:app`. |

Other Lesson 0 files, summarized at module level:

- `backend/app/api/v1/router.py`: imports endpoint modules and mounts 20 routers (including two router objects from `courses`) under prefixes. It contains wiring, not the feature handlers.
- `backend/app/db/postgres.py`: checks `USE_POSTGRES`, tries to connect to the configured PostgreSQL URL when enabled, otherwise builds a SQLite engine and registers SQLite pragmas; then creates `SessionLocal`.
- `backend/app/db/mongo.py`: optionally constructs a Motor MongoDB client when `MONGO_URI` is set. Actual application use is NOT VERIFIED here.
- `backend/app/db/redis.py`: configures an async Redis client when appropriate, otherwise provides a `DummyRedis` whose operations raise `ConnectionError`. This is not evidence that every feature works without Redis.
- `frontend/vite.config.js`: starts the dev server on port 3000 and proxies `/api` to `127.0.0.1:8000`.
- `frontend/package.json`: declares React, React Router, TanStack Query, Vite and Vitest dependencies and the `dev`, `build`, `lint` and `test` scripts.
- `backend/app/api/v1/endpoints/`: feature route modules; specific behavior will be read before its lesson explains it.

## F. Design decisions

- **Separate browser and API:** React handles interactive screens; FastAPI handles server requests. This lets each side have its own structure and tooling.
- **Development proxy:** Vite forwards `/api` to FastAPI, so local frontend code can use API paths without hard-coding a second host throughout the UI.
- **SQLite by default:** the inspected database module chooses a local file unless PostgreSQL is explicitly enabled. This reduces setup for a local demo. PostgreSQL can be selected where a server is available.
- **Central startup wiring:** one `create_app()` function connects middleware, errors, routes and startup tasks. This makes the high-level path visible in one file.
- **Multiple data-store clients:** the PRD explains a desired split across relational, document and in-memory stores. This lesson verifies client setup only; actual usage and fallback guarantees are NOT VERIFIED.

## G. Bugs and lessons from the project

The supplied README says the application seamlessly falls back to SQLite if PostgreSQL is not running. Code inspection confirms a SQLite fallback when PostgreSQL is disabled or connection setup fails, with an important nuance: PostgreSQL is only attempted when `USE_POSTGRES` is set to a truthy value. The database module also converts PostgreSQL URL schemes for the synchronous driver. A viva answer should explain that actual selection rule, not just repeat the README shorthand.

The PRD describes required future capabilities, and the README advertises many features. This lesson has not opened those feature handlers or run the app, so their current behavior is **NOT VERIFIED** here. Do not claim that the architecture diagram proves production readiness.

## H. Check yourself

1. What does the Vite proxy do during local development?
2. Which file mounts the endpoint routers under `/api/v1`?
3. When does `main.py` call `seed_all()`?
4. What is the difference between a product requirement and verified implementation?
5. Which database does the inspected code choose when `USE_POSTGRES` is not truthy?

### ANSWERS

1. It forwards frontend requests whose path begins with `/api` to the backend at `127.0.0.1:8000`.
2. `backend/app/main.py` mounts `api_router` with the configured prefix; `backend/app/api/v1/router.py` assembles the routers within it.
3. At startup, outside test mode, after table creation, when the user lookup finds no user.
4. A requirement says what the product should do; verified implementation needs evidence from inspected source or an observed run.
5. SQLite.

## I. Practice

Do these only on a scratch branch; describe the expected result and do not run them as part of this lesson.

1. Add a temporary API route in a scratch branch that returns a small JSON object. Expected result: the route is visible in FastAPI's generated API documentation and returns JSON when requested.
2. Change the Vite proxy target in a scratch branch to an intentionally unused port. Expected result: frontend API calls fail to reach the backend; restore the original target afterward.
3. Draw the architecture from memory and annotate which edges are verified by source. Expected result: you can distinguish direct code evidence from PRD proposals.

## J. Viva Q&A

1. **What problem does AcadFlow address?** The PRD identifies late discovery of attendance shortfalls and information scattered across channels. It proposes a shared platform for student visibility and staff workflows.
2. **Does a risk score determine a student's eligibility?** No. The PRD explicitly frames it as decision support, not a decision about eligibility, grades or discipline.
3. **What is the role of React here?** It builds the browser interface from components; the exact screens are in `frontend/src/`.
4. **What is FastAPI's role?** It creates the backend HTTP application and mounts the API routes.
5. **How does the development frontend reach the backend?** Vite proxies `/api` requests to `http://127.0.0.1:8000` as configured in `frontend/vite.config.js`.
6. **What happens on an empty local database at startup?** Outside test mode, the startup hook creates missing tables, checks for a user, and seeds data if none is found.
7. **Which workers does startup launch?** Reminder, missed-submission and risk-recalculation workers. Their detailed logic is deferred to later lessons.
8. **Is PostgreSQL always tried?** No. It is attempted only when `USE_POSTGRES` is truthy; if not connected, the code builds a SQLite engine.
9. **Does the presence of MongoDB and Redis client modules prove the PRD's design is fully implemented?** No. It proves connection setup exists. Feature-level use must be traced in source.
10. **What must you say about an uninspected feature?** Mark it NOT VERIFIED, then inspect the relevant implementation before making a claim.
