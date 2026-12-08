# Frozen Login Surface (`docs/FROZEN.md`)

> **Rule:** The login page is approved and frozen. Do **not** edit any file listed below.
> If a shared component or style token used by the login page must change for other pages, create a new variant or scope the change so the login page renders pixel-identically to the baseline screenshot.

Baseline screenshot: `docs/evidence/frozen/login-baseline.png`

---

## 1. Login Page Entry & Feature Components

- `frontend/src/pages/LoginPage.jsx`
- `frontend/src/features/auth/AuthHeader.jsx`
- `frontend/src/features/auth/WelcomePanel.jsx`
- `frontend/src/features/auth/SignInCard.jsx`
- `frontend/src/features/auth/AuthDivider.jsx`
- `frontend/src/features/auth/AuthFooter.jsx`
- `frontend/src/features/auth/AuthDialogs.jsx`
- `frontend/src/features/auth/ProductScene.jsx`
- `frontend/src/features/auth/DeskIllustration.jsx`

## 2. Login Styles

- `frontend/src/features/auth/auth.css`
- `frontend/src/features/auth/ProductScene.css`

## 3. Login Tests

- `frontend/src/pages/__tests__/LoginPage.test.jsx`
- `frontend/src/features/auth/__tests__/ProductScene.test.jsx`

## 4. Assets & Fonts Used by Login

- `frontend/public/` (only `.gitkeep`; no image assets imported by login)
- `@fontsource-variable/fraunces/index.css` (imported via `frontend/src/styles/global.css`)
- `@fontsource-variable/inter/index.css` (imported via `frontend/src/styles/global.css`)
- `lucide-react` icons used on login: `BookOpen`, `Mail`, `Lock`, `Eye`, `EyeOff`, `ArrowRight`, `AlertCircle`, `Info`, `Loader2`, `X` (via `Dialog.jsx`), and icons in `ProductScene.jsx`

## 5. Shared Components, Contexts & Base Files Imported by Login

If any of these must change for other pages, add a new variant or scope changes so login is untouched:

- `frontend/src/app/AuthContext.jsx` (imported by `LoginPage.jsx` via `useAuth`)
- `frontend/src/components/ui/Dialog.jsx` (imported by `AuthDialogs.jsx`)
- `frontend/src/components/ui/Button.jsx` (imported by `AuthDialogs.jsx`)
- `frontend/src/styles/global.css` (global reset, typography, focus ring; loaded in `frontend/src/main.jsx`)
- `frontend/src/styles/tokens.css` (CSS custom properties; imported by `global.css`)

## 6. Style Tokens Used by `auth.css` and `ProductScene.css` (and `Dialog.jsx` / `Button.jsx`)

Do not alter the values of these CSS custom properties in `frontend/src/styles/tokens.css` without scoping or creating new tokens:

- **Colors & Surfaces:** `--bg`, `--surface`, `--border`, `--text`, `--text-muted`, `--ink-900`, `--ink-800`, `--on-dark`, `--accent`, `--accent-hover`, `--sage`, `--sand`, `--heat-1`, `--crit-bg`, `--crit-fg`, `--watch-bg`, `--watch-fg`, `--risk-bg`, `--risk-fg`
- **Typography:** `--font-sans`, `--font-serif`, `--font-mono`
- **Spacing & Layout:** `--space-2`, `--space-3`, `--space-4`, `--space-5`, `--space-6`, `--space-8`, `--topbar-h`
- **Radii & Elevation:** `--radius-card`, `--radius-dialog`, `--radius-input`, `--radius-pill`, `--shadow-card`, `--focus-ring`
