# Lesson 1 — Backend foundations

## A. Goal

After this lesson, you can:

- Trace a request from the FastAPI app factory through a router to a route handler.
- Explain how Pydantic validates input and shapes output, and how FastAPI injects dependencies.
- Describe AcadFlow's configuration and error response format, including implementation gaps.

## B. Theory — a request desk with reusable helpers

A **backend** is the server side of an application. Think of its API as a request desk: a route tells the desk which requests it handles, a schema describes the form the request must follow, and a handler performs the work. A response model describes the shape the handler should return.

**FastAPI** is the Python web framework that connects those pieces. A **route** is a URL and HTTP method pair, such as `GET /courses`. An **endpoint handler** is the Python function that runs for that route. An **APIRouter** is a way to group related routes before attaching them to the main application. A **schema** is a declared data shape; AcadFlow uses **Pydantic**, a Python library that validates values against declared types and constraints.

**Dependency injection (DI)** means the framework supplies a function with reusable things it needs rather than making the function construct them itself. For example, FastAPI can call a database-session provider and pass its result to a route. The route declares the need using `Depends(...)`. This resembles passing an object into a Java constructor, except FastAPI resolves it for each request and manages generator cleanup.

An **environment variable** is configuration supplied outside the source code when a program starts. An **exception handler** is a function that converts a raised error into an HTTP response. HTTP status `422` means the request shape or values failed validation; `403` means the request is understood but forbidden; `500` means an unexpected server error.

## C. Where it lives

- `backend/app/main.py` — creates FastAPI, registers shared middleware and exception handlers, mounts the API router.
- `backend/app/api/v1/router.py` — groups endpoint routers under paths such as `/courses` and `/auth`.
- `backend/app/api/v1/endpoints/` — route functions. This lesson uses `courses.py` as an example.
- `backend/app/schemas/` — Pydantic request and response shapes. This lesson uses `course.py` and `common.py`.
- `backend/app/api/deps.py` — token-based current-user dependencies and a role dependency factory.
- `backend/app/core/deps.py` — database-session dependency and an authorization wrapper.
- `backend/app/core/config.py` — settings and a production secret-key validator.
- `backend/app/core/errors.py` — custom exceptions and JSON error handlers.
- `backend/app/core/authorization.py` — permission decisions; Lesson 3 examines its full rules.

## D. How it works — one course-list request

The browser asks for `GET /api/v1/courses`. `main.py` attaches `api_router` under the configured `/api/v1` prefix. `router.py` attaches the course router under `/courses`. In `courses.py`, an empty route suffix (`@router.get("")`) therefore matches that full path. FastAPI resolves the declared dependencies, validates query values, calls `list_courses`, and uses the response model to serialize the returned page.

```mermaid
sequenceDiagram
    participant Browser
    participant App as FastAPI app
    participant Router as API routers
    participant Depends as Dependency providers
    participant Handler as list_courses
    participant DB as SQLAlchemy session

    Browser->>App: GET /api/v1/courses?page=1
    App->>Router: Match /api/v1 + /courses + empty suffix
    Router->>Depends: Resolve get_db and optional current user
    Depends-->>Handler: Inject db and user claims or None
    Handler->>DB: Query, count and fetch page
    DB-->>Handler: Course rows
    Handler-->>App: PaginatedResponse[CourseOut]
    App-->>Browser: JSON response
```

The authorization detail in this particular endpoint deserves care: the handler calls `can_access(...)`, but does not inspect its Boolean result. The provider also returns `True` for a missing user. That differs from `get_needs_attention`, which calls `verify_access(...)` and expects a denial to raise. So the course-list example demonstrates DI, but it must not be presented as proof that its access decision is enforced.

## E. Line-by-line walkthrough

### App construction — `backend/app/main.py`

