# Lesson 3 — Authentication and security

## A. Goal

After this lesson, you should be able to:

- Trace login, access-token use, refresh and logout through the code.
- Explain password hashing, lockout, cookie flags, CSRF, XSS and authorization in plain language.
- Point out where security helpers are present but not connected to live routes, and distinguish that from a working control.

## B. Theory

**Authentication** answers “who are you?” **Authorization** answers “may you do this to this record?” A login card at a venue checks identity; the ticket section and seat determine what you can enter. AcadFlow uses a password to authenticate and then a signed token as a short-lived proof presented on later requests.

A **hash** is a one-way fingerprint. Passwords should be stored as slow, salted password hashes (such as Argon2), never as readable text. A **JWT (JSON Web Token)** is a signed set of claims: the server can detect edits, but a signed token is not encrypted, so its contents should not be treated as secret. A **bearer token** grants access to whoever possesses it.

A browser **cookie** is a value the browser sends automatically to matching requests. `HttpOnly` prevents JavaScript from reading a cookie; `Secure` limits it to HTTPS; `SameSite` controls some cross-site sending. **CSRF (Cross-Site Request Forgery)** tricks a browser into sending an unwanted authenticated request. **XSS (Cross-Site Scripting)** injects executable script into a page, often to act as the user or steal data. Output escaping, safe rendering, Content Security Policy and cookie choices reduce risk in different ways; none replaces the others.

**Rate limiting** caps requests over time. **Lockout** temporarily blocks an identity after repeated failures. **Authorization scope** limits an otherwise permitted role to particular records, such as its assigned courses or mentees. **Audit logging** records who did what and when for later review.

## C. Where it lives

- Login and refresh HTTP routes: `backend/app/api/v1/endpoints/auth.py`
- Password hashing and compatibility fallback: `backend/app/core/security.py`
- JWT creation, verification and revocation: `backend/app/core/tokens.py`; request dependency: `backend/app/api/deps.py`
- Role/action rules and record scopes: `backend/app/core/authorization.py`; role enum: `backend/app/core/permissions.py`
- Lockout, rate-limit, CSRF, session and sanitization utilities: `backend/app/core/lockout.py`, `rate_limit.py`, `csrf.py`, `session.py`, `sanitization.py`
- Response headers and audit records: `backend/app/core/middleware.py`, `audit.py`; middleware registration: `backend/app/main.py`
- User role constraint: `backend/app/models/user.py`

## D. How it works

```mermaid
sequenceDiagram
    actor Browser
    participant Auth as auth.py
    participant Lockout as lockout.py
    participant DB as SQL database
    participant Tokens as tokens.py
    participant Route as protected route
    Browser->>Auth: POST /login (identifier, password)
    Auth->>DB: Find user
    Auth->>Lockout: Check failure counter
    Auth->>Auth: Verify password hash
    Auth->>Tokens: Create access and refresh JWTs
    Auth-->>Browser: Access token JSON + refresh cookie and JSON
    Browser->>Route: Authorization: Bearer access token
    Route->>Tokens: Verify signature, claims, expiry, revocation
    Tokens-->>Route: Valid claims / reject request
    Browser->>Auth: POST /refresh (refresh token body or cookie)
    Auth->>Tokens: Revoke old token, create new pair
    Auth-->>Browser: New access and refresh token JSON + cookie
```

1. `/login` accepts JSON or form fields, finds a user, checks lockout and verifies the stored password hash. On success it clears the counter and creates token claims (`auth.py:159–249`).
2. The browser receives an access JWT in JSON. It also receives a refresh cookie marked HttpOnly and SameSite Lax, but the refresh JWT is returned in the JSON body too (`auth.py:75–92, 242–249`).
3. A protected route uses `get_current_user`; the dependency verifies the access token and returns claims (`api/deps.py:15–34`). Token verification checks signature, expiry, issuer, audience, type and revocation (`tokens.py:119–143`).
4. `/refresh` accepts a refresh token from the request body or cookie, revokes it, creates a replacement pair, and returns both tokens (`auth.py:252–294`). There is also a `TokenService.rotate_refresh_token` method (`tokens.py:145–183`), but the route does not call it.
5. `/logout` revokes the refresh token if it is in the cookie and clears that cookie (`auth.py:297–306`). It does not revoke a separately held access token, so that token remains usable until its expiry unless another mechanism rejects it.

