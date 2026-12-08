# AcadFlow Handoff

## Branch & Status
- Branch: `feature/ux-overhaul` (local only, never push/pull/fetch)
- Latest changes:
  - Fixed cross-user React Query cache leak (`AppShell.jsx`): keyed `['my-profile', user?.id]` and `['unread-count', user?.id]` on `user?.id` and called `qc.clear()` on user switch and logout so Dean/Coordinator details never persist after switching to Student.
  - Seamless landing scroll (`LandingPage.jsx`, `landing.css`): removed `scroll-snap-type`/`scroll-snap-align`, switched `IntersectionObserver` to `threshold: 0, rootMargin: '-30% 0px -30% 0px'`, reduced trigger height to `70vh` and card transition to `650ms`.
  - Light hero Term Overview panel (`LandingPage.jsx`, `landing.css`): replaced hero fanned coverflow cards on screen 1 with `.landing-hero-panel` while keeping features `01`–`06` in the dark-navy 3D vertical coverflow.
  - Amazon-style footer (`LandingPage.jsx`, `landing.css`): added full-bleed `.amazon-footer` with `.amazon-back-top`, 4-column link grid, and bottom brand/disclaimer/Sign-in bar.

## Verification
- `npx vitest run src/pages/__tests__/LandingPage.test.jsx src/pages/__tests__/ProfilePage.test.jsx src/pages/__tests__/LoginPage.test.jsx`: 3 files, 23 tests passed.
- `npm run build`: succeeded (`dist/index.html`, `dist/assets/index-*.js`).
