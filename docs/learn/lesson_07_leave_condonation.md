# Lesson 7 — Leave, condonation and student support

## A. Goal

After this lesson, you should be able to:

- Trace a student's leave request through submission, review, decision and attendance/risk effects.
- Distinguish condonation from leave and explain what an approval records.
- Describe how needs-attention rows and human interventions support follow-up.
- Explain attendance upload preview, commit, audit batch and undo, including what undo does not restore.

## B. Theory

A **leave request** asks that a date or selected lectures be recognized as medical leave (ML) or duty leave (DL). It starts as pending. If approved, attendance statistics can count the student as present for an absent session covered by the leave. Leave approval does not change the stored attendance record itself; the attendance service interprets the covered absence for calculations.

**Condonation** is a separate official exception/review request related to overall attendance. A mentor or instructor recommends a student, then a dean decides. The decision is recorded in a student-note audit row. The code explicitly says this decision does not change the attendance percentage. Condonation is therefore a governance record, not an attendance edit.

A **needs-attention** list is a rule-based prompt for staff to check on a student. The current service includes a student-course pair after at least two latest consecutive recorded absences (unless approved leave breaks the streak) or when the risk band worsens between snapshots. An **intervention** is a staff-authored record of support such as a talk, call, email, referral or other action. It captures the score and band at creation for later comparison; a score delta is not proof that the intervention caused a change.

An attendance-file **preview** validates a proposed CSV/XLSX import and reports row errors, changes and warnings before the actual upload. A committed upload stores a batch backup. **Undo** uses that backup to delete newly inserted attendance rows, restore old statuses for updated rows and remove newly created sessions if empty.

## C. Where it lives

- Leave schema, model and submission/review routes: `backend/app/schemas/leave.py`, `backend/app/models/leave.py`, `backend/app/api/v1/endpoints/leave.py`
- Student request and mentor inbox: `frontend/src/pages/student/StudentLeave.jsx`, `frontend/src/pages/faculty/FacultyLeaveInbox.jsx`
- Condonation model and routes: `backend/app/models/leave.py`, `backend/app/api/v1/endpoints/condonation.py`
- Dean condonation queue: `frontend/src/pages/dean/DeanCondonationQueue.jsx`
- Needs-attention rules: `backend/app/services/attendance_stats.py` (`get_needs_attention_for_faculty`)
- Intervention model/routes and UI: `backend/app/models/intervention.py`, `backend/app/api/v1/endpoints/interventions.py`, `frontend/src/components/InterventionModal.jsx`, `InterventionTimeline.jsx`, `NeedsAttentionPanel.jsx`
- Upload preview and undo routes: `backend/app/api/v1/endpoints/courses.py`
- CSV/XLSX ingest, batch backup and undo service: `backend/app/services/csv_ingest.py`
- Upload and preview UI: `frontend/src/pages/faculty/FacultyAttendanceUpload.jsx`
- Approved-leave counting: `backend/app/services/attendance_stats.py` (`_leave_covers_session`, `compute_leave_counts_for_course`)

## D. How it works

```mermaid
sequenceDiagram
    actor Student
    actor Mentor as Mentor / instructor
    actor Dean
    participant UI as Leave and support UI
    participant API as leave.py / condonation.py
    participant DB as SQL database
    participant Risk as attendance_stats / risk_data
    Student->>UI: Submit date or lecture leave request
    UI->>API: POST /leave/requests
    API->>DB: Insert pending request; commit
    API->>DB: Attempt approver notification
    Mentor->>UI: Open scoped leave inbox; decide
    UI->>API: POST /requests/{id}/decide
    API->>DB: Update status and decision metadata; commit
    API->>Risk: Recompute risk for enrolled courses; invalidate cache
    Risk->>DB: Count approved leave for covered absences
    Mentor->>API: POST /condonation/recommend
    API->>DB: Save attendance percentage snapshot and recommendation
    Dean->>API: POST /{id}/decide
    API->>DB: Save decision and student-note audit record
    API-->>Student: In-app decision notification
```

