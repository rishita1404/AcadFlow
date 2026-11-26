# AcadFlow Glossary

Terms introduced in completed lessons. Definitions are short; each entry points to where the idea appears in this project. This glossary will grow with each lesson.

## A

**Application factory** — A function that creates and configures an application object. *In project:* `create_app()` in `backend/app/main.py`.

**APIRouter** — FastAPI's object for grouping related routes under a shared path prefix. *In project:* `backend/app/api/v1/router.py`; individual endpoint modules.

**API (Application Programming Interface)** — A set of rules that lets one program ask another program for data or an action. AcadFlow's browser client uses HTTP endpoints exposed by the backend. *In project:* `backend/app/api/v1/router.py`; `frontend/src/api/`.

**Architecture** — The arrangement of parts in a system and how they communicate. *In project:* `backend/app/`, `frontend/src/`, `ml/`, `deploy/`; `backend/app/main.py`.

**ACID** — Atomicity, consistency, isolation and durability: properties used to describe reliable database transactions. *In project:* SQLAlchemy sessions and explicit commits in backend routes/services.

**Alembic** — A database migration tool used with SQLAlchemy to keep ordered schema revisions. *In project:* `backend/alembic/versions/`, configured by `backend/alembic/env.py` and `backend/alembic.ini`.

## B

**Backend** — The server-side part of an application that handles requests, rules and data access. *In project:* `backend/app/`.

## C

**Cache** — A temporary copy of data kept for quicker reuse; it can be discarded and rebuilt. *In project:* `backend/app/api/v1/endpoints/leave.py` tries to delete dashboard, attendance and risk keys; no corresponding backend writers for those key names were found. Frontend query caching is separate.

**Coroutine** — An asynchronous function that can pause while waiting for work so other tasks can run. *In project:* worker functions launched from `backend/app/main.py`.

**CORS (Cross-Origin Resource Sharing)** — A browser policy that controls whether a page from one origin may call a server at another origin. *In project:* `CORSMiddleware` setup in `backend/app/main.py`.

**Dependency injection (DI)** — A pattern where a framework supplies a function with required objects instead of making it construct them itself. *In project:* `Depends(get_db)` and user dependencies in `backend/app/api/`.

## D

**Database** — An organized place to store and retrieve application data. *In project:* `backend/app/db/`.

**Declarative base** — SQLAlchemy's parent class that collects table metadata from model subclasses. *In project:* `Base` in `backend/app/db/base.py`; imported and populated through `backend/app/models/__init__.py`.

## E

**Environment variable** — A value supplied to a running program from its environment, commonly used for configuration. *In project:* `.env.example`; `backend/app/core/config.py`.

## F

**FastAPI** — A Python framework for building HTTP APIs. It creates the AcadFlow backend application and its API documentation. *In project:* `backend/app/main.py`.

**Field validation** — Checking that supplied values meet expected types and rules such as minimum length or numeric range. *In project:* `Field(...)` constraints in `backend/app/schemas/course.py`; query constraints in endpoint modules.

**Frontend** — The part of an application that users interact with in a browser. *In project:* `frontend/src/`.

## H

**HTTP (Hypertext Transfer Protocol)** — The request-and-response protocol commonly used by browsers and web servers. *In project:* backend routes in `backend/app/api/v1/`; development proxy in `frontend/vite.config.js`.

## M

**Mermaid** — A text syntax that can be rendered as diagrams. *In project:* architecture diagram in this learning lesson; the repository also contains `docs/architecture/` diagrams.

**MongoDB** — A document database that stores records as flexible documents rather than rows in related tables. In this code it receives some structured audit events. *In project:* client at `backend/app/db/mongo.py`; calls at `backend/app/core/audit.py`.

**Motor** — A Python driver that provides asynchronous access to MongoDB. *In project:* `backend/app/db/mongo.py` creates `AsyncIOMotorClient`.

**Many-to-many relationship** — A link where each row on either side may connect to many rows on the other side, commonly represented by a join table. *In project:* `enrolments`, `course_staff`, `mentor_assignments` and `dean_assignments` models.

**Migration** — A versioned script that changes an existing database schema, with an upgrade and often a downgrade. *In project:* `backend/alembic/versions/`.

**Middleware** — Code that runs around requests or responses to provide shared behavior such as headers. *In project:* `backend/app/core/middleware.py`; registration in `backend/app/main.py`.

## O

