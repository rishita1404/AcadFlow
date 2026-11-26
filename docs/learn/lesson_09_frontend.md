# Lesson 9 — Frontend: React, routing and interaction

## A. Goal

- Explain how the browser app starts, how a URL selects a page, and how the active role controls the visible route and menu.
- Trace a page's API request through the shared Axios client and React Query cache, then explain when mutations refresh cached data.
- Describe the calendar, timetable editor, sign-in scene, and accessibility choices using the code that is actually present.

## B. Theory

The frontend is the part of AcadFlow that runs in the browser. React components are like small reusable views: each one describes the screen for the current data and state. A router is the receptionist that maps a URL to a component. Context is a shared noticeboard for state such as the signed-in user and active role. A query cache is a short-lived notebook of server responses so that navigating back to a screen need not immediately repeat every request.

AcadFlow uses React 18, Vite, React Router 6, Axios, and TanStack React Query 5. It is a JavaScript application with JSX, which lets components describe HTML-like output. Vite serves the app during development and bundles it for production. In development, Vite proxies `/api` requests to the backend on `127.0.0.1:8000`; the shared API client uses `/api/v1` unless `VITE_API_URL` overrides it.

The browser's role guard improves navigation and user experience. It is not the security boundary: a user can alter browser state, so the backend must independently authenticate and authorize API requests.

## C. Where it lives

| Area | Main files | Responsibility |
|---|---|---|
| Startup and app-wide providers | `frontend/src/main.jsx`, `frontend/src/app/providers.jsx` | Mount React, router, auth, query cache and shared UI hosts. |
| Routes and identity | `frontend/src/app/router.jsx`, `frontend/src/app/AuthContext.jsx` | URL-to-page map, login state, role state and guards. |
| Navigation shell | `frontend/src/layouts/AppShell.jsx` | Role-specific sidebar, role switcher, notification count and nested page outlet. |
| Network layer | `frontend/src/api/client.js`, `frontend/src/api/endpoints.js` | Shared Axios configuration/interceptors and named endpoint helpers. |
| Data fetching | `frontend/src/pages/**` | Page-level React Query keys, loading states, mutations and invalidation. |
| Calendar and schedule editor | `frontend/src/pages/student/StudentCalendar.jsx`, `frontend/src/pages/coordinator/CoordinatorTimetableEditor.jsx` | Calendar/plan UI and timetable draft editing. |
| Sign-in scene and styles | `frontend/src/pages/LoginPage.jsx`, `frontend/src/features/auth/`, `frontend/src/styles/` | Login composition, decorative CSS 3D scene, theme tokens and focus styling. |

## D. How it works

```mermaid
flowchart TD
  B[Browser loads index.html] --> M[main.jsx mounts React StrictMode]
  M --> P[AppProviders]
  P --> Q[QueryClientProvider]
  P --> A[AuthProvider]
  M --> R[AppRouter]
  R --> U{URL and auth state}
  U -->|/login| L[LoginPage]
  U -->|private URL, no token| L
  U -->|private URL, signed in| G{RoleGuard}
  G -->|role allowed| S[AppShell and page]
  G -->|role not allowed| F[ForbiddenPage]
  S --> H[Page calls endpoint helper]
  H --> X[Shared Axios client]
  X --> API[Backend /api/v1]
  API --> X
  X --> C[React Query cache]
  C --> S
  S -->|successful mutation| I[Invalidate related query keys]
  I --> C
```

1. `frontend/index.html` provides the root element and loads `src/main.jsx` as an ES module.
2. `main.jsx` mounts React in `StrictMode`, wraps the router in `AppProviders`, and imports global CSS. In development, StrictMode can intentionally invoke render/effect paths more than once to help expose unsafe behavior; do not interpret that as a second production user action.
3. The provider tree creates a shared QueryClient and AuthContext. Query defaults include a three-minute stale time, ten-minute garbage-collection time, one retry, and refetch on window focus.
4. `AppRouter` matches the current URL. `PrivateRoute` sends unauthenticated users to login with a `next` query parameter. `RoleGuard` checks the current active role before rendering protected route content.
5. `AppShell` reads identity/permissions from context and chooses a sidebar configuration. A page calls an endpoint helper; the helper calls the common Axios instance, which attaches the stored bearer token.
6. React Query stores the returned data under a query key. After a successful edit, a mutation can invalidate relevant keys; active pages then refetch to show server state.
7. On login, `AuthContext` stores the access token and user information and loads permissions. It also prefetches selected destination dashboards. The login page chooses a permitted `next` target or falls back to a role home page.