1. Student Leave validates dates, mode, required lecture selections and UI-specific supporting fields, then submits the request (`StudentLeave.jsx:303–365`). Backend validation checks type/mode/date range and requires at least one lecture for `lectures` mode (`schemas/leave.py:13–22`; `leave.py:120–159`).
2. The server inserts a pending request and commits. It looks for assigned mentors; only when none exist does it look up department dean assignments for notification (`leave.py:160–197`). The inbox is separately scoped to assigned students, taught-course students, the dean's department or admin (`leave.py:267–321`).
3. A decision checks `check_can_decide_leave`, sets status/decider/time/note and commits. It writes an audit event, recalculates risk for each enrolled course, attempts cache invalidation and then sends a student notification (`leave.py:364–448`).
4. Attendance statistics use approved leave only when it covers a recorded absent session (including the lecture number for lecture-mode leave). This changes calculated counts; it does not rewrite the absence record (`attendance_stats.py:90–206, 232–265`; see Lesson 4).
5. A recommender must be the student's mentor or an instructor of one of the student's courses. The route reads overall attendance and blocks a recommendation below the configured floor (default 65%), then stores the percentage as a snapshot (`condonation.py:48–52, 88–158`). A dean decides from the department queue. The route stores an official note and sends the student an alert, but does not update attendance (`condonation.py:161–218, 242–327`).
6. Needs-attention evaluates scoped enrolled students against recent course sessions and risk snapshots. Staff can launch an InterventionModal from a card; the route records the action and baseline risk. A later outcome is chosen by a human; optional follow-up dates appear in a follow-up queue (`attendance_stats.py:519–769`; `interventions.py:114–181, 244–327`).
7. The upload UI requests preview when a file is selected, displays valid/quarantined rows, possible changes, warnings and approved-leave matches, then submits the file separately (`FacultyAttendanceUpload.jsx:218–244, 1048–1123, 246–275`).
8. Preview calls the ingest service with `dry_run=True`; commit calls `/attendance/upload` without dry-run and creates a batch backup. Undo is allowed only for the newest active batch for that course, then restores the limited backup fields (`courses.py:251–357, 360–408`; `csv_ingest.py:518–553, 556–683`).

## E. Line-by-line walkthrough

| Lines | Code | What it does | Why it matters |
|---|---|---|---|
| `schemas/leave.py:13–22` | `LeaveRequestCreate` | Constrains type/mode, dates, lecture list and optional reason/duty fields. | The request has different validation paths for full-day and lecture-specific leave. |
| `leave.py:120–161` | `_create_leave_request` | Checks submit scope, dates and lectures, serializes lecture numbers and inserts pending state. | Submission is distinct from approval. |
| `leave.py:164–197` | Approver notifications | Chooses mentor IDs, otherwise dean assignments, and creates reminders. | Inbox visibility and notification targeting are related but separate code paths. |
| `leave.py:267–321` | `get_leave_inbox` | Selects requests visible to admin, assigned mentors, instructors or department dean. | The endpoint computes record scope, not merely role. |
| `leave.py:381–448` | `decide_leave_request` | Authorizes the approver, commits the decision, audits, recomputes risk, invalidates cache and notifies student. | Post-decision work has separate failure points after the status commit. |
| `condonation.py:48–52, 112–139` | Config and recommendation | Reads floor/recommendation settings, checks current overall attendance and saves a percentage snapshot. | The request remembers the metric at recommendation time. |
| `condonation.py:263–325` | Dean decision | Checks dean scope and recommendation state when configured, records student note and sends notification. | The record is an official decision; attendance stays unchanged. |
| `attendance_stats.py:662–714` | Attention triggers | Scans latest sessions for consecutive absences and compares risk snapshots. | These are heuristics for a human check-in, not an automated sanction. |
| `interventions.py:146–181` | Intervention creation | Stores kind, note, follow-up date and score/band baseline. | It captures context at the time support is logged. |
| `interventions.py:273–289` | Outcome update | Sets a human-selected outcome and closes or reopens the record. | The software does not infer recovery from score movement. |
| `courses.py:251–357` | Upload preview | Runs file ingestion in dry-run mode and enriches changed absent rows with matching approved leave. | Staff can review issues before committing. |
| `csv_ingest.py:515–553` | Batch and backup creation | Stores IDs of new rows/sessions and old status values for changed rows. | This backup is the basis of undo. |
| `csv_ingest.py:576–683` | Undo implementation | Requires the newest active batch, deletes created records, restores old statuses and marks the batch undone. | Undo is ordered and does not restore every field changed during the upload. |

## F. Design decisions

- Leave and condonation are different models and workflows: leave affects whether a covered absence counts in attendance calculations; condonation records a recommendation and official decision.
- Lecture-mode leave stores a date plus selected lecture numbers, while full-day leave stores a date range.
- Leave decisions trigger risk recalculation across the student's enrolled courses and attempt cache invalidation, so a new approved leave can affect calculated risk.
- Interventions preserve a baseline score/band and leave outcome selection to a human. This supports follow-up without letting a model decide whether a student recovered.
- Upload preview and commit share the parser, so format and row-level validation can be previewed before mutation. Batch backups make a recent upload reversible.

## G. Bugs, lessons and implementation gaps

