# Lesson 4 — Attendance and risk engine

## A. Goal

After this lesson, you should be able to:

- Calculate attendance percentage and the “buffer” of future classes a student can miss.
- Explain the minimum-evidence rule, approved-leave counting and each part of the risk score.
- Trace attendance changes into a persisted risk snapshot, the periodic worker and cache invalidation—and identify where the live paths differ.

## B. Theory

Attendance is a count, not a guess. **Held** means sessions actually conducted. **Attended** means sessions the student attended (plus qualifying approved leave). **Total classes** is the planned semester count. The **buffer** is the number of future sessions the student could miss and still reach the required attendance.

AcadFlow calculates the minimum required count using `ceil(threshold × total_classes)`. `ceil` rounds upward, because 7.5 required classes means the student must attend 8. Then it finds how many more sessions are needed and subtracts that from the future sessions remaining. A positive buffer is room to miss classes; zero means no spare absence; negative means attendance alone cannot reach the target.

The system avoids drawing a conclusion from too little evidence. The **minimum-evidence rule** returns “Not enough data yet” until enough sessions have been held. It is like waiting for several measurements before estimating a trend.

The **risk score** is a rule-based indicator from 0 to 100. It adds attendance margin, recent attendance trend, upcoming deadlines and missed submissions. A **band** is a label assigned by score thresholds. This score is intended to help people offer support; it must not automatically fail a student or deny exam access (`docs/ETHICS.md:1–7`). It is not an ML prediction just because an ML service setting exists elsewhere in the project.

## C. Where it lives

- Pure buffer math: `backend/app/services/buffer.py`
- Database-derived attendance and approved leave counts: `backend/app/services/attendance_stats.py`
- Risk component formulas and bands: `backend/app/services/risk.py`
- Risk input queries, orchestration and stored snapshots: `backend/app/services/risk_data.py`
- API reads and attendance updates: `backend/app/api/v1/endpoints/attendance.py`, `risk.py`, `leave.py`
- Periodic recalculation: `backend/app/workers/risk_worker.py`, started in `backend/app/main.py`
- Existing unit and integration examples: `backend/tests/unit/test_buffer.py`, `test_risk.py`; `backend/tests/integration/test_risk_integration.py`, `test_phase2_leave_condonation.py`

## D. How it works

```mermaid
flowchart TD
    A[Class sessions and attendance records] --> C[Attendance input queries]
    B[Approved leave covering an absent session] --> C
    C --> D[Held, attended, future classes, holidays]
    D --> E[Buffer formula and minimum evidence check]
    E --> F[Trend, deadline and missed-submission components]
    F --> G[Risk score, band and explanation factors]
    G --> H[Risk snapshot row]
    I[Mark or edit attendance] --> J[Inline snapshot recompute]
    J --> H
    K[Risk worker: startup delay + 12-hour loop] --> H
    L[Leave decision] --> M[Recompute enrolled courses]
    M --> H
    M --> N[Best-effort Redis key deletes]
```

### Work through Riya’s numbers

The fixture says the course plans 60 sessions, 40 have been held, and Riya attended 30 (`backend/tests/unit/test_buffer.py:17–46`). At a 75% threshold:

1. Required = `ceil(0.75 × 60) = 45` sessions.
2. Still needed = `max(0, 45 − 30) = 15`.
3. Remaining = `60 − 40 = 20` sessions.
4. Buffer = `20 − 15 = 5` sessions.
5. Current attendance = `30 / 40 × 100 = 75%`.
6. Margin points = `50 × (1 − 5 / 20) = 37.5`.
7. With no trend history, no deadlines and no missed submissions, the full example score is 37.5, which is **Watch** (`backend/tests/unit/test_risk.py:169–190`).

That last score is conditional on the test’s inputs. In real data, the other three components may add points. For contrast, the Karan example has 50 held and 30 attended: required is still 45, remaining is 10, still needed is 15, so the buffer is `10 − 15 = −5`. A negative buffer receives all 50 possible margin points (`buffer.py:171–192`; test at `test_buffer.py:72–85`).

### Live flow

1. The attendance statistics service counts non-cancelled sessions and present/late records. It adds approved duty or medical leave only when a matching session is recorded absent and the leave covers that date (and lecture number for lecture-only leave) (`attendance_stats.py:90–112, 115–206, 232–265`). Held classes do not decrease because leave was approved.
2. The student buffer endpoint calls `get_student_course_attendance` (`attendance.py:311–343`). Its current path passes the configured minimum class count but reports `holiday_count=0`.
3. Risk recalculation uses `calculate_student_course_risk`: load risk settings, collect attendance/trend/submission inputs, compute the buffer and then the risk components (`risk_data.py:292–363`). `persist_risk_snapshot` stores a `RiskSnapshotModel` only when data is sufficient (`risk_data.py:371–401`).
4. Marking or editing a single attendance record calls `_trigger_risk_and_notify` (`attendance.py:241, 296`); bulk upload recalculates enrolled students inline (`attendance.py:486–515`). Despite the comment “background-friendly,” those calls are synchronous within the request.
5. The risk worker waits 60 seconds after starting, then recalculates each enrolment and sleeps for its 12-hour interval (`risk_worker.py:20–69`). `main.py:72–81` starts it as an asyncio task alongside other workers.
6. A leave decision recomputes snapshots for the student’s enrolled courses, then deletes three Redis keys (`leave.py:415–426`). The delete helper catches every exception (`leave.py:50–60`).

