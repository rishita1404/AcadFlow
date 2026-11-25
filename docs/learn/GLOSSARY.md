# AcadFlow Glossary

Terms introduced in completed lessons. Definitions are short; each entry points to where the idea appears in this project. This glossary will grow with each lesson.

## A

**Application factory** — A function that creates and configures an application object. *In project:* `create_app()` in `backend/app/main.py`.

**APIRouter** — FastAPI's object for grouping related routes under a shared path prefix. *In project:* `backend/app/api/v1/router.py`; individual endpoint modules.

**API (Application Programming Interface)** — A set of rules that lets one program ask another program for data or an action. AcadFlow's browser client uses HTTP endpoints exposed by the backend. *In project:* `backend/app/api/v1/router.py`; `frontend/src/api/`.

**Architecture** — The arrangement of parts in a system and how they communicate. *In project:* `backend/app/`, `frontend/src/`, `ml/`, `deploy/`; `backend/app/main.py`.

## B

**Backend** — The server-side part of an application that handles requests, rules and data access. *In project:* `backend/app/`.

## C

**Cache** — A temporary copy of data kept for quicker reuse; it can be discarded and rebuilt. *In project:* Redis adapter at `backend/app/db/redis.py`; frontend query setup in `frontend/src/app/providers.jsx` (the exact project-wide cache usage will be inspected in a later lesson).

**Coroutine** — An asynchronous function that can pause while waiting for work so other tasks can run. *In project:* worker functions launched from `backend/app/main.py`.

**CORS (Cross-Origin Resource Sharing)** — A browser policy that controls whether a page from one origin may call a server at another origin. *In project:* `CORSMiddleware` setup in `backend/app/main.py`.

**Dependency injection (DI)** — A pattern where a framework supplies a function with required objects instead of making it construct them itself. *In project:* `Depends(get_db)` and user dependencies in `backend/app/api/`.

## D

**Database** — An organized place to store and retrieve application data. *In project:* `backend/app/db/`.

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

**MongoDB** — A document database that stores flexible records rather than rows in related tables. This code can configure a MongoDB client; its role and actual callers will be examined in Lesson 2. *In project:* `backend/app/db/mongo.py`.

**Middleware** — Code that runs around requests or responses to provide shared behavior such as headers. *In project:* `backend/app/core/middleware.py`; registration in `backend/app/main.py`.

## O

**ORM (Object-Relational Mapper)** — A library that maps database rows to programming-language objects. SQLAlchemy is the ORM used by AcadFlow. *In project:* `backend/app/models/`, `backend/app/db/postgres.py`.

**OpenAPI** — A standard format for describing an HTTP API so tools can display or generate documentation. *In project:* FastAPI is configured with an OpenAPI path in `backend/app/main.py`.

**Pydantic Settings** — Pydantic's settings support for reading typed configuration from environment variables and optional `.env` files. *In project:* `backend/app/core/config.py`.

## P

**PostgreSQL** — A relational database server. AcadFlow can select it when `USE_POSTGRES` is enabled. *In project:* `backend/app/db/postgres.py`.

**PRD (Product Requirements Document)** — A document describing the product's goals, intended behavior and constraints. Requirements need to be checked against code before describing implementation. *In project:* `AcadFlow_Unified_Academic_Platform_PRD_updated.docx`.

**Pydantic** — A Python library used to validate and shape data based on declared types. *In project:* `backend/app/schemas/`; the detailed request/response path is Lesson 1.

## R

**React** — A JavaScript library for building user interfaces from reusable components. *In project:* `frontend/src/`.

**Redis** — An in-memory key-value data store often used for fast temporary data. This repository configures a Redis client with a dummy fallback; specific working features are covered in Lesson 2. *In project:* `backend/app/db/redis.py`.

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

**SQLAlchemy** — A Python SQL toolkit and ORM for working with relational databases. *In project:* `backend/app/models/`, `backend/app/db/postgres.py`.

**Synthetic data** — Artificially generated records that do not represent real people. The PRD calls for synthetic seed data; particular seed contents are described in README and seed code. *In project:* `scripts/seed_data.py`; PRD section 5.

## U

**Uvicorn** — A server program that runs Python web applications such as FastAPI. *In project:* local startup command in `README.md`.

## V

**Vite** — A frontend development server and build tool. In this project it serves the React app on port 3000 and proxies `/api` requests to the backend on port 8000. *In project:* `frontend/vite.config.js`.

## W

**Worker (background worker)** — A task that runs alongside the request-serving application to do work periodically or outside a user's direct request. *In project:* `backend/app/workers/`; worker startup in `backend/app/main.py`.

---

*Updated after: Lesson 0*