## E. Line-by-line walkthrough

These compact code excerpts point to the key lines to read closely. The line ranges are from the current checked-in files and can move as code changes.

| Lines | Code | What it does | Why it is written this way |
|---|---|---|---|
| `frontend/src/main.jsx:7-13` | `<StrictMode><AppProviders><AppRouter /></AppProviders></StrictMode>` | Mounts the app and supplies its shared providers. | One root keeps router, auth and cache available throughout the component tree. |
| `frontend/src/app/providers.jsx:6-18,22-31` | `staleTime: 3 * 60 * 1000`; `<QueryClientProvider>` | Defines query defaults and wraps the app with query/auth providers plus toast and confirmation hosts. | Central defaults make data reuse and cross-page UI behavior consistent. A three-minute stale time is a policy choice, not a guarantee that data is current. |
| `frontend/src/app/router.jsx:67-84` | `if (!isLoggedIn) return <Navigate ... />`; `allowedRoles.includes(activeRole)` | Redirects unauthenticated visits and blocks pages for roles absent from the route's allowed list. | Central route rules avoid duplicating the same check in every page. These checks run in the browser; backend endpoints still need their own checks. |
| `frontend/src/app/router.jsx:86-94,393-399` | `activeRole === 'coordinator'`; `/dean/trends` guarded by `['coordinator', 'admin']` | Chooses a home destination by role and protects the dean-trends URL with coordinator/admin roles. | This is the implemented mapping. The URL label alone does not imply a separate dean role exists in this route configuration. |
| `frontend/src/layouts/AppShell.jsx:60-73,84-98` | `getNavItems(activeRole, duties)`; `useQuery({ queryKey: ['unread-count'], ... })` | Selects navigation and loads the notification badge count. | Menu visibility follows active role/duty; a stable query key lets the shell reuse and refresh unread count data. |
| `frontend/src/app/AuthContext.jsx:36-68,90-106` | `Promise.all([authApi.me(), ...])`; `localStorage.setItem('acadflow_active_role', defaultRole)` | Logs in, fetches profile and permissions, chooses the initial role, switches roles, and clears auth fields on logout. | Identity state is shared so the route guard and sidebar use one active role. Browser storage allows session restoration across reloads but must be treated as client-controlled. |
| `frontend/src/api/client.js:3-17,20-38` | `baseURL: import.meta.env.VITE_API_URL || '/api/v1'`; `Authorization = \`Bearer ${token}\`` | Creates the common HTTP client, adds bearer credentials and redirects after a 401 response. | A single client centralizes API base URL and auth/error behavior. The server remains responsible for validating credentials and access. |
| `frontend/src/api/endpoints.js:4-14,152-170` | `authApi.login(...)`; `timetableApi.saveDraft(...)` | Groups raw HTTP calls under domain-named helpers. | Components can ask for an operation by name rather than repeating URL and HTTP details. Response data still needs correct query keys and invalidation at the caller. |
| `frontend/src/pages/student/StudentCalendar.jsx:62-107,131-152` | `queryKey: ['calendar-view', year, month, courseFilter]`; `qc.invalidateQueries(...)` | Fetches calendar data for the selected month/filter and refreshes dependent views after a plan mutation. | Including every query-changing input in the key keeps different months and filters distinct. Invalidation reconciles the UI with server-calculated results. |
| `frontend/src/pages/coordinator/CoordinatorTimetableEditor.jsx:64-113,115-178` | `queryKey: ['timetable-version-or-draft', ...]`; `useMemo(() => ...)` | Loads draft/version data and derives local teacher, room and section clash markers. | Derived conflicts can update immediately while editing. The server's validation/publish endpoints remain authoritative; client calculations are feedback, not a replacement for validation. |
| `frontend/src/pages/LoginPage.jsx:16-18,39-67` | `getPermissibleTarget(role, targetPath)` | Reads a requested return URL, limits it by role, and navigates after login. | Returning users to the page they requested is convenient, while role filtering avoids sending them to a route that the client considers outside their role. |
| `frontend/src/features/auth/ProductScene.jsx:157-192,207-214` | `matchMedia('(prefers-reduced-motion: reduce)')`; `aria-hidden="true"` | Tracks the OS reduced-motion preference, removes mouse-driven tilt when enabled, and marks the decorative scene as hidden from assistive technology. | Decorative motion should respect user preferences; content that adds no information should not clutter the accessibility tree. |