## E. Line-by-line walkthrough

| Lines | Code | What it does | Why it is written this way |
|---|---|---|---|
| `buffer.py:71–83` | `DEFAULT_THRESHOLD = 0.75`; `DEFAULT_MIN_CLASSES = 8`; keyword-only inputs | Sets defaults and the pure calculation’s input contract. | Keyword-only inputs reduce accidental argument-order swaps. |
| `buffer.py:114–141` | Validates counts; `if held < min_classes: ... buffer: None` | Rejects impossible counts and returns insufficient data before calculating a status. | A data-quality problem should not look like a safe or risky score. |
| `buffer.py:144–168` | `required = ceil(...)`; `still_need = max(...)`; `remaining`; `buffer` | Implements the required attendance math and gives a human-readable status. | Keeping the formula in a pure function makes the arithmetic easy to reason about. |
| `buffer.py:171–192` | `w_margin * (1 - buffer / remaining)` | Converts buffer into up to 50 risk points; negative buffer means the full weight. | Less spare room means greater attendance-margin risk. |
| `attendance_stats.py:90–112, 115–206` | `_leave_covers_session`; `compute_leave_counts_for_course` | Matches approved leave to absent attendance records and separates duty leave (DL) from medical leave (ML). | Approval by itself does not add attendance; it must cover a specific absence and the relevant lecture. |
| `attendance_stats.py:232–300` | Count held; count present/late; add leave; test minimum; calculate buffer | Produces the student-facing attendance result from database rows. | This is the main shared database service used by several API views. |
| `risk.py:30–47, 96–110` | Weights `50/20/20/10`; thresholds `30/55/80`; `classify_band` | Defines default weights and maps score to Safe, Watch, At risk or Critical. | Threshold values are inclusive lower bounds: 30 starts Watch, 55 starts At risk, 80 starts Critical. |
| `risk.py:118–149` | `compute_trend_score` | Turns a negative weekly attendance slope into up to 20 points; missing history adds none. | A stable or improving trend does not add a trend penalty. |
| `risk.py:157–183, 191–213` | `compute_deadline_score`; `compute_missed_score` | Counts deadlines due within 14 days and scales points by missed-submission share. | Both functions return explanations alongside points. |
| `risk.py:221–310` | Insufficient-data guard, sum and clamp components | Returns a zero-valued “Insufficient data” result when attendance evidence is lacking; otherwise sums and clamps to 0–100. | “Insufficient data” is distinct from the Safe band. |
| `risk_data.py:42–70` | `load_risk_config` | Reads the latest settings row or falls back to defaults if absent/invalid. | Configuration can be adjusted without changing the formula code. |
| `risk_data.py:78–163` | `get_attendance_inputs` | Counts held/attended sessions, uses the shared leave matching function, and counts future semester holidays. | It gathers persisted evidence before calling pure score functions. |
| `risk_data.py:292–363` | `calculate_student_course_risk` | Connects database inputs to buffer and risk computations, returning score details and factors. | Separates queries/orchestration from the pure formula module. |
| `risk_data.py:371–401` | `persist_risk_snapshot` | Adds and commits a snapshot only for sufficient data. | The stored snapshot is a computed record; insufficient data does not create a zero-score snapshot. |
| `risk_worker.py:20–69`; `main.py:72–81` | 12-hour interval; startup delay; background task | Recalculates snapshots for all enrolments repeatedly. | Periodic work catches changes that did not trigger a direct inline recompute. |
| `leave.py:50–60, 415–426` | Deletes `dashboard:`, `attendance:` and `risk:` keys after decision | Attempts to invalidate affected student caches after recompute. | If a cache has stale values, deleting the key should force a later refresh; errors are silently swallowed. |

## F. Design decisions

- The formula is separated from SQL queries. That makes numeric logic easier to verify without constructing database state.
- The minimum evidence default is eight held sessions, but the database risk configuration can supply another `min_classes` value. Below it, output remains explicitly unknown.
- Risk components are explainable rules with returned factors, rather than an opaque model. Thresholds and weights come from a configuration row when available.
- Attendance updates recalculate promptly in the request path; a worker supplies periodic refresh. A queue-based worker would offer retries and load control, but no queue is used in this path.
- Approved leave counts as attended only for a covered absence. It preserves the held denominator, avoiding the misleading effect of reducing the number of sessions conducted.

## G. Bugs, lessons and implementation gaps

