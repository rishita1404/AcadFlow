# Lesson 8 — Dean views, trends and admin configuration

## A. Learning goals

By the end, you should be able to trace how dean trend and mentor-load views are assembled, explain what the trend charts actually measure, describe limits of hotspot and intervention-funnel results, and distinguish database-backed admin counts from status labels returned as constants.

## B. Map of the feature

The dean trend page is a frontend client of department-scoped API routes. The backend computes aggregates from students, course enrollments, risk snapshots and intervention records. It does not read from a dedicated analytics warehouse. Admin pages call separate endpoints for summary counts, audit records, user and course management, and risk configuration.

```mermaid
flowchart LR
  D[DeanTrends.jsx] -->|trends, weeks| T[GET departments/id/trends]
  D -->|mentor load| M[GET departments/id/mentor-load]
  D -->|download| X[GET departments/id/trends/export]
  T --> S[Student and risk snapshot queries]
  T --> H[Course enrollments and hotspots]
  T --> F[Intervention records and funnel]
  M --> S
  A[AdminDashboard.jsx] --> ST[GET admin/stats]
  R[AdminRiskConfig.jsx] --> RC[GET and update admin/risk-config]
  ST --> DB[(Database counts)]
  ST --> C[Hard-coded health labels]
```

## C. Request and data flow

| Step | What happens | Where to inspect |
|---|---|---|
| 1 | Dean page gets the user's department ID and requests trends and mentor load; weeks defaults to 8. | `frontend/src/pages/dean/DeanTrends.jsx` |
| 2 | Route validates dean department scope, records an audit event and calls the aggregate helper. | `backend/app/api/v1/endpoints/departments.py` |
| 3 | Helper finds department students, then scans each requested seven-day interval for each student's latest snapshot in that interval. | `_compute_department_trends` |
| 4 | Hotspots group department-course enrollments by section and apply each student's latest overall risk band. | Same helper; enrollment and user models |
| 5 | Funnel counts flagged students, those with any intervention, and those with a recovered outcome. | Same helper; `InterventionModel` |
| 6 | Export recomputes the data and writes weekly trends, hotspots, funnel and mentor load to a workbook. | `/{id}/trends/export` |
| 7 | Admin summary returns database totals alongside status strings; risk-config page reads and submits configuration. | `admin.py`, `AdminDashboard.jsx`, `AdminRiskConfig.jsx` |

## D. Line-level reading guide

Line numbers below refer to the source reviewed for this lesson; use symbol names if later edits shift them.

| File and lines | What to read |
|---|---|
| `backend/app/api/v1/endpoints/departments.py:46-60` | Dean identity and department-scope verification. |
| `backend/app/api/v1/endpoints/departments.py:63-137` | Student selection and rolling weekly snapshot aggregation. |
| `backend/app/api/v1/endpoints/departments.py:139-192` | Course hotspot grouping and section fallback. |
| `backend/app/api/v1/endpoints/departments.py:193-234` | Flagged, contacted and recovered funnel construction. |
| `backend/app/api/v1/endpoints/departments.py:237-318` | Mentor-load calculation from assigned students, latest snapshots and open interventions. |
| `backend/app/api/v1/endpoints/departments.py:321-385` | Trends and mentor-load route parameters, scope checks and audit calls. |
| `backend/app/api/v1/endpoints/departments.py:388-538` | Export route and workbook sheets. |
| `backend/app/models/enrollment.py:9-21` | Enrollment fields: student, course and enrollment date; there is no section field. |
| `backend/app/models/user.py:71` | Student section is stored on the student record. |
| `backend/app/schemas/department.py` | Response shapes for trends, hotspots, funnel and mentor load. |
| `frontend/src/pages/dean/DeanTrends.jsx:28-65` | Query setup, selected week range and spreadsheet download. |
| `frontend/src/api/endpoints.js:309-318` | Frontend URL and query construction for dean endpoints. |
| `backend/app/api/v1/endpoints/admin.py:83-131` | Admin stats response and summary route. |
| `backend/app/api/v1/endpoints/admin.py:629-724` | Audit-log listing and risk-config read/update behavior. |
| `backend/app/services/risk.py:29-47` | Default risk weights. |
| `backend/app/services/risk_data.py:42-70` | Risk-weight configuration loading. |
| `backend/app/schemas/risk.py:132-166` | Risk configuration fields accepted by the API. |
| `frontend/src/pages/admin/AdminRiskConfig.jsx:8-72,84` | Form defaults, loaded values, save payload and simulated band-shift count. |
| `frontend/src/pages/admin/AdminDashboard.jsx:8-12` | Dashboard loading the stats endpoint. |

## E. What the metrics mean—and do not mean

**Weekly trends.** The helper walks backward through the requested number of seven-day intervals and labels them Week 1, Week 2, and so on. These are rolling windows anchored to the current time, not calendar weeks. A student contributes only when a risk snapshot exists in that interval. The chart therefore describes snapshot records found, not a complete census of department students. A missing snapshot is not counted as low risk.

