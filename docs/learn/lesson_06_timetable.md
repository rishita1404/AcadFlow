# Lesson 6 — Timetable versions and publishing

## A. Goal

After this lesson, you should be able to:

- Explain the timetable's version, slot, period and room records.
- Trace edits through draft save, clash checks, publish preview and publication.
- Describe how slot diffs determine which students and teachers receive alerts.
- Identify where the actual editor and version-selection behavior differs from the stated design.

## B. Theory

A **timetable slot** is one class assignment: course, section, teacher, room, day, period and optional start/end time. A **period configuration** maps a period label on a day to times and can mark it as a break. A **version** groups its slots and period configurations for a department and semester. The intended lifecycle is draft → published → archived; a restore creates a new draft so the historical source remains available.

A **clash** is an overlapping time interval involving the same teacher, room or section. Back-to-back intervals are allowed. The server calculates clashes when saving and again before publishing. Draft saving accepts clashes. Publishing requires an explicit confirmation flag if clashes exist, then records that the version was published with conflicts.

A **diff** compares slots in a new version with the previous published version. It generates a human-readable summary and maps changes to affected teachers and students. After the database commit, the API attempts in-app notifications with grouped per-person changes.

## C. Where it lives

- Timetable tables: `backend/app/models/timetable.py`
- Permissions, clash detection, diff, draft, preview and publish routes: `backend/app/api/v1/endpoints/timetable.py`
- Five-step setup wizard and version overview: `frontend/src/pages/coordinator/CoordinatorTimetable.jsx`
- Coordinator weekly grid editor: `frontend/src/pages/coordinator/CoordinatorTimetableEditor.jsx`
- API client methods: `frontend/src/api/endpoints.js` (`timetableApi`)
- Student and teacher live timetable reads: `backend/app/api/v1/endpoints/timetable.py` (`get_my_timetable`)
- In-app notification type normalization: `backend/app/services/notification_service.py`
- Schema migration: `backend/alembic/versions/009_partB_timetable.py`

## D. How it works

```mermaid
sequenceDiagram
    actor Coordinator
    participant UI as CoordinatorTimetableEditor.jsx
    participant API as timetable.py
    participant DB as SQL database
    participant Notify as notification_service.py
    Coordinator->>UI: Open timetable editor
    UI->>API: GET /draft (or GET /versions/{id})
    API->>DB: Find version, slots, periods; calculate clashes and draft diff
    API-->>UI: Weekly grid data
    Coordinator->>UI: Edit slots or copy a day
    UI->>API: PUT /draft with complete slot list
    API->>DB: Replace version slots; calculate clashes; commit
    Coordinator->>UI: Open Publish Live preview
    UI->>API: POST /publish-preview
    API->>DB: Calculate clashes, compare version, count affected users
    API-->>UI: Diff, clash list and audience counts
    Coordinator->>UI: Confirm, including conflict flag if required
    UI->>API: POST /publish
    API->>DB: Recheck clashes; archive prior published; publish and audit; commit
    API->>Notify: Attempt grouped user notifications
    Notify->>DB: Insert in-app alerts
    actor Student
    Student->>API: GET /me
    API->>DB: Select published timetable and user's course slots
```

1. The coordinator page has a five-step setup wizard for scope, time structure, grid initialization, clash policy and completion. Its final mutation sends only department, semester and name to create a version, then navigates to the grid editor (`CoordinatorTimetable.jsx:27–42, 690–697, 705–910`). The grid editor loads a named version when the URL has `version_id`; otherwise it calls `getDraft` and initializes local slot state (`CoordinatorTimetableEditor.jsx:70–113`).
2. The grid uses local state to show a fast clash advisory. Saving sends the entire current slot list to `PUT /draft` (`CoordinatorTimetableEditor.jsx:115–175, 195–227`).
3. The server replaces all slots for that version, optionally replaces period configurations, calculates clashes and commits (`timetable.py:1010–1074`).
4. The publish dialog loads a preview with diff summaries, affected-user counts and clash count. If clashes exist, the UI requires a checkbox before enabling its Publish button (`CoordinatorTimetableEditor.jsx:187–193, 848–967`).
5. The server rechecks clashes. Without `publish_with_conflicts`, it returns HTTP 422. With confirmation it archives a prior published version, updates status and audit data, then commits (`timetable.py:1181–1277`).
6. The server then tries to create grouped alerts for affected teachers/students. Notification exceptions are swallowed (`timetable.py:1278–1314`).
7. Student/teacher `/me` reads select the latest published version for the user's department (or latest overall fallback), then filter slots by enrolled courses and section for students or teacher ID for staff (`timetable.py:1334–1433`).