## E. Line-by-line walkthrough

| Lines | Code | What it does | Why it is written this way |
|---|---|---|---|
| `auth.py:75–92` | `COOKIE_SECURE = False` … `httponly=COOKIE_HTTPONLY` | Defines refresh-cookie settings and writes the cookie at `/api/v1/auth`. | HttpOnly blocks JavaScript reads, and SameSite Lax reduces some cross-site sends. **Secure is false**, so HTTPS-only delivery is not enabled by this setting. |
| `auth.py:99–105` | `{"sub": str(user.id), "email": ..., "role": ..., "department_id": ...}` | Builds the user claims used in tokens. | A small claim set avoids copying a full database record into every token. It does not include assigned course IDs or mentee IDs. |
| `auth.py:118–156` | `@router.post("/register")` … `role=payload.role` | Allows unauthenticated self-registration and accepts any role in `VALID_ROLES`. | The handler is documented as open signup, but the accepted set includes `admin`, `coordinator` and `faculty`. This creates privileged accounts without an approval step in this route. The DB role constraint also allows these four values (`models/user.py:41–46`). |
| `auth.py:190–226` | Search by email/roll number/name; then `if not user or not verify_password(...)` | Tries several identity forms, checks lockout, and records failed passwords for a found user. | Flexible lookup may help users sign in, but makes the identity search broader. The comment claiming constant-time behavior for a missing user is not true here: `or` short-circuits, so `verify_password` is skipped when no user was found. Unknown identities do not call `record_failure`. |
| `lockout.py:19–34, 41–71, 73–102` | `max_attempts=5`; Redis counter with memory fallback | Tracks failures under normalized `fail:<identifier>` keys and locks after five attempts for 900 seconds by default. | Redis can share counters between server processes; the fallback is only local to one process. The login route calls this policy, but only for identifiers that resolve to an account. |
| `auth.py:235–249` | `create_access_token(...)`; `_set_refresh_cookie(...)`; response model | Issues tokens, sets the refresh cookie and serializes the response. | The refresh cookie's HttpOnly flag is weakened as a protection if the same token is also exposed in JSON to browser JavaScript. |
| `tokens.py:119–143` | `jwt.decode(... issuer=..., audience=...)` | Validates JWT claims, checks token type and consults revocation state. | A valid signature alone is insufficient: issuer/audience/type checks constrain where and how a token is accepted. |
| `auth.py:252–306` | `/refresh`; `/logout` | Rotates by revoking the presented refresh token and issuing a new pair; logout revokes refresh token and clears cookie. | Revocation makes a refresh token unusable after use/logout. The endpoint duplicates the rotation steps instead of using `rotate_refresh_token`, and logout does not revoke access tokens. |
| `deps.py:15–34` | `OAuth2PasswordBearer`; `get_current_user` | Reads a Bearer token and verifies it before handing claims to a route. | Dependency injection centralizes authentication for routes that request this dependency. It does not automatically protect routes that omit it. |
| `authorization.py:192–240, 505–516` | `can_access(...)`; `verify_access(...)` | Computes a Boolean permission and provides a wrapper that raises 403 when denied. | A caller must check the Boolean or use `verify_access`. A plain `can_access(...)` call whose result is ignored enforces nothing. Unknown action handling at lines 228–231 returns True, and the final fallback at line 366 also returns True: these are fail-open cases. |
| `authorization.py:332–364` | `assigned_course_ids`, `mentee_ids`, department comparison | Applies faculty/trainer course, mentor mentee and coordinator department scopes when scope data is present. | Scope rules limit which records a role can reach. Missing or empty assignment claims do not trigger a denial in these branches. The login token builder does not supply those assignment claims. |
| `rate_limit.py:65–151, 153–158` | `class RateLimiter`; `login_rate_limiter = ...`; `upload_rate_limiter = ...` | Defines Redis sliding-window limiters and creates login/upload instances. | The helpers are scaffolding until routes call them. Repository search found no endpoint callsites for these instances; `/login` uses account lockout, not the defined request-rate limiter. Config values in `config.py:34–43` are also not passed into these constructors. |
| `csrf.py:87–126`; `session.py:121` | `check_csrf`; `session_store` | Provides CSRF checking and an in-process session store. | Repository search found no calls to `check_csrf` or `session_store`. CSRF checking looks for `acadflow_session`, while auth sets `acadflow_refresh`; the helper therefore is not protecting this refresh-cookie flow. |
| `sanitization.py:12–31` | `escape_html`; `sanitize_payload` | Escapes HTML characters recursively in strings, lists and dictionaries. | Repository search found only these definitions, no callsites. Frontend/backend scan found no `innerHTML` or `dangerouslySetInnerHTML` sink; React's normal text rendering escapes text, but this does not establish safety for every output context. |
| `middleware.py:18–71`; `main.py:25` | `SecurityHeadersMiddleware`; `add_middleware(SecurityHeadersMiddleware)` | Adds CSP, frame, MIME, referrer and permissions headers; adds HSTS only when `is_production` is true. | The app registers the middleware without the flag, whose default is false. Therefore this registration does not enable HSTS, even in a production environment. |
| `audit.py:66–126` | `redact_sensitive_data`; `log_event`; `_memory_sink` | Redacts selected metadata keys, attempts a Mongo insert and always appends to process memory. | Redaction reduces accidental exposure in logged metadata. If Mongo fails, memory is not durable; `get_recent_events` reads only the in-memory list. This logger is called by selected routes, not enforced centrally for every sensitive action. |