| Lines | Code | What it does | Why it is written this way |
|---|---|---|---|
| 17–22 | `def create_app() -> FastAPI:`<br>`app = FastAPI(..., openapi_url=f"{settings.API_V1_STR}/openapi.json")` | Creates an app and sets its title, version and generated API-description URL. | A single construction function keeps app wiring together. The instance is also assigned to `app` at line 97 for Uvicorn to import. |
| 25–36 | `app.add_middleware(...)`<br>`register_error_handlers(app)`<br>`app.include_router(api_router, prefix=settings.API_V1_STR)` | Adds request/response middleware, installs shared exception handlers, and mounts all API routes under the configured prefix. | Shared behavior is attached once instead of duplicated in every handler. |
| 85–94 | `@app.get("/ready")`<br>`return app` | Adds a top-level readiness route and returns the configured application. | Health checks are defined outside the versioned feature router. |

### Route assembly — `backend/app/api/v1/router.py`

| Lines | Code | What it does | Why it is written this way |
|---|---|---|---|
| 25–36 | `api_router = APIRouter()`<br>`api_router.include_router(courses.router, prefix="/courses", ...)` | Creates the parent router and mounts feature routers under readable path prefixes. | Keeps route registration separate from route logic. `courses.faculty_router` is separately mounted at `/faculty`. |
| 38–54 | `include_router(assignments.router, prefix="/assignments", ...)` and similar calls | Adds the remaining feature routers. | A feature module can own its own route functions while the app keeps one registration list. |

### Request, dependencies and response — `backend/app/api/v1/endpoints/courses.py`

| Lines | Code | What it does | Why it is written this way |
|---|---|---|---|
| 21–24 | `@router.get("", response_model=PaginatedResponse[CourseOut])`<br>`page: int = Query(1, ge=1, ...)` | Declares the course-list route and validates that the requested page is at least 1. | The response declaration helps FastAPI document and serialize the returned data. Query constraints reject invalid input before the handler's main work. |
| 25–33 | `department_id: Optional[int] = Query(None, ...)`<br>`db: Session = Depends(get_db)`<br>`current_user = Depends(get_current_user_optional)` | Declares optional filters and two dependencies. | FastAPI supplies a SQLAlchemy session and either decoded user claims or `None`. |
| 34–43 | `can_access(...)`<br>`query = select(CourseModel)`<br>`query.where(...)` | Calls an access helper and builds optional filters. | Important caveat: `can_access` returns `bool`, but the return value is ignored here; see Section G. |
| 45–60 | `total = db.scalar(...)`<br>`items = db.scalars(query.offset(offset).limit(page_size)).all()` | Counts matching rows, calculates the offset and fetches one page. | Counting before limit gives a total for pagination; offset and limit select the requested slice. |
| 62–75 | `CourseOut.model_validate(item)`<br>`return PaginatedResponse(...)` | Converts ORM objects to output schemas, adds summary values, and returns items plus page metadata. | The explicit schema keeps response fields predictable. |

### Schemas — `backend/app/schemas/course.py` and `common.py`

| Lines | Code | What it does | Why it is written this way |
|---|---|---|---|
| `course.py` 6–18 | `class CourseBase(BaseModel):`<br>`code: str = Field(..., min_length=1, max_length=50, ...)` | Defines shared course fields and validation constraints. `...` marks required values. | One shared shape avoids repeating the same course fields in create and output schemas. |
| `course.py` 21–31 | `class CourseCreate(CourseBase): pass`<br>`class CourseUpdate(BaseModel): ... Optional[...]` | Reuses required fields for creation and allows optional fields for partial updates. | A caller can send only fields to change in an update. |
| `course.py` 34–40 | `class CourseOut(CourseBase): id: int`<br>`model_config = ConfigDict(from_attributes=True)` | Adds output-only fields and lets Pydantic read values from object attributes. | Database model objects can be converted into response data. |
| `common.py` 17–23 | `class PaginatedResponse(BaseModel, Generic[T]):`<br>`items: List[T]`<br>`total: int` | Defines a reusable page wrapper whose item type can be `CourseOut` or another schema. | Generic typing documents the element type without inventing a different wrapper for every endpoint. |