**High-risk student count.** The helper deduplicates students surfaced in analyzed intervals. This is a count of distinct students with qualifying snapshots in the selected window, not the sum of weekly high-risk observations.

**Course hotspots.** The latest risk band selected by this implementation is student-wide. A student's same latest band can be attributed to every course they are enrolled in; the code does not derive a course-specific risk score. Also, hotspot grouping reads `section` from an enrollment object. The enrollment model has no such field, so the expression falls back to `"A"`; section breakdowns can consequently collapse to A. The section field on the student model is not used in that grouping.

**Intervention funnel.** “Contacted” means a flagged student has at least one intervention record. “Recovered” means at least one of that student's records has outcome `recovered`. Records are not restricted to the selected trend period and the helper does not select only the most recent outcome. Thus a historical recovered record can keep a student in the recovered count even if there is a later non-recovered intervention. The funnel is unique-student counts, not intervention-event counts.

**Mentor load.** The helper uses each mentor's assigned department students, latest student-wide snapshot bands and open intervention records. It is a workload summary from those records; it does not establish that a mentor contacted every student counted as high risk.

## F. Admin summary and risk configuration

The admin stats handler counts users, students, faculty/trainers and courses from database queries. In the same response it supplies model version, API, worker and ML health strings as literal values. The endpoint code does not probe live model, API, worker or drift status to produce those strings. The dashboard presents the response; its labels should be read as reported fields, not independently verified telemetry.

The risk-config API reads the latest configuration row. An update creates a new row rather than changing that row in place, preserving unspecified values when a previous row exists. When no row exists, the handler's fallback values apply. This is distinct from the risk service defaults: the service defaults are 50/20/20/10, while the no-existing-row config-update fallback uses 35/25/20/20. The risk-data loader reads stored weights as given; it does not rescale them.

The UI form defaults to 50/20/20/10, thresholds 30/55/80 and minimum classes 8, and constrains the four weights to total 100. The service defaults differ (thresholds 30/60/80 and minimum classes 5). The form sends weights, thresholds, minimum classes and version, but the API schema also exposes fields such as condonation floor, recommendation requirement, collision warning and leave-count behavior. Those additional fields are not included in this form's save payload. The “students affected” band-shift preview is a frontend heuristic based on whether the margin weight differs from 50 by more than five points; it is not recomputed over active enrollment data.

Admin routes in this code use optional current-user dependency and conditionally perform their handler-level admin check when an identity is present. This source inspection does not establish what upstream middleware or deployment configuration enforces, so assess access protection across the full deployed request path before drawing conclusions.

## G. Gaps and follow-up questions

- Should trend periods use calendar weeks, and should the response expose exact start/end dates?
- Should absent snapshots be treated as unknown or should snapshot coverage be shown beside counts?
- Should hotspot risk be calculated per student-course pair, and should section be joined from the student record?
- Should the funnel restrict intervention records to the selected period and use the latest outcome?
- Should health fields be backed by readiness probes and model/worker telemetry?
- Which risk-config defaults are canonical across service, API fallback and UI?
- Should configuration changes create an audit event and show the effective configuration version?
- Which risk-config schema fields should administrators actually be able to change in the UI?

## H. Short quiz

1. Why can a weekly trend have fewer students than the department roster without implying that the others are low risk?
2. Why may all hotspot section rows appear under A?
3. What does the funnel count as “contacted,” and why might “recovered” include an old outcome?
4. Which admin stats are database counts, and which are literal status strings?
5. Why can changing the risk-config UI value differ from simply changing the risk service default?

## I. Answers

1. A trend bucket requires a risk snapshot in that interval; students without one do not contribute.
2. The grouping reads a nonexistent `section` property on enrollment and falls back to A, although section is on the student record.
3. Any intervention record makes the student contacted; any historical recovered record qualifies as recovered because outcomes are not limited to the window or latest record.
4. User, student, faculty/trainer and course totals use database queries; model/API/worker/ML labels are hard-coded response strings.
5. The UI, update fallback and service have different defaults, while stored weights are loaded literally. Inspect the active configuration row and runtime path.

## J. Glossary additions

- **Rolling window** — A time interval defined relative to the current time; here, each trend bucket covers a seven-day span rather than a calendar week.
- **Risk snapshot coverage** — Which students have a risk snapshot available for an interval; missing coverage means the chart does not represent every enrolled student.
- **Student-wide risk band** — A student's latest risk classification independent of a particular course; reusing it for each enrollment does not make it a course-specific score.
- **Latest configuration row** — The newest stored risk-config record selected by the API; updates append a new record.
- **Telemetry** — Measurements or probes of live system state; a fixed status string is not live telemetry.

## Further reading

- `backend/app/api/v1/endpoints/departments.py`
- `backend/app/api/v1/endpoints/admin.py`
- `frontend/src/pages/dean/DeanTrends.jsx`
- `frontend/src/pages/admin/AdminRiskConfig.jsx`
