# Lesson 2 — Data layer

## A. Goal

After this lesson, you can:

- Explain the SQL tables and key relationships from the actual SQLAlchemy models.
- Trace how an engine, session, transaction and Alembic revision relate to each other.
- State what PostgreSQL, SQLite, MongoDB and Redis are used for in the code, and where the architecture docs overstate or simplify that use.

## B. Theory — organized records and safe change history

A **relational database** stores structured records in tables. A row is one record; a column stores one property. A **primary key (PK)** identifies a row. A **foreign key (FK)** points from one table to a row in another and lets the database enforce that reference. Think of a foreign key like a student's ID written on an attendance sheet: it links the sheet to the student record without copying the student's name onto every attendance row.

An **ORM (object-relational mapper)** lets Python represent database tables as classes. AcadFlow uses **SQLAlchemy**: each model class declares columns and constraints, while queries and writes use SQLAlchemy `Session` objects. A `ForeignKey` tells the database how records connect; it does not by itself create Python-side object navigation. In the inspected model files there are no SQLAlchemy `relationship()` declarations, so code typically queries related rows explicitly.

A **transaction** groups database changes so they can be committed together or rolled back. **ACID** is a set of transaction properties: atomicity (all-or-nothing), consistency (rules remain true), isolation (concurrent work is separated appropriately), and durability (committed changes persist). One SQL transaction can make an attendance update and its SQL audit row commit together. It cannot atomically include a separate MongoDB write without extra coordination.

A database **schema** is the structure of its tables and constraints. A **migration** is a versioned instruction for changing that structure. **Alembic** is SQLAlchemy's migration tool. Each **revision** has an `upgrade()` function and usually a `downgrade()` function. Think of revisions as a sequence of small, numbered renovations: `upgrade head` applies the sequence; downgrade reverses revisions where reversal is defined. AcadFlow has ten linked revision files from `001_initial_schema` through `010_leave_lectures`.

**Third normal form (3NF)** is a relational design goal that stores each fact in one appropriate place and connects records by keys, reducing duplicate and inconsistent updates. The PRD describes PostgreSQL as 3NF (section 10), but this lesson does not prove formal 3NF for every table. The models do use separate entities and join tables for several many-to-many links.

## C. Where it lives

- `backend/app/db/base.py` — SQLAlchemy `DeclarativeBase`, the parent class for model metadata.
- `backend/app/models/__init__.py` — imports model classes so SQLAlchemy metadata and Alembic can see them.
- `backend/app/models/` — current table definitions and constraints.
- `backend/app/db/postgres.py` — chooses the runtime engine and creates the session factory.
- `backend/alembic.ini`, `backend/alembic/env.py` — Alembic settings and migration execution environment.
- `backend/alembic/versions/001_initial_schema.py` through `010_leave_lectures.py` — schema history.
- `backend/app/db/mongo.py`, `backend/app/core/audit.py` — Mongo client setup and one audit sink.
- `backend/app/db/redis.py` and `backend/app/core/{session,tokens,lockout,rate_limit}.py` — Redis setup and actual Redis-backed state uses.
- `backend/app/models/notification.py` and `backend/app/models/audit.py` — important evidence that notifications and some audit entries are also relational.

## D. How it works — data path and schema

### Runtime engine and transaction path

The backend uses a synchronous SQLAlchemy **engine**, the object that manages database connections. `backend/app/db/postgres.py` checks `USE_POSTGRES`; without a truthy value it selects a local SQLite file. If PostgreSQL is requested but the connection fails, the code replaces that engine with SQLite. A `SessionLocal` factory creates a session for database work. A route or service adds model changes to the session, then calls `commit()` to persist them; closing a session is not the same as committing it.

```mermaid
flowchart TD
    Settings[DATABASE_URL setting]
    Flag[USE_POSTGRES environment flag]
    Select{PostgreSQL enabled?}
    PG[(PostgreSQL engine)]
    SQLite[(SQLite file engine)]
    Factory[SessionLocal factory]
    Session[Request SQLAlchemy Session]
    Models[Model objects and queries]
    Tx[Transaction: commit or rollback]

    Settings --> Select
    Flag --> Select
    Select -->|No| SQLite
    Select -->|Yes and connection works| PG
    Select -->|Yes but connect fails| SQLite
    PG --> Factory
    SQLite --> Factory
    Factory --> Session
    Session --> Models
    Models --> Tx
```