### Dependency injection — `backend/app/core/deps.py` and `backend/app/api/deps.py`

| Lines | Code | What it does | Why it is written this way |
|---|---|---|---|
| `core/deps.py` 9–15 | `db = SessionLocal()`<br>`yield db`<br>`finally: db.close()` | Creates a database session, lends it to the request, and closes it when request handling finishes. | `yield` lets FastAPI run setup before the handler and cleanup after it. This function does not itself call `commit()`. |
| `api/deps.py` 15–18 | `OAuth2PasswordBearer(tokenUrl=...)` | Tells FastAPI how to read a bearer token from the authorization header and documents the token URL. | Reused security dependencies avoid repeating extraction logic. |
| `api/deps.py` 21–34 | `get_current_user(...)`<br>`await token_service.verify_token(...)` | Validates an access token and raises HTTP 401 when validation fails. | Protected routes can declare one dependency instead of decoding tokens themselves. Token internals are Lesson 3. |
| `api/deps.py` 46–58 | `def require_roles(*roles: str):`<br>`allowed = set(roles) | {"admin"}` | Builds a dependency that checks a role and raises HTTP 403 on mismatch; admin is always added. | It is a factory: calling it with roles returns the checker dependency. It checks roles, not course or department scope. |

### Configuration and errors

| File and lines | Code | What it does | Why it is written this way |
|---|---|---|---|
| `core/config.py` 14–46 | `class Settings(BaseSettings):`<br>`PROJECT_NAME`, `API_V1_STR`, `DATABASE_URL`, ...<br>`model_config = SettingsConfigDict(env_file=".env", extra="ignore")` | Declares application settings and configures `.env` loading where `pydantic-settings` is installed. The field defaults also read environment variables with `os.getenv`. | Settings live in one object imported throughout the backend. Do not copy or publish secret values. |
| `core/config.py` 48–65 | `@model_validator(mode="after")`<br>`if self.ENVIRONMENT.lower() == "production": ...` | Rejects a short or known-placeholder signing key when environment is production. | Fails at startup instead of quietly running production with an insecure key. |
| `core/errors.py` 9–20 | `class AppException(HTTPException): ...` | Extends FastAPI's HTTP exception with a stable code, message and details list. | Domain errors can carry both an HTTP status and application-facing error information. |
| `core/errors.py` 88–115 | `register_error_handlers(app)`<br>`@app.exception_handler(AppException)`<br>`content={"error": {...}}` | Registers handlers that wrap custom and ordinary HTTP exceptions in a consistent JSON envelope. | The frontend can look for `error.code`, `error.message` and `error.details`. |
| `core/errors.py` 117–142 | `validation_exception_handler(...)` | Converts Pydantic validation errors into status 422 with field, issue and type entries. | Avoids returning FastAPI's default validation body, giving the app one error shape. |
| `core/errors.py` 144–168 | `IntegrityError` → 409; generic exception → 500 | Maps database constraint failures to conflict and catches otherwise unhandled exceptions. | The generic handler currently places `str(exc)` in `details`; this may expose internal error text and should be reviewed before production. |

## F. Design decisions

- **Small route modules:** `APIRouter` lets endpoint groups be registered by feature while `main.py` remains the composition point.
- **Explicit schemas:** separate create, update and output classes let input rules differ from database models and response fields.
- **Reusable dependencies:** the same user and DB providers can be declared at any endpoint without repeating setup and cleanup.
- **One error envelope:** application, HTTP and validation errors use a JSON object with `code`, `message` and `details`.
- **Settings object:** configuration is centralized and production checks run when settings are constructed. The implementation uses both `os.getenv` field defaults and Pydantic settings; it is not a pure settings-only source.

## G. Bugs and lessons from this project