**ORM (Object-Relational Mapper)** — A library that maps database rows to programming-language objects. SQLAlchemy is the ORM used by AcadFlow. *In project:* `backend/app/models/`, `backend/app/db/postgres.py`.

**Primary key (PK)** — A column or group of columns that uniquely identifies a row. *In project:* `id` fields and composite keys such as `EnrolmentModel.student_id` plus `course_id`.

**OpenAPI** — A standard format for describing an HTTP API so tools can display or generate documentation. *In project:* FastAPI is configured with an OpenAPI path in `backend/app/main.py`.

**Pydantic Settings** — Pydantic's settings support for reading typed configuration from environment variables and optional `.env` files. *In project:* `backend/app/core/config.py`.

## P

**PostgreSQL** — A relational database server. AcadFlow attempts to use it only when `USE_POSTGRES` is truthy. *In project:* `backend/app/db/postgres.py`.

**PRD (Product Requirements Document)** — A document describing the product's goals, intended behavior and constraints. Requirements need to be checked against code before describing implementation. *In project:* `AcadFlow_Unified_Academic_Platform_PRD_updated.docx`.

**Pydantic** — A Python library used to validate and shape data based on declared types. *In project:* `backend/app/schemas/`; the detailed request/response path is Lesson 1.

## R

**React** — A JavaScript library for building user interfaces from reusable components. *In project:* `frontend/src/`.

**Redis** — An in-memory key-value store used here for sessions, token revocation, login lockout and rate-limit state, with in-process fallbacks. *In project:* `backend/app/db/redis.py`, `backend/app/core/session.py`, `tokens.py`, `lockout.py` and `rate_limit.py`.

**Revision (Alembic)** — One named step in a migration history, linked to its predecessor by `down_revision`. *In project:* `backend/alembic/versions/001_initial_schema.py` through `010_leave_lectures.py`.

**Relational database** — A database that stores structured records in tables, with relationships expressed by keys. *In project:* PostgreSQL or SQLite via `backend/app/db/postgres.py`; models in `backend/app/models/`.

**Repository** — The project's tracked files, including code, configuration and documentation. Here “repository” means the local AcadFlow project, not just the data-access pattern sometimes called the Repository pattern. *In project:* the top-level folders.

**Request** — A message from a client asking a server for information or an operation. *In project:* routes registered in `backend/app/api/v1/router.py`.

**Response** — The server's reply to a request, usually with a status and data. *In project:* route handlers and error handlers under `backend/app/`.

**REST (Representational State Transfer)** — A common style for HTTP APIs that models things as resources and uses HTTP methods to read or change them. AcadFlow exposes HTTP routes; whether every route follows REST conventions is NOT VERIFIED. *In project:* `backend/app/api/v1/endpoints/`.

## S

**Schema** — A declared shape for data. In this project, Pydantic schemas define validated API data; database table definitions are SQLAlchemy models and are distinct. *In project:* `backend/app/schemas/` and `backend/app/models/`.

**Status code (HTTP)** — A number in an HTTP response indicating the result, such as 200 for success, 403 for forbidden, 422 for invalid input, or 500 for a server error. *In project:* endpoint declarations and `backend/app/core/errors.py`.

**Seed data** — Example records inserted to make an application usable for local development or demonstration. *In project:* `scripts/seed_data.py`; startup check in `backend/app/main.py`.

**SQLite** — A relational database stored in a local file rather than a separate database server. This code uses it unless PostgreSQL is enabled and connects successfully. *In project:* `backend/app/db/postgres.py`.

**Session (SQLAlchemy)** — A unit of work that tracks database objects and coordinates queries and writes within a transaction. *In project:* created by `SessionLocal` in `backend/app/db/postgres.py`; provided per request by `backend/app/core/deps.py`.

**SQLAlchemy** — A Python SQL toolkit and ORM for working with relational databases. *In project:* `backend/app/models/`, `backend/app/db/postgres.py`.

**Third normal form (3NF)** — A relational design rule intended to reduce duplicated facts by organizing dependent fields with their key. *In project:* discussed in PRD section 10; full formal compliance is not independently verified.

**Transaction** — A group of database changes committed together or rolled back. *In project:* explicit `db.commit()` calls such as `backend/app/api/v1/endpoints/attendance.py`.

**Unique constraint** — A database rule that prevents duplicate values or duplicate column combinations. *In project:* attendance, enrollment and submission model declarations under `backend/app/models/`.