### Clash and diff rules

The server resolves slot times from explicit slot times first, then a period config for `(day, label)`, then a built-in default (`timetable.py:229–252`). It checks every pair of slots on the same day; intervals overlap if `max(start1,start2) < min(end1,end2)`, so equal end/start boundaries do not clash (`timetable.py:255–261, 302–384`). It reports teacher, room and section clashes. A section clash is limited to two different courses in the same named section.

The diff groups slots by `(course_id, section)`. It first treats matching day, period label, room and teacher as unchanged. Remaining slots are paired in list order as moves/changes, and leftovers become additions/removals (`timetable.py:391–524`). Affected students come from course enrollments, further filtered by student section when the slot has one.

## E. Line-by-line walkthrough

| Lines | Code | What it does | Why it matters |
|---|---|---|---|
| `models/timetable.py:10–19` | `RoomModel` | Stores room name, capacity, type and department. | Slots point to a room ID instead of repeating room details. |
| `models/timetable.py:22–33` | `TimetableVersionModel` | Stores department, semester, name, lifecycle status, effective date and conflict metadata. | This is the container and lifecycle record. |
| `models/timetable.py:36–48` | `PeriodConfigModel` | Stores times and labels per version/day. | Different versions can carry their own schedule timings. |
| `models/timetable.py:51–65` | `TimetableSlotModel` | Stores course/section/teacher/room/day/period/kind. | Each row represents one scheduled class slot. |
| `timetable.py:187–223` | `_verify_timetable_permission` | Allows admin, same-department coordinator/dean or an authorized dean assignment; otherwise delegates to `verify_access`. | Authoring routes share a central department check. |
| `timetable.py:229–261` | Time resolution and overlap | Chooses interval endpoints and uses a strict overlap test. | Back-to-back sessions are not conflicts. |
| `timetable.py:264–384` | `detect_clashes` | Pairwise checks slots for shared teacher, room or section. | This is warning data, not an optimization or placement algorithm. |
| `timetable.py:391–524` | `calculate_slot_diff` | Matches unchanged slots, summarizes changes and finds affected people. | Its matching keys define what the user sees as a change. |
| `timetable.py:866–1007` | `get_draft` | Reuses a draft or clones the latest published version's slots; returns clashes and diff. | This is the normal editor initialization path. |
| `timetable.py:1010–1074` | `save_draft` | Replaces slots and optionally periods, stores clash JSON and commits. | The client sends a full snapshot, not a single slot patch. |
| `timetable.py:1118–1178` | `publish_preview` | Calculates conflict and impact summaries against a previous published version. | It estimates who will be affected before publication. |
| `timetable.py:1181–1327` | `publish_timetable` | Rechecks clashes, archives prior version, publishes/audits and attempts alerts. | The final publish check is server-side, but alert delivery is later. |
| `timetable.py:1334–1433` | `get_my_timetable` | Selects a published version and returns slots for the current user. | This is the consumer read path, distinct from authoring. |

## F. Design decisions

- Separate version rows preserve historical schedules and allow a draft to be edited before it is made live.
- Clash detection warns rather than rejecting a draft. Publication adds a second explicit confirmation step when conflicts remain.
- The preview combines schedule changes with affected-user counts so a coordinator can inspect the impact before publishing.
- Restore copies slots and period configs into a new draft and records `restored_from_id` (`timetable.py:770–859`).
- The live read endpoint derives each person's view from a department version plus their enrollments/section or assigned teacher ID.

## G. Bugs, lessons and implementation gaps