### Function-level map for the rest of the frontend

These are concise summaries for additional files rather than full line-by-line treatment.

| File or group | Function-level summary |
|---|---|
| `frontend/src/hooks/usePermissions.js` | `usePermissions()` reads a legacy `role` storage key and returns `hasRole(role)`; repo search finds no current caller. |
| `frontend/src/hooks/useDashboard.js` | `useDashboard()` queries `/health/` under `dashboard-summary`; the name may suggest dashboard data, but the current function returns health data. |
| `frontend/src/layouts/RoleShell.jsx` | `RoleShell()` renders a legacy header and `<Outlet>`; route search shows `AppShell` is the shell used by the current private route tree. |
| `frontend/src/pages/student/StudentCalendar.jsx` | Calendar also reads holidays/deadlines/pressure, projects planned absences, syncs mode/filter state with URL params, and uses mutations to save or clear planned dates. |
| `frontend/src/pages/coordinator/CoordinatorTimetableEditor.jsx` | Editor keeps draft slots in local component state, derives clashes, calls timetable APIs for draft save/validation/publish, and invalidates version/draft queries after updates. |
| `frontend/src/features/auth/SignInCard.jsx` | `SignInCard` collects credentials, reports field/server errors accessibly, exposes password visibility, and invokes the login callback. |
| `frontend/src/features/auth/WelcomePanel.jsx` and `ProductScene.jsx` | Welcome panel combines sign-in context with a lazy decorative scene made from CSS-styled panels. |
| `frontend/src/features/auth/ProductScene.css` | Defines perspective, layered transforms, panel appearance, hover transitions, and a no-animation class for reduced motion. |
| `frontend/src/styles/global.css`, `tokens.css` | Global reset, typography and `:focus-visible` ring; CSS custom properties centralize colors, spacing, radii, type and shell sizes. |
| `frontend/vite.config.js` | Configures React plugin, dev server port/host, `/api` proxy, and Vitest's jsdom setup and demo-mode env. |
| `frontend/package.json` | Declares React/router/Axios/React Query dependencies and `dev`, `build`, `lint`, and `test` scripts. |
| `frontend/src/pages/**` | Role-specific screen components implement page queries/forms and local display state. Read a page together with its endpoint helper and backend route to trace a full feature. |

## F. Design decisions

- **One route tree and nested shell.** React Router lets private pages share a layout while the `<Outlet>` changes. A separate frontend app per role would duplicate navigation and shared interactions.
- **Role arrays and duties.** The auth payload can represent multiple allowed roles or duties; `AppShell` can switch active role and filter some faculty links. A single fixed role would be simpler but would not model users with several responsibilities.
- **A shared API client plus endpoint modules.** The client owns the base URL and interceptors; endpoint helpers group URLs by domain. This reduces duplicated URL construction, though page-level query keys and error handling still require care.
- **React Query plus local form state.** Server data is cached by keys, while in-progress edits can remain local until saved. This suits interactive calendars and timetable drafts, but requires explicit invalidation after writes.
- **CSS tokens and a decorative login scene.** Central tokens keep the palette and focus style coherent. The 3D scene is built from HTML/CSS rather than a canvas and is decorative, so it can be hidden from assistive technology and simplified for reduced motion.

## G. Bugs and lessons from the current code