Other helpers: `permissions.Role` (`permissions.py:4–10`) names student, faculty, trainer, mentor, coordinator and admin. `UserModel`'s database constraint allows only student, faculty, coordinator and admin (`models/user.py:41–46`). The PRD treats trainer/mentor as faculty duties; code contains them as role labels too, so the role models are not aligned. `check_is_mentor`, `check_is_dean` and `check_is_course_instructor` in `authorization.py:369–424` query assignment tables for database-backed scopes. `require_roles` in `api/deps.py:46–58` and `require_access` in `authorization.py:529–550` are factories; repository search found no route use of either factory. Some routes use `verify_access`; some call `can_access` directly, and there are callsites where its Boolean is ignored.

## F. Design decisions

- Slow password hashes make large-scale guessing against a leaked password table more expensive than plain SHA-256. `security.py:91–103` uses Passlib Argon2 and supports bcrypt verification. However, if both libraries are unavailable, `security.py:123–138` falls back to salted SHA-256, which is not a password-specific slow hash. `needs_rehash` exists but login does not call it, so transparent bcrypt upgrades are **NOT VERIFIED** in the active flow.
- Access tokens suit stateless API requests, while revocation state allows explicit invalidation. A server-side session or opaque random token is an alternative with different storage and scaling tradeoffs.
- Roles describe broad capabilities; scopes describe which records they apply to. A central policy function can make this easier to review, but the code must ensure every route actually invokes and checks it.
- CSRF tokens are most relevant when browsers attach credentials automatically, such as cookies. This app's active access token is passed as a Bearer header, but its refresh token is cookie-based. Since the CSRF helper is uncalled and uses a different session cookie name, its presence alone provides no route protection.

## G. Bugs, gaps and PRD differences