- **Two buffer paths differ on holidays.** `risk_data.get_attendance_inputs` counts future holidays and passes them to `compute_attendance_buffer`. The student buffer API instead calls `attendance_stats.get_student_course_attendance`, whose `remaining` is `total_classes − held`, then hardcodes response `holiday_count=0` (`attendance.py:325–341`). Thus the API buffer and risk snapshot can differ when future holidays exist. The risk-side holiday query is itself described as approximate: it counts all semester holiday rows after today, rather than matching each one to an actual future class session (`risk_data.py:144–153`). This differs from the documented input contract in `docs/evaluation-1/risk-engine-contract.md` (attendance buffer inputs include future holiday count).
- **There is duplicated buffer math.** `buffer.py` has the pure formula, but `attendance_stats.py:267–293` recomputes it inline and does not use `compute_attendance_buffer`. Future formula changes can drift between these routes.
- **Some route checks are ineffective.** The buffer endpoint calls `can_access(...)` but ignores its Boolean result (`attendance.py:321`). The same pattern appears in attendance upload (`attendance.py:446`). This lesson is about attendance, but it matters because a route’s data scope depends on checks being enforced.
- **The single-record notification helper hides failures.** `_trigger_risk_and_notify` catches all exceptions and discards them (`attendance.py:93–104`). Bulk upload and leave recompute instead log warnings. A snapshot or notification may fail without a visible error in the single-record route.
- **Cache invalidation looks like scaffolding.** Search of `backend/app` found the exact `dashboard:{id}`, `attendance:{id}` and `risk:{id}` key patterns only in the leave deletion helper; no corresponding reads or writes were found. So cache invalidation effect is NOT VERIFIED. Exceptions are ignored too.
- **Risk is a signal, not a decision.** `docs/ETHICS.md:1–7` says the score and buffer must not autonomously fail a student or deny exam access. Treating a “Critical” band as an automatic sanction would contradict this project rule.
- **Snapshot history can grow.** `persist_risk_snapshot` inserts a new row for each sufficient recalculation rather than updating an existing row. Whether cleanup/retention runs elsewhere is NOT VERIFIED.
- **One worker per app process is started in `create_app`.** Whether production runs multiple app processes and consequently duplicate workers is NOT VERIFIED from these files.

## H. Check yourself

1. In the Riya example, what do `required`, `still_need`, `remaining` and `buffer` equal?
2. Why does `ceil(0.75 × 60)` equal 45, not 44?
3. When can approved leave increase attended count, and does it reduce held count?
4. Name all four risk components and their default maximum weights.
5. Why can the buffer endpoint and risk snapshot disagree when future holidays exist?

## I. Practice

On a scratch branch only, describe these changes and their expected result. Do not implement or run them:

1. Make the student buffer endpoint use the same holiday-aware attendance inputs as risk calculation. Expected result: displayed buffer and snapshot use a consistent remaining-session count.
2. Replace the duplicated inline formula in `attendance_stats.py` with the pure buffer function, while preserving the leave-adjusted attended count. Expected result: one formula implementation governs both paths.
3. Replace swallowed exceptions in `_trigger_risk_and_notify` with structured warning logs and a retry or follow-up mechanism. Expected result: attendance writes can still succeed while failed recomputes are observable and recoverable.

## J. Viva Q&A

1. **What is attendance buffer?** Future sessions remaining minus sessions still needed to hit the threshold. It tells us how many more classes can be missed.
2. **Why use `ceil`?** A fractional session cannot be attended, so the requirement rounds up to the next whole class.
3. **What happens with fewer than eight held sessions?** Unless configured otherwise, the calculation reports insufficient data and omits the buffer and risk status.
4. **How is approved leave counted?** If leave is enabled, approved DL/ML can turn a matching absent session into attended for metrics. It does not change held sessions.
5. **What are the score weights?** By default: attendance margin 50, trend 20, deadlines 20, missed submissions 10.
6. **How are bands assigned?** Safe below 30, Watch from 30, At risk from 55, and Critical from 80, using configured thresholds.
7. **Is this machine learning?** The code shown uses explicit formulas and rules, not a learned model.
8. **When are snapshots recalculated?** On several attendance changes and leave decisions, by an explicit recalculate endpoint, and periodically by the risk worker.
9. **What is the holiday mismatch?** Risk calculation counts future holidays, but the student buffer service subtracts only held classes and returns a zero holiday count.
10. **Can a Critical score fail a student automatically?** No. The ethics rules say risk and buffer are indicators for human support, never automatic failure or exam denial.

### ANSWERS

1. Required 45, still needed 15, remaining 20, buffer 5.
2. The rule is to meet at least 75%; 44/60 is below 75%, while 45/60 is exactly 75%.
3. Only when an approved, enabled leave covers an absent session (and lecture number when applicable). Held stays unchanged.
4. Margin 50, trend 20, deadlines 20 and missed submissions 10.
5. The risk-input query subtracts future holidays, while the student-facing attendance service does not and reports `holiday_count=0`.

*Line references describe the local implementation reviewed for this lesson. No test suite was run. The course’s configured production behavior is NOT VERIFIED.*