**Foreign key (FK)** — A database column constraint that points to a key in another table. *In project:* `ForeignKey(...)` declarations throughout `backend/app/models/`.

**Synthetic data** — Artificially generated records that do not represent real people. The PRD calls for synthetic seed data; particular seed contents are described in README and seed code. *In project:* `scripts/seed_data.py`; PRD section 5.

## U

**Uvicorn** — A server program that runs Python web applications such as FastAPI. *In project:* local startup command in `README.md`.

## V

**Vite** — A frontend development server and build tool. In this project it serves the React app on port 3000 and proxies `/api` requests to the backend on port 8000. *In project:* `frontend/vite.config.js`.

## W

**Worker (background worker)** — A task that runs alongside the request-serving application to do work periodically or outside a user's direct request. *In project:* `backend/app/workers/`; worker startup in `backend/app/main.py`.

---

## Additional data-layer terms

**Check constraint** — A database rule that accepts only values satisfying a condition, such as a status belonging to a fixed set. *In project:* `__table_args__` in models such as `backend/app/models/attendance.py`.

**Composite primary key** — A primary key formed from multiple columns whose combined values must be unique. *In project:* `EnrolmentModel` uses `(student_id, course_id)` in `backend/app/models/enrollment.py`.

**Engine (SQLAlchemy)** — The object that manages connections between SQLAlchemy and the selected database. *In project:* `engine` in `backend/app/db/postgres.py`.

**Index (database)** — An extra data structure that helps a database find rows by selected columns faster. *In project:* `Index(...)` declarations in model and migration files.

**Metadata (SQLAlchemy)** — The collected table definitions from model classes, used for table creation and migration comparison. *In project:* `Base.metadata` in `backend/app/db/base.py` and `backend/alembic/env.py`.

**Model (SQLAlchemy)** — A Python class mapping to a relational table and its columns or constraints. *In project:* `backend/app/models/`.

**Psycopg** — A Python driver that lets SQLAlchemy connect synchronously to PostgreSQL. *In project:* URL normalization in `backend/app/db/postgres.py` and `backend/alembic/env.py`.

**Relationship (SQLAlchemy)** — An ORM property that provides Python object navigation between mapped tables; unlike a foreign key, it is not itself the database constraint. *In project:* no `relationship()` declarations were found in `backend/app/models/`.

*Updated after: Lesson 2*

## Additional authentication and security terms

**Access token** — A short-lived credential sent with API requests to prove authentication. *In project:* created in `backend/app/core/tokens.py`; consumed through `get_current_user` in `backend/app/api/deps.py`.

**Argon2** — A password hashing algorithm designed to make guessing passwords expensive. *In project:* selected by the password context in `backend/app/core/security.py`.

**Authentication** — Checking who a user is. *In project:* `/login` in `backend/app/api/v1/endpoints/auth.py` verifies a password.

**Authorization** — Deciding whether an authenticated user may perform an action on a resource. *In project:* `can_access` and `verify_access` in `backend/app/core/authorization.py`.

**Bearer token** — A credential that grants access to whoever presents it. *In project:* `OAuth2PasswordBearer` in `backend/app/api/deps.py` reads the Authorization header.

**Cookie** — A browser-held value automatically sent with matching requests. *In project:* refresh cookie in `backend/app/api/v1/endpoints/auth.py`.

**CSRF (Cross-Site Request Forgery)** — A trick that causes a browser to send an unwanted authenticated request. *In project:* helper class in `backend/app/core/csrf.py`; no route callsite was found.

**CSP (Content Security Policy)** — A browser response policy that restricts allowed content sources and script behavior. *In project:* headers in `backend/app/core/middleware.py`.

**Hash (password hash)** — A one-way transformation used to store a password verifier instead of readable password text. *In project:* `get_password_hash` and `verify_password` in `backend/app/core/security.py`.

**HttpOnly** — A cookie flag that prevents browser JavaScript from reading that cookie. *In project:* refresh-cookie settings in `backend/app/api/v1/endpoints/auth.py`.

**JWT (JSON Web Token)** — A signed token carrying claims that can be checked for tampering; its payload is not inherently encrypted. *In project:* implementation in `backend/app/core/tokens.py`.

**Lockout** — A temporary block after repeated failed sign-in attempts. *In project:* `LockoutPolicy` in `backend/app/core/lockout.py`.

**Rate limiting** — Restricting how many requests may occur during a time window. *In project:* limiter helpers in `backend/app/core/rate_limit.py`; route wiring was not found.