These are implementation mismatches visible in source, not claims that a production incident occurred:

1. **Two role stores have different names.** The live auth context reads/writes `acadflow_active_role`; the standalone `usePermissions` helper reads `role`. The helper currently has no callers, but using it would likely produce a default student role instead of the live selection. Keep one source of role truth or migrate the helper before reuse.
2. **Some route names do not match their role gate.** `/dean/trends` is currently allowed to coordinator/admin, and the route redirect table has no dean case. Follow the actual guards when explaining authorization; do not infer the policy from the URL or sidebar wording.
3. **A role guard is not backend authorization.** Client code controls whether a route renders, but users can call APIs without using the page. Each backend handler must enforce identity, role and resource scope.
4. **Query keys are data boundaries.** Every value that changes a response (such as year, month or course filter) belongs in that query's key. Mutations must invalidate all dependent keys or the screen may keep showing stale server data.
5. **The hook called `useDashboard` reads `/health/`.** Its name and returned resource differ, so a caller could assume it provides dashboard metrics when it currently exposes health-check data. Prefer names that describe the response or point the hook at the intended endpoint.

## H. Check yourself

1. Which components run before a protected page appears, and what does each check?
2. Why does the shared Axios client add a bearer token, and why is that not enough to secure data?
3. What is a query key, and why does the calendar include year, month and course filter in it?
4. What should a successful timetable mutation do to related queries?
5. How does the login illustration respond to `prefers-reduced-motion`, and why is it `aria-hidden`?

## I. Practice (describe only; do these on a scratch branch)

1. Add an optional coordinator-only page with a route, menu item and `RoleGuard`. Expected result: direct URL navigation as a student redirects to `/403`, while a coordinator sees the page and menu link.
2. Add a calendar filter value to the calendar query key and demonstrate that switching between two filter values keeps their responses separate. Expected result: returning to a previously loaded filter can reuse its cached result, then refresh it when stale.
3. Add a reduced-motion toggle to the decorative scene's preview story or test harness. Expected result: when reduce motion is enabled, mouse tilt and idle float are absent while the page's meaningful text and controls remain available.

## J. Viva Q&A

1. **What is React doing in this application?** React builds the browser UI from components and re-renders when state or query data changes.
2. **What is the difference between a route and a page component?** A route maps a URL and conditions to an element; the page component renders the feature UI after that route matches.
3. **Why is `AppShell` nested under a private route?** It contains navigation and an outlet for signed-in pages, so unauthenticated requests should be redirected before that shell is rendered.
4. **What is the purpose of `AuthContext`?** It makes user, token, permissions, active role, login, role switch and logout state available to components without passing props through every layer.
5. **What does an Axios interceptor do here?** The request interceptor attaches the bearer token; the response interceptor handles 401 by clearing stored auth and redirecting to login.
6. **How does React Query avoid repeated work?** It associates responses with query keys, caches them, and reuses fresh entries according to the configured stale and cache times.
7. **How do you refresh a screen after a save?** Invalidate the query keys whose server data changed; active queries can then refetch and update the UI.
8. **Why are calendar inputs part of the query key?** Different months or filters request different data, so those inputs must identify distinct cache entries.
9. **Why isn't `RoleGuard` a complete security system?** It is browser code and can be bypassed; backend routes must independently verify the token, role and requested resource.
10. **How does the product scene account for accessibility?** It observes the OS reduced-motion setting, disables interactive motion when requested, and hides purely decorative scene content from screen readers.

## ANSWERS

1. `PrivateRoute` checks that a token-backed session exists. `RoleGuard` checks that the active role is in the route's allowed-role list. The backend must still enforce API permissions.
2. The token lets the backend identify/authenticate the request. Browser code and storage are user-controlled, so the backend has to validate the token and authorize every protected operation.
3. A query key names one cached server result. Including year, month and course filter prevents data for distinct calendar selections from colliding in the cache.
4. Invalidate the keys for the draft/version and other affected views so the app can fetch the saved server state again.
5. The component watches the media query, suppresses mouse tilt and CSS disables idle float; `aria-hidden` keeps decorative panels out of the accessibility tree.