The default `DATABASE_URL` string in config is PostgreSQL-shaped, but the runtime still selects SQLite unless `USE_POSTGRES` is truthy. This is a code-versus-configuration distinction: the URL alone does not select PostgreSQL.

### ER diagram from model foreign keys

The diagram below shows the main relationships that are explicitly represented by FKs in the models. `ENROLMENTS`, `COURSE_STAFF`, `DEAN_ASSIGNMENTS` and `MENTOR_ASSIGNMENTS` are join tables. The arrows do not imply that ORM `relationship()` properties exist.

```mermaid
erDiagram
    DEPARTMENTS ||--o{ USERS : department_id
    ORGANIZATIONS ||--o{ USERS : organization_id
    USERS ||--o| STUDENTS : shared_user_id
    USERS ||--o{ DEAN_ASSIGNMENTS : assigned_dean
    DEPARTMENTS ||--o{ DEAN_ASSIGNMENTS : assigned_department
    USERS ||--o{ MENTOR_ASSIGNMENTS : mentor
    STUDENTS ||--o{ MENTOR_ASSIGNMENTS : mentee
    SEMESTERS ||--o{ COURSES : contains
    DEPARTMENTS ||--o{ COURSES : offers
    COURSES ||--o{ ENROLMENTS : has
    STUDENTS ||--o{ ENROLMENTS : takes
    COURSES ||--o{ COURSE_STAFF : staffed_by
    USERS ||--o{ COURSE_STAFF : teaches
    COURSES ||--o{ CLASS_SESSIONS : holds
    CLASS_SESSIONS ||--o{ ATTENDANCE_RECORDS : records
    STUDENTS ||--o{ ATTENDANCE_RECORDS : has
    COURSES ||--o{ ASSIGNMENTS : sets
    ASSIGNMENTS ||--o{ SUBMISSIONS : receives
    STUDENTS ||--o{ SUBMISSIONS : submits
    STUDENTS ||--o{ RISK_SNAPSHOTS : assessed
    COURSES ||--o{ RISK_SNAPSHOTS : worst_course
    RISK_CONFIG ||--o{ RISK_SNAPSHOTS : configuration
    USERS ||--o{ NOTIFICATIONS : receives
    USERS ||--o{ AUDIT_LOG : acts
```

One important path is `Course → ClassSession → AttendanceRecord ← Student`. The project ER drawing in `docs/architecture/er-diagram.md` simplifies this as a direct Course-to-AttendanceRecord edge and omits ClassSession; the model FKs show that intermediate table. The current table declarations also implement student-course and user-course staffing as separate composite-key join tables.

### Example transaction

In `backend/app/api/v1/endpoints/attendance.py`, an attendance edit changes `record.status`, constructs a relational `AuditLogModel`, adds the audit row, then calls one `db.commit()` (`attendance.py:272–290`). Those two SQL changes are submitted in the same session transaction. Later risk recomputation happens after the commit at lines 292–296, so it is not part of that same atomic transaction.

### Migration chain

