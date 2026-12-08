# AcadFlow — UI Patterns & Component Specification (`docs/UI_PATTERNS.md`)

> **Rule:** Every non-login page follows these patterns using existing Holst design tokens (`frontend/src/styles/tokens.css`).
> **Login page (`/login`) is frozen** (`docs/FROZEN.md`) and must not be altered.

---

## 1. Core Simplification Rules

1. **At most 4 summary figures per page:** Shown as one horizontal `SummaryStrip` with vertical `1px solid var(--border)` dividers — never 4 separate KPI cards.
2. **Lists are tables or compact rows:** Never render a card per student, notice, leave request, or slot. Use `DataTable` or compact rows separated by `1px solid var(--border)` dividers.
3. **Cards are rare and never nested:** Use a card only for a self-contained object with its own primary action, **never nested** inside another card, **never more than 6 per view**, and **no grid of identical tiles**.
4. **Sections use headings, whitespace & thin dividers:** Use `Section` instead of wrapping every block in a bordered card. Put secondary details behind `Tabs`, `Accordion` / "Show more", or a `Drawer`.
5. **Standard page anatomy (`PageHeader` → `FilterBar` → Content):**
   - Breadcrumbs (on deep pages)
   - Page `<h1>` title + one-line description + optional `"Last updated"` stamp
   - Primary action top-right (one primary CTA; secondary actions as `secondary` or `text` buttons)
   - Filter row (persisted in URL query params where applicable)
   - Main content
6. **Dashboards:** Start with a **"Needs your attention"** list, followed by a compact summary (`SummaryStrip`). No decorative icons.
7. **Tables (`DataTable`):** Sticky header, sortable columns, search & filters, pagination, row action menu, empty state, and loading skeleton.
8. **Forms (`FormSection`, `Input`):** Labels above inputs, grouped sections with dividers, inline validation errors.
9. **Feedback:** `toast` with optional **Undo** action for reversible changes; `confirm()` (`ConfirmDialogHost`) for destructive actions.
10. **Supportive language:** Never use `"bunk"`, `"skip"`, or `"safe to miss"`. Desktop-first layout (`max-width: 1440px`), existing Holst tokens only.

---

## 2. Shared Component Inventory (`frontend/src/components/ui/`)

| Component | File | Purpose |
|---|---|---|
| `PageHeader` | `PageHeader.jsx` | Title, 1-line description, breadcrumbs, `lastUpdated` stamp, top-right primary action, bottom divider |
| `SummaryStrip` | `SummaryStrip.jsx` | Single horizontal bar for 1–4 key figures with vertical dividers |
| `Section` | `Section.jsx` | Heading + whitespace + thin divider; includes `ShowMore` / `Accordion` for secondary content |
| `DataTable` | `DataTable.jsx` | Sticky header, column sorting, search, pagination, row actions, loading skeleton, empty state |
| `FormSection` | `FormSection.jsx` | Grouped form section with heading, description, and `FormField` wrapper |
| `Button` | `Button.jsx` | Single button primitive (`primary`, `secondary`, `text`, `danger`; `sm`/`md`/`lg`; `icon`, `iconRight`) |
| `Tabs` | `Tabs.jsx` | Accessible pill/underline tab switcher |
| `Drawer` | `Drawer.jsx` | Right-side detail drawer for secondary inspection |
| `Toast` | `Toast.jsx` | `toast.success/error/warning/info` with optional `onUndo` / `undoLabel` button |
| `ConfirmDialog` | `ConfirmDialog.jsx` | Imperative `confirm()` modal for destructive actions |
| `Skeleton` | `Skeleton.jsx` | `Skeleton`, `EmptyState`, `ErrorState` |