- **Privilege escalation through signup:** the unauthenticated register route accepts privileged roles. This is a code finding, not a claim that the PRD authorizes public admin creation.
- **Rate limiting is not wired:** rate limiter instances exist, but no endpoint uses them. Account lockout is not a substitute for a per-IP or per-request limit, and the current lockout skips unknown identifiers.
- **Token exposure:** refresh token is both HttpOnly cookie and JSON response field. A caller that stores the body token in JavaScript can expose it to an XSS flaw.
- **CSRF/session/sanitization helpers are uncalled:** the auth route does not use `SessionStore` or `check_csrf`; the helper checks another cookie name. Sanitization utilities have no callsites found.
- **Authorization inconsistencies:** the database accepts four roles while the permission enum has six; unknown actions and a final fallback can allow access; missing scopes do not reliably deny; and a Boolean permission call has no effect if ignored. Individual routes need inspection before claiming they are protected.
- **Production cookie/header configuration:** refresh cookies are configured `Secure=False`; app middleware leaves its production flag at the default false, so HSTS is absent through this registration.
- **Audit durability and coverage:** Mongo insertion is best-effort and memory fallback disappears with the process. Some actions also write SQL audit rows, but a single complete audit trail is **NOT VERIFIED**.
- **Password compatibility:** the docstring says Argon2 primary and bcrypt deprecated; the implementation has extra fallbacks. Automatic rehash after successful login is **NOT VERIFIED**.

## H. Check yourself

1. What is the difference between authentication and authorization?
2. Why is a JWT signature not the same as encryption?
3. What happens to unknown usernames during failed login attempts?
4. Why does defining a rate limiter not prove that login is rate-limited?
5. What two mismatches make the CSRF helper ineffective for the shown auth flow?

## I. Practice

On a scratch branch only, describe (do not implement or run) these changes and their expected result:

1. Restrict public registration to student accounts and move privileged account creation behind an authenticated admin workflow. Expected result: public signup cannot grant elevated roles.
2. Wire request rate limits from settings into login and upload routes. Expected result: repeated requests are bounded independently from per-account lockout.
3. Use one refresh-token rotation path and return the refresh token only through the chosen protected transport. Expected result: rotation rules are centralized and the JSON body no longer duplicates a cookie credential.

## J. Viva Q&A

1. **How does AcadFlow authenticate a request?** Login verifies a password hash and returns a signed access token. `get_current_user` validates the Bearer token on protected routes.
2. **Where is the password stored?** The user row stores `password_hash`, created by `get_password_hash`; it does not store the submitted password (`security.py:91–103`, `models/user.py:48–52`).
3. **Why use Argon2?** It is a password hashing algorithm designed to make guessing costly; the fallback behavior must still be reviewed because SHA-256 is faster.
4. **What is a refresh token for?** It can obtain a new access token after the shorter-lived access token expires. Here the route also rotates/revokes refresh credentials.
5. **Does logout invalidate all tokens?** It revokes the refresh token found in the cookie and clears it; it does not revoke an access token already held by the client.
6. **What does HttpOnly do?** It prevents browser JavaScript from reading the cookie. It does not stop the browser from sending it, and the response also exposes the refresh token in JSON.
7. **What is the difference between lockout and rate limiting?** Lockout counts failures for an identifier; rate limiting caps request volume over time. The route uses the former, not the provided limiter instance.
8. **How is a 403 produced by the permission layer?** `verify_access` raises HTTP 403 when `can_access` returns false. Callers that only call `can_access` must check its result themselves.
9. **How are mentor and instructor scopes represented?** The authorization module has database helpers using assignment tables, while token claims contain only role and department. Route-specific enforcement varies.
10. **What is the main security lesson from this code?** A security helper or comment does not demonstrate protection; follow the active route and verify that each check is called, configured and enforced.

### ANSWERS

1. Authentication proves identity; authorization decides which action and records are permitted.
2. A signature detects tampering but the claims can still be read by anyone holding the token.
3. The code short-circuits before password verification and records no failure for an unknown user, so unknown identifiers avoid the account lockout counter.
4. The route must call the limiter and enforce its result. The instances are only defined in this repository.
5. `check_csrf` looks for `acadflow_session`, while auth sets `acadflow_refresh`; and repository search found no call to `check_csrf` from a route.

*Source line references describe the local code read for this lesson. Security posture can change with deployment configuration; production behavior outside the shown app wiring is NOT VERIFIED.*