- **A published version is not protected from draft-save writes.** The save route checks that a version exists and that the caller has authoring permission, but does not require `version.status == "draft"` before deleting and replacing its slots (`timetable.py:1016–1039`). The editor also loads a selected version and shows Save Draft without a status guard (`CoordinatorTimetableEditor.jsx:74–88, 433–437`). Thus the code does not enforce the module header's “immutable published” claim.
- **Draft selection ignores semester.** `get_draft` accepts `semester_id`, but searches for an existing draft using department and status only. It also clones a published version selected by department only (`timetable.py:866–929`). A department with multiple semesters could reuse or clone the wrong semester's version. This is an inference from the query filters; production data patterns are NOT VERIFIED.
- **Effective dates do not govern the live read shown here.** `/me` chooses the latest published version by ID and does not compare `effective_from` with today's date (`timetable.py:1345–1364`). A version published for a future date could become the one selected immediately. Runtime behavior outside this endpoint is NOT VERIFIED.
- **Diff equality ignores times and kind.** The exact-match key checks day, period label, room and teacher, but not `start_time`, `end_time` or `kind` (`timetable.py:435–446`). A time or class-kind change with the same other fields can disappear from the diff and affected-user calculation.
- **Frontend and backend clash checks differ.** The browser groups by day and period label (`CoordinatorTimetableEditor.jsx:115–175`); the server checks overlapping time intervals (`timetable.py:255–384`). With custom period times or explicit slot times, the immediate UI advisory may not match the server result.
- **Notification kind is normalized.** Publication passes `timetable_updated`, while the helper permits only `warning`, `reminder`, `alert`, `info` and `critical`, converting other values to `info` (`timetable.py:1291–1312`; `notification_service.py:85–97`).
- **Notification delivery is best-effort after commit.** The timetable remains published if notification creation fails; the exception is silently ignored and no retry is visible in this path (`timetable.py:1275–1314`).
- **Version reads are broader than the write check in the shown endpoint.** `get_version_details` accepts optional auth but does not call `_verify_timetable_permission` before returning all slots (`timetable.py:667–730`). Whether middleware or deployment routing adds a separate restriction is NOT VERIFIED.
- **The setup wizard does not apply most of its settings.** It collects working days, start time, period duration, breaks and lab length, and offers empty-grid versus copy-from-published choices. But the create mutation posts only department, semester and name (`CoordinatorTimetable.jsx:30–42, 745–829, 898–903`). The server create route creates a version row without slots or period configs (`timetable.py:733–767`). Those wizard choices and sections do not shape the created schedule in this path; the radio choices are not included in the request.

## H. Check yourself

1. Why are clashes checked again during publication if the UI already displays them?
2. Which fields identify an unchanged slot in the current diff algorithm?
3. What does the copy-day endpoint do to the target day before copying?
4. Does `effective_from` change which version `/me` selects?
5. What is one reason the UI clash panel and server clash count could disagree?

## I. Practice

Describe the design only; do not change or run code:

1. Add a server-side status check to prevent writing slots into a published/archived version. Explain which status transitions should remain allowed.
2. Make draft lookup and previous-version comparison semester-aware. Identify the queries and test cases that should change.
3. Expand the diff signature to include actual times and kind. Explain how moved slots should still pair correctly when multiple weekly sessions share a course and section.
4. Use one shared interval-based clash function in the UI and backend, or make the UI clearly provisional until server validation returns.

## J. Viva Q&A

1. **What is a timetable version?** A department/semester schedule container with its own lifecycle status, slots and period configurations.
2. **What data is in a slot?** Course, section, teacher, optional room, day, period, optional times and class kind.
3. **How are overlaps detected?** On the same day, the server resolves each slot interval and compares all pairs for a shared teacher, room or section.
4. **Do clashes block draft saving?** No. Draft saves persist and return clash warnings.
5. **Can a conflicted timetable be published?** Yes, after the sender supplies the explicit `publish_with_conflicts` confirmation. The route stores the clash list and flag.
6. **How does publication notify users?** It diffs against a prior version, maps changed courses/sections to teachers and enrolled students, commits, then attempts grouped in-app alerts.
7. **What does restore do?** It creates a new draft copied from a historical version; it does not make that old row current again.
8. **Are published versions immutable in current code?** Not through the shown save route: it checks permission but not draft status before replacing slots.
9. **Does the live read use the effective date?** The shown `/me` route selects the latest published ID without comparing the effective date.
10. **How does the timetable UI work?** The coordinator overview has a five-step setup wizard, followed by a separate weekly grid editor with dialogs. Most wizard settings are currently not sent into draft creation.

### ANSWERS

1. Client state can be stale or manipulated; the publish endpoint recalculates clashes from database rows before allowing publication.
2. Course and section are the grouping key; within that group, day, period label, room and teacher are treated as exact equality. Times and kind are omitted.
3. It deletes all target-day slots for the selected version, then copies the source day's slots onto the target day and commits (`timetable.py:1517–1549`).
4. No. This endpoint selects the latest published version by department and ID; it does not compare `effective_from` to the current date.
5. The UI compares period labels, while the server resolves explicit/configured times and checks actual interval overlap.

*Line references describe the local implementation reviewed for this lesson. No tests were run. Production version lifecycle, deployed access controls and notification delivery are NOT VERIFIED.*