`backend/alembic/env.py` imports `Base.metadata` (SQLAlchemy's collected table definitions) from the models, converts PostgreSQL URL schemes to the synchronous `psycopg` driver, and runs migrations online or offline. Online mode uses the runtime `app_engine`; it enables `render_as_batch=True` for batch-style schema changes such as SQLite table alterations. It does not use `DATABASE_URL` to construct that online engine itself: it imports `app.db.postgres.engine`, so the `USE_POSTGRES` flag affects online migrations too. By contrast, offline mode uses the URL from settings. Startup's `Base.metadata.create_all()` creates missing tables; it is not a substitute for applying Alembic revisions.

The revision chain observed in `down_revision` values is:

| Revision | Change summarized from migration source |
|---|---|
| `001_initial_schema` | Initial relational tables, constraints and indexes. |
| `002_new_features` | Replaces a stub notifications table with the SQL notifications table and adds student holidays. |
| `003_phase1_reframe_language` | No schema operation; both `upgrade()` and `downgrade()` are `pass`. |
| `004_phase2_leave_condonation` | Adds leave and condonation tables plus risk config fields. |
| `005_phase3_interventions_collision` | Adds intervention records and a risk config threshold. |
| `006_phase4_dean_trends` | Adds an index for risk trend queries. |
| `007_phase5_enhancements` | Adds attendance upload batch records. |
| `008_partA_notices` | Adds notice, recipient, deadline and audience preset schema, plus config/student fields. |
| `009_partB_timetable` | Adds room, timetable versions, periods and slots, with related fields. |
| `010_leave_lectures` | Adds lecture-level session identity and lecture-specific leave fields/settings. |

Current models and migrations must be read together. For example, `StudentModel.section` is present in `user.py:71` and introduced by revision 008; `ClassSessionModel.lecture_no` and its three-column unique key match revision 010's `upgrade()` logic. A model describes the current desired mapping; a migration records how an older database is changed to reach it.

One migration safety detail: revision 002 says it drops an old stub notifications table, but its code checks only whether a table named `notifications` exists (`002_new_features.py:20–25`); it does not verify that the existing table is the stub before dropping it. In the normal ordered history the preceding initial revision is expected, but an incorrectly stamped or manually altered database could lose notification rows. Migration execution and recovery behavior were NOT VERIFIED here.

### MongoDB and Redis: actual use versus documentation

- **MongoDB:** `backend/app/db/mongo.py` creates a Motor client (Motor is the Python async MongoDB driver) from its configured URI. `backend/app/core/audit.py` writes structured events to the `audit_logs` collection when that database exists. If the write fails or Mongo is absent, this logger appends the event to a process-local memory list; that is not durable storage. In parallel, many endpoints write some audit events to the SQL `audit_log` table. The code therefore has two audit paths, not one unified Mongo-only audit store.
- **Redis:** `backend/app/db/redis.py` creates a Redis client or a `DummyRedis` that raises on operations. `SessionStore` uses Redis for session records; `TokenService` uses it for revocation keys; `LockoutPolicy` uses it for failed-login counters; `RateLimiter` uses it for sliding-window counters. These classes catch Redis failures and use in-process dictionaries/lists, which do not share state across application processes and disappear on restart.
- **Dashboard cache:** `leave.py:50–59` tries to delete `dashboard:`, `attendance:` and `risk:` keys. A search of the backend call sites found no corresponding writers for those key names. Dashboard caching as described in the PRD is therefore NOT VERIFIED as implemented; only these invalidation attempts were found.
- **Notifications:** notification rows are stored in SQL `notifications` via `NotificationModel` and migration 002, not in MongoDB as `docs/architecture/why-three-stores.md` suggests.

## E. Line-by-line walkthrough

| File and lines | Code | What it does | Why it is written this way |
|---|---|---|---|
| `backend/app/db/base.py:1–5` | `class Base(DeclarativeBase): pass` | Defines the parent for declarative model classes and their metadata. | Alembic can compare this metadata with a database schema. |
| `backend/app/models/user.py:39–71` | `UserModel`, `StudentModel` | Maps shared login fields and separate student-only fields. `students.user_id` is both PK and FK to `users.id`. | The student profile extends a user record without duplicating login columns. |
| `backend/app/models/enrollment.py:9–19` | `student_id` and `course_id` both `primary_key=True` | Models a student-course many-to-many link with a composite primary key. | The key pair prevents duplicate enrollment rows for the same student/course. |
| `backend/app/models/attendance.py:21–55` | `ClassSessionModel`; `AttendanceRecordModel` | Defines a course session and a per-student attendance row linked to that session. It adds unique and check constraints. | Sessions provide a date/lecture unit; attendance records connect students to those units. |
| `backend/app/db/postgres.py:11–22` | `use_postgres_env = ...` and URL scheme conversion | Gates PostgreSQL on `USE_POSTGRES` and rewrites URL schemes for the synchronous driver. | The async URL in settings cannot be passed unchanged to this synchronous engine path. |
| `backend/app/db/postgres.py:25–57` | `if use_postgres_env: ...`; `if not is_connected: ...` | Attempts PostgreSQL only when enabled, then creates a SQLite engine otherwise or after a failed connection. | Local development can run without a separate database server. |
| `backend/app/db/postgres.py:59–70` | `set_sqlite_pragma(...)`<br>`SessionLocal = sessionmaker(...)` | Enables SQLite write-ahead logging, foreign-key enforcement and other pragmas, then creates the session factory. | SQLite does not enforce foreign keys unless configured; sessions are bound to the selected engine. |
| `backend/app/api/v1/endpoints/attendance.py:272–290` | `record.status = ...`<br>`db.add(audit)`<br>`db.commit()` | Writes an attendance correction and its SQL audit row within the same commit. | Keeping those SQL writes in one transaction avoids committing only one of them in the normal path. |
| `backend/alembic/env.py:20–29` | `target_metadata = Base.metadata`<br>`get_sync_url()` | Makes model metadata available to Alembic and normalizes the configured URL for sync use. | Alembic needs model metadata and a usable driver URL. |
| `backend/alembic/env.py:47–67` | `app_engine`; `render_as_batch=True`<br>`context.run_migrations()` | Runs online migrations using the app engine and batch operations. | Batch mode helps with schema alterations on SQLite; the engine selection follows the runtime adapter. |
| `backend/alembic/versions/010_leave_lectures.py:20–68` | `upgrade()` inspects columns and unique constraints before altering them. | Adds `lecture_no`, updates session uniqueness, adds leave fields and risk config flags. | Conditional checks accommodate databases whose schema may already contain some of these changes. |
| `backend/app/core/audit.py:81–122` | `AuditLogger.log_event(...)`<br>`await self.db.audit_logs.insert_one(...)` | Redacts selected field names, constructs a structured event, tries Mongo, then always records an in-memory copy. | Flexible audit event fields fit a document; however, the memory copy is not a durable fallback. |
| `backend/app/db/redis.py:9–26, 42–69` | `DummyRedis` methods raise; client setup selects Redis or dummy. | Exposes the same basic async operations when Redis is absent, with calls failing into service-level fallback handling. | Callers can choose their own fallback policy; simply receiving a client object does not mean Redis is connected. |

### Other model and migration summaries

These model modules define classes and table metadata rather than domain functions:

| File | Model/class summary |
|---|---|
| `models/course.py` | Semester, holiday, course and course-staff tables; course-staff is a join table. |
| `models/assignment.py`, `models/submission.py` | Assignment records and versioned student submissions. |
| `models/risk.py` | Risk configuration and dated student risk snapshots. |
| `models/notice.py`, `models/notification.py` | Notice audience/recipient/deadline records and relational notifications. |
| `models/audit.py` | Relational audit events with a user actor FK. |
| `models/leave.py`, `models/intervention.py` | Leave, condonation and intervention records. |
| `models/timetable.py` | Rooms, timetable versions, period configurations and slots. |
| `models/student_holiday.py` | Student-planned absence dates. |
| `models/attendance.py` | Class sessions, attendance rows and upload batches. |
| `models/user.py`, `models/enrollment.py` | User/student profiles, assignments, preferences and course enrollment. |
| `models/__init__.py` | Imports model classes and exposes them so `Base.metadata` is populated. |

Migration functions are `upgrade()` / `downgrade()` in each `backend/alembic/versions/NNN_*.py`: 001 creates initial tables; 002 replaces stub notifications/adds holidays; 003 is a no-op language revision; 004 adds leave/condonation; 005 interventions/config; 006 an index; 007 attendance upload batches; 008 notices; 009 timetable; 010 lecture leave fields. The precise operations are in each revision file and were summarized from source during this lesson.

## F. Design decisions

- **Relational core:** attendance, enrollments, assignments and submissions have explicit keys and constraints, so ordinary SQL transactions can preserve those links.
- **Join tables:** course enrollment, course staffing, mentor assignments and dean assignments each model links between records without duplicating the joined entities.
- **Separate migration history:** versioned schema changes support existing databases; `create_all()` alone cannot describe a safe transition from an older schema.
- **SQLite default:** removes the requirement to run a database server for local use. PostgreSQL remains selectable, but SQLite and PostgreSQL are different dialects; the code uses SQLite pragmas and Alembic batch mode to account for some differences.
- **Mongo/Redis separation:** the design notes propose specialization by data type, but implementation is narrower: Mongo audit events, Redis sessions/security counters, and SQL notifications and some audits.

## G. Bugs and lessons from this project

1. **Architecture notes overstate store placement.** `docs/architecture/why-three-stores.md` assigns notifications to Mongo and describes Redis for cache and background deduplication. Current source defines `NotificationModel` in SQL and the Redis users found here are sessions, token revocation, lockout, rate limits and cache-key deletion attempts. Do not repeat the architecture note as current behavior.
2. **The repository ER diagram skips a table.** It draws Course directly to AttendanceRecord; the model FKs route through `ClassSessionModel`. This changes how date and lecture identity are represented.
3. **There are two audit sinks.** Some endpoint paths create `AuditLogModel` rows in SQL; other paths call the Mongo-oriented `AuditLogger`. Those writes are not a single cross-database transaction, and the Mongo logger's fallback is in-memory only.
4. **Alembic online/offline selection differs.** Online mode imports the runtime engine, which defaults to SQLite unless `USE_POSTGRES` is truthy; offline mode takes `settings.DATABASE_URL`. If those are not aligned, offline SQL generation can target a different database dialect (the SQL syntax/features used by a database) than online execution. The migration code was inspected, but migration execution was NOT VERIFIED in this lesson.
5. **Not all in-memory fallbacks behave like shared Redis.** A dictionary in one Python process cannot coordinate lockout or rate limits across multiple server processes. The fallback favors demo availability over distributed consistency.

## H. Check yourself

1. Why does an attendance record point to a class session rather than directly to a course?
2. What makes `EnrolmentModel` a join table, and how does it prevent duplicate pairs?
3. When does this repository select PostgreSQL at runtime?
4. What is the difference between a model definition and an Alembic migration?
5. Which database stores notification rows in the current model code?

## I. Practice

Use a scratch branch. Describe the edits and expected result; do not make or run them in this lesson.

1. Add a nullable `office_hours` field to a scratch course model and create a migration. Expected result: existing rows remain valid, and the new database column appears after upgrading.
2. Add an explicit relationship declaration for a scratch model pair, leaving existing code untouched. Expected result: a new Python object-navigation path can be demonstrated without changing the FK itself.
3. Write a scratch transaction that updates one attendance row and inserts an audit row before one commit. Expected result: either both writes persist or both can be rolled back together.

## J. Viva Q&A

1. **What does SQLAlchemy do here?** It maps Python classes to relational tables and provides sessions and query tools; the database still enforces keys and constraints.
2. **What is the difference between a foreign key and `relationship()`?** A foreign key is a database constraint linking columns; `relationship()` adds ORM-side object navigation. The inspected models define the former and do not declare the latter.
3. **Why is enrollment a separate table?** It connects students to courses as a many-to-many relation and stores enrollment-specific data such as `enrolled_on`.
4. **Explain a composite primary key in enrollment.** The pair `(student_id, course_id)` uniquely identifies one enrollment row, preventing duplicate enrollment of that student in that course.
5. **What does `db.commit()` do?** It asks the database to commit the pending writes in the current session transaction. It is not performed automatically by `get_db()`.
6. **Why use Alembic if `create_all()` exists?** `create_all()` can create missing tables, but it does not encode ordered upgrades and downgrades for changes to existing schema.
7. **How is PostgreSQL selected?** `USE_POSTGRES` must be truthy; a failed connection falls back to SQLite. The configured database URL alone does not turn the flag on.
8. **What actually goes to MongoDB?** The `AuditLogger` writes its structured events to `audit_logs` if a Mongo database is available; other audit rows are also persisted in SQL by some endpoint paths.
9. **What does Redis actually support in the inspected code?** Sessions, revoked-token keys, login lockout state and rate-limit counters. There are dashboard-key deletion attempts, but no matching cache writers were found.
10. **What should you say about a claimed three-store design?** Explain the code: SQL stores notifications and core records, Mongo is one audit sink, and Redis backs several security state features. The architecture note describes broader intentions than the code confirms.

## ANSWERS

1. A class session identifies the date and lecture number; multiple students' attendance rows can refer to that single session.
2. It has foreign keys to a student and a course and both columns form its primary key, so each pair can appear once.
3. Only when `USE_POSTGRES` is set to a truthy value; otherwise, or if its connection attempt fails, the runtime uses SQLite.
4. A model is the current Python mapping of tables; a migration is a versioned operation that moves an existing database schema between states.
5. SQL, in the `notifications` table represented by `NotificationModel` and migration 002.