**Refresh token** — A longer-lived credential used to obtain a new access token. *In project:* `/refresh` and cookie handling in `backend/app/api/v1/endpoints/auth.py`.

**SameSite** — A cookie setting that limits when browsers send it with cross-site requests. *In project:* refresh-cookie setting in `backend/app/api/v1/endpoints/auth.py`.

**Scope (authorization)** — A record-level boundary on what a role may access, such as assigned courses or mentees. *In project:* resource checks in `backend/app/core/authorization.py`.

**Secure (cookie flag)** — A cookie setting that tells browsers to send it only over HTTPS. *In project:* auth currently sets `COOKIE_SECURE = False` in `backend/app/api/v1/endpoints/auth.py`.

**XSS (Cross-Site Scripting)** — Injection of executable script into a page viewed by another user. *In project:* CSP headers in `backend/app/core/middleware.py`; normal React text rendering is used, and no raw HTML sink was found in the scan.

*Updated after: Lesson 3*
## Additional attendance and risk terms

**Attendance buffer** — The number of remaining sessions a student can miss and still reach the attendance threshold; a negative value means attendance alone cannot reach it. *In project:* formula in `backend/app/services/buffer.py` and database calculation in `backend/app/services/attendance_stats.py`.

**Attendance slope** — The change in attendance percentage over time, expressed per week. *In project:* queried by `get_attendance_slope` in `backend/app/services/risk_data.py` and scored in `backend/app/services/risk.py`.

**Band (risk band)** — A label such as Safe, Watch, At risk or Critical assigned to a numeric risk score. *In project:* `classify_band` in `backend/app/services/risk.py`.

**Buffer (attendance)** — Short name used in the API and code for attendance buffer. *In project:* `compute_attendance_buffer` in `backend/app/services/buffer.py`.

**Held session** — A class session that was conducted and not cancelled. *In project:* `ClassSessionModel` queries in `backend/app/services/attendance_stats.py`.

**Minimum-evidence rule** — A rule that withholds a status until enough class sessions have been held. *In project:* `DEFAULT_MIN_CLASSES` and the `held < min_classes` guard in `backend/app/services/buffer.py`.

**Risk component** — One weighted part of the overall risk score: attendance margin, trend, deadlines or missed submissions. *In project:* `compute_risk_score` in `backend/app/services/risk.py`.

**Risk configuration** — Stored weights, thresholds and minimum evidence count used to calculate a risk result. *In project:* `load_risk_config` in `backend/app/services/risk_data.py`; model in `backend/app/models/risk.py`.

**Risk score** — A rule-based value from 0 to 100 that summarizes defined risk factors. *In project:* `compute_risk_score` in `backend/app/services/risk.py`.

**Risk snapshot** — A database record of a calculated risk score and band at a point in time. *In project:* `persist_risk_snapshot` in `backend/app/services/risk_data.py`.

**Threshold (attendance)** — The minimum required fraction of planned classes that must be attended. *In project:* `DEFAULT_THRESHOLD` in `backend/app/services/buffer.py`.

**Worker (risk recalculation)** — A background loop that recalculates snapshots for enrolled student-course pairs periodically. *In project:* `run_risk_recalculation_worker` in `backend/app/workers/risk_worker.py`.

*Updated after: Lesson 4*
## Additional notices and audience terms

**Audience spec** — A set of filters that describes intended notice recipients. *In project:* `AudiencePreviewRequest` and `_resolve_targeted_audience` in `backend/app/api/v1/endpoints/notices.py`.

**Recipient snapshot** — The recipients selected for one notice send, recorded as notice/user rows at publication time. *In project:* `NoticeRecipientModel` in `backend/app/models/notice.py`.

**Notice deadline candidate** — A date/time suggestion extracted from notice text; it is not stored as a task unless the sender includes it when publishing. *In project:* `backend/app/services/notice_extractor.py` and `NoticeDeadlineModel`.

**Notification de-duplication key** — A string used to avoid creating the same in-app alert more than once. *In project:* `_upsert_notification` in `backend/app/services/notification_service.py`.

**Seen/read/done tracking** — Per-recipient timestamps that record opening or acknowledging a notice. The current seen route sets both read and seen; done is separate. *In project:* `NoticeRecipientModel` and routes in `backend/app/api/v1/endpoints/notices.py`.

*Updated after: Lesson 5*

## Additional timetable terms