1. **A Boolean permission result must be enforced.** `list_courses()` calls `can_access(user=..., action="list", resource="courses")` at `courses.py:34` and continues regardless of its return value. The helper in `core/deps.py:18–27` returns a Boolean, and `authorization.py:192+` calculates it. In contrast, `get_needs_attention()` calls `verify_access(...)` at `courses.py:107`, which is designed to raise on denial. This is an implementation gap to discuss and fix in a dedicated code-change task; this learning session does not modify application code.
2. **The generic error handler includes exception text.** At `errors.py:157–168`, a generic `Exception` becomes a 500 response whose `details` contains `str(exc)`. This can reveal implementation details to callers. A safer production policy is to log internal detail server-side and return a generic client message.
3. **Documented error contract versus implementation:** the PRD requires an `error` envelope with `code`, `message` and `details`; the custom handler does implement that shape for these cases. However, `RequestValidationError` is handled in a custom shape with field paths and differs from FastAPI's default. Always inspect the actual exception class and handler when describing an error.
4. **CORS configuration comment versus settings:** `main.py:27–33` allows every origin and its inline comment mentions restricting origins through `ALLOWED_ORIGINS`. That setting is not declared in the inspected `core/config.py`; whether an external deployment layer changes CORS behavior is NOT VERIFIED. The application code shown here does not read that variable.

## H. Check yourself

1. What three prefixes combine to form the course-list URL?
2. What does `Depends(get_db)` ask FastAPI to do?
3. Why does `CourseUpdate` make fields optional while `CourseCreate` inherits required fields?
4. What is the difference between `can_access()` and `verify_access()` in the example shown?
5. What status and JSON error code does a request validation error produce?

### ANSWERS

1. The app prefix `/api/v1`, router prefix `/courses`, and empty route suffix.
2. Resolve `get_db`, pass its yielded SQLAlchemy session to the handler, then execute cleanup that closes it.
3. Creation needs enough fields to define a course; an update can change only the fields supplied.
4. `can_access()` returns a Boolean that callers must inspect; `verify_access()` raises an HTTP exception when access is denied.
5. HTTP 422 and `VALIDATION_ERROR`.

## I. Practice

Do these on a scratch branch. Do not make or run these changes during the lesson.

1. Add a required field with a `Field` constraint to a scratch request schema. Expected result: missing or out-of-range input is rejected before the route body runs.
2. Add an optional query filter to a scratch list endpoint. Expected result: no filter preserves existing results; a supplied value adds a query condition.
3. Add a typed application exception in a scratch endpoint and map it through `AppException`. Expected result: the client receives the chosen HTTP status and the standard `error` JSON envelope.

## J. Viva Q&A

1. **What is FastAPI doing for an endpoint?** It matches the method and path, resolves declared dependencies, validates inputs, calls the handler and serializes the response.
2. **What is the job of `APIRouter`?** It groups routes so feature modules can be mounted under prefixes by the parent router.
3. **How does `/api/v1/courses` get assembled?** `main.py` adds `/api/v1`, `router.py` adds `/courses`, and the route uses an empty suffix.
4. **How is a query parameter validated?** The handler declares a typed parameter and constraints such as `Query(1, ge=1)`, so FastAPI rejects invalid values before the handler body.
5. **Why not use the SQLAlchemy model as the request schema?** Pydantic schemas control validated input and output shape; the ORM model represents persisted rows. Their concerns differ.
6. **Explain dependency injection with `get_db`.** FastAPI calls the provider, gives the yielded session to the endpoint, then runs the provider's `finally` cleanup to close it.
7. **Does `get_db` commit the request automatically?** No. The shown provider closes the session but does not call `commit()`.
8. **How are validation errors represented?** `RequestValidationError` becomes status 422 and an `error` object containing code, message and field-level details.
9. **What configuration check runs for production?** `Settings.validate_production_security()` rejects a missing, short or listed placeholder signing key when `ENVIRONMENT` is production.
10. **What limitation did you find in the course-list permission call?** It ignores the Boolean returned by `can_access()`, so that call alone does not stop a denied request. I would verify and fix enforcement, then add a regression test before claiming it is protected.