- **Medical file bytes are not persisted in the inspected request path.** The UI requires a medical document, but the endpoint extracts only `medical_file.filename` and turns it into reason text; the file content is not saved or attached to the request (`StudentLeave.jsx:339–365`; `leave.py:206–247, 103–117`). The document's eventual storage elsewhere is NOT VERIFIED.
- **Leave decisions can be repeated.** The decision route sets status without requiring the current state to be pending. A later authorized request can replace an earlier approval/rejection and decision metadata (`leave.py:374–396`). Whether this is intentionally allowed is NOT VERIFIED.
- **The condonation floor is not a minimum attendance to approve.** It prevents a recommendation when current overall attendance is below the floor. The request stores `attendance_pct_at_request`; approval writes an audit note and does not change attendance (`condonation.py:112–137, 271–325`).
- **No attendance data can produce a zero snapshot.** If `overall_attendance_pct` is `None`, the below-floor check is skipped and the recommendation stores `0.0` (`condonation.py:112–132`). Whether this is intended is NOT VERIFIED.
- **Needs-attention is an approximate trend comparison.** The code compares a student's latest snapshot to one at least five days earlier when available, otherwise the next older snapshot; its snapshot query is by student, not course (`attendance_stats.py:683–714`). This may not mean an exact calendar week or a course-specific band drop despite the UI wording.
- **Intervention delta is descriptive, not causal.** The output subtracts the creation score from a current score (`interventions.py:84–90`). Attendance, assignments and other inputs can change too, so the difference cannot establish that the logged action caused recovery.
- **The upload parser does not require a date column despite its route documentation.** `REQUIRED_COLUMNS` contains only `roll_no` and `status`; a blank date is replaced with the current UTC date (`csv_ingest.py:46, 329–367`). That can assign a file to an unintended day if the date column is missing or blank.
- **Upload preview is not a complete row-by-row projection.** For existing records it reports changed status values. New rows are counted as valid but are not listed as full proposed inserts in `diffs` (`csv_ingest.py:428–448`; preview response `courses.py:330–350`).
- **Undo restores status, not all marker metadata.** The backup stores `old_status`; upload also updates `marked_by` and `marked_at`; undo restores only status (`csv_ingest.py:460–470, 527–531, 616–623`). Thus the previous marker/timestamp are lost after undoing an update.
- **Only the latest active batch can be undone.** An older batch ID returns a conflict until newer batches are undone first (`csv_ingest.py:576–591`).
- **An audit reason is described as mandatory for corrections but is not enforced.** The upload field is optional and the ingest audit row uses a generic fallback when absent (`attendance.py:420–424`; `csv_ingest.py:538–548`).
- **Risk recalculation after undo is best-effort.** Exceptions are silently ignored (`csv_ingest.py:643–655`). The undo itself has already committed before recalculation.

## H. Check yourself

1. How can approved leave affect attendance without changing the attendance record?
2. What is the difference between leave and condonation in this code?
3. What does the default condonation floor do, and what does it not do?
4. What are the two needs-attention triggers?
5. Which attendance fields are backed up for an upload update, and which are restored on undo?

## I. Practice

Describe improvements; do not implement or run them:

1. Design secure file storage for medical documents. Specify how the request row would reference it and how access would be scoped and audited.
2. Define a leave state machine that prevents or explicitly permits reconsideration after a decision. Add idempotency and audit requirements.
3. Extend upload backup to retain old `marked_by` and `marked_at` as well as status. Explain how to handle records edited after the batch before undo.
4. Make needs-attention compare course-specific snapshots against a clearly defined prior window. Decide how approved leave and unrecorded sessions affect an absence streak.
5. Design a full preview that lists proposed inserts, updates, skipped rows and quarantined rows without committing any data.

## J. Viva Q&A

1. **What happens when a student submits leave?** The server validates and stores a pending request, then attempts to notify the assigned mentor or fallback dean.
2. **Who can decide it?** The authorization helper checks the assigned approver, normally the student's mentor or fallback dean.
3. **How does approval affect attendance?** Approved leave can count as present when it covers a recorded absent session; it does not rewrite that attendance row.
4. **What is condonation?** A recommended attendance exception request that a dean can approve or reject and record as an official student note.
5. **Does condonation approval raise attendance?** No. The code records the decision and explicitly leaves the attendance percentage unchanged.
6. **What places a student on needs-attention?** Two or more latest consecutive absences in a course or a worsening risk band between snapshots.
7. **What does an intervention store?** The support action type, note, optional follow-up date, human outcome and score/band baseline.
8. **Does an improved score prove the intervention worked?** No. It is a before/current comparison, not a causal estimate.
9. **What does upload preview do?** Parses and validates a file without committing a batch, reports counts/errors/warnings and highlights status corrections and covered approved leave.
10. **What can upload undo restore?** It deletes rows created by the batch, restores prior statuses on updated records, and removes empty sessions created by the batch. It does not restore old marker metadata in this implementation.

### ANSWERS

1. The attendance calculation recognizes an approved leave covering the specific absent session and counts it as attended for metrics.
2. Leave can excuse covered absences in attendance calculations. Condonation records a recommendation and official dean decision without changing attendance data.
3. By default, it rejects recommendations below 65%; it does not itself change or boost the student's attendance percentage.
4. At least two latest consecutive absences (unless approved leave breaks the streak), or a risk band worse than a prior snapshot.
5. The backup stores the old status. Undo restores that status, but not the previous `marked_by` or `marked_at` values.

*Line references describe the local implementation reviewed for this lesson. No tests were run. Medical-document storage, production audit durability and deployed authorization are NOT VERIFIED.*