**Clash detection** — A check for overlapping class intervals that share a teacher, room or section. In the current backend it returns warnings; publication requires an explicit confirmation if clashes remain. *In project:* `detect_clashes` in `backend/app/api/v1/endpoints/timetable.py`.

**Period configuration** — A version-specific mapping from a day and period label to start/end times, optionally marked as a break. *In project:* `PeriodConfigModel` in `backend/app/models/timetable.py`.

**Timetable diff** — A comparison between a proposed version and a published version, used to summarize edits and identify affected users. *In project:* `calculate_slot_diff` in `backend/app/api/v1/endpoints/timetable.py`.

**Timetable version** — A department/semester schedule container with a lifecycle status and associated slots and period configurations. *In project:* `TimetableVersionModel` in `backend/app/models/timetable.py`.

*Updated after: Lesson 6*

## Additional leave and student-support terms

**Condonation** — A recommendation and official decision related to a student's attendance record. In this code, approval logs the decision but does not change attendance percentage. *In project:* `CondonationRequestModel` and routes in `backend/app/api/v1/endpoints/condonation.py`.

**Dry run** — A validation pass that processes proposed input without creating a committed upload batch. *In project:* `dry_run=True` in `ingest_attendance_file` called by the attendance preview route.

**Intervention** — A human-recorded supportive action with an optional follow-up date, outcome and risk baseline. *In project:* `InterventionModel` and `backend/app/api/v1/endpoints/interventions.py`.

**Needs-attention trigger** — A rule that surfaces a student-course pair after consecutive absences or worsening risk band snapshots. It prompts staff follow-up; it is not a sanction. *In project:* `get_needs_attention_for_faculty` in `backend/app/services/attendance_stats.py`.

**Upload batch backup** — Stored IDs of created attendance rows/sessions and old status values needed to reverse a committed file upload. *In project:* `AttendanceUploadBatchModel` and `backend/app/services/csv_ingest.py`.

*Updated after: Lesson 7*

## Dean analytics and admin terms

**Rolling window** — A time interval defined relative to the current time; each trend bucket covers a seven-day span rather than a calendar week. *In project:* `_compute_department_trends` in `backend/app/api/v1/endpoints/departments.py`.

**Risk snapshot coverage** — Which students have a risk snapshot available for an interval; missing coverage means the chart does not represent every enrolled student. *In project:* `RiskSnapshotModel` records consumed by department trends.

**Student-wide risk band** — A student's latest risk classification independent of a particular course; reusing it for each enrollment does not make it a course-specific score. *In project:* department hotspot and mentor-load calculations.

**Latest configuration row** — The newest stored risk-config record selected by the API; updates append a new record. *In project:* admin risk-config handlers in `backend/app/api/v1/endpoints/admin.py`.

**Telemetry** — Measurements or probes of live system state; a fixed status string is not live telemetry. *In project:* admin stats response in `backend/app/api/v1/endpoints/admin.py`.

*Updated after: Lesson 8*

## Frontend terms

**Component** — A reusable React function that describes part of the browser interface and updates when its inputs or state change. *In project:* page components under `frontend/src/pages/`.

**Route guard** — Client-side route logic that redirects or blocks rendering based on login state or role. It improves navigation but does not replace server authorization. *In project:* `PrivateRoute` and `RoleGuard` in `frontend/src/app/router.jsx`.

**Context** — A React mechanism for sharing values across a component tree without passing each value through every intermediate component. *In project:* `AuthContext` shares the signed-in user and active role.

**Query key** — The identifier React Query uses to store and retrieve a server response; inputs that change the response belong in the key. *In project:* `['calendar-view', year, month, courseFilter]` in `StudentCalendar.jsx`.

**Stale time** — The interval during which a cached query is considered fresh and can be reused without an automatic refresh. *In project:* the three-minute default in `frontend/src/app/providers.jsx`.

**Query invalidation** — Marking cached query results stale so active views can fetch updated server state after a mutation. *In project:* calendar and timetable mutation success handlers.

**Interceptor** — A function Axios runs before a request or after a response, often to attach credentials or centralize error handling. *In project:* `frontend/src/api/client.js`.

**Reduced motion** — An operating-system/browser preference asking interfaces to limit animation and movement. *In project:* `ProductScene.jsx` and `ProductScene.css`.

**ARIA** — Accessibility attributes that add roles, names, states or relationships for assistive technologies. *In project:* alerts, labels and the decorative scene's `aria-hidden` setting.

*Updated after: Lesson 9*
