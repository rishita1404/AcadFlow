# Lesson 5 — Notices, audiences and deadlines

## A. Goal

After this lesson, you should be able to:

- Explain how a notice audience is previewed, re-resolved at send time and recorded for each recipient.
- Trace notices and in-app notifications through separate database writes.
- Describe read/seen/done tracking and the route from notice deadlines to a student task list.
- Identify limits in audience filters, date extraction and delivery claims by comparing the UI and code.

## B. Theory

A **notice** is a message row with fields such as title, body, urgency and sender. An **audience spec** is a set of filters (for example a course, section, attendance band or mentees) used to choose recipients. A **recipient snapshot** is the set of user IDs selected for one send, saved as rows so later inbox reads use the recipients chosen at that time rather than recalculating the filter. The code stores the submitted spec on the notice and separately stores its selected recipients.

Previewing is useful but not a reservation. The preview endpoint resolves the current database state; the create endpoint calls the resolver again when the sender publishes. Membership or risk data can change between those requests, so the actual send-time recipient rows are authoritative for the send.

A **notification** is a separate in-app alert row. The notice and recipient rows are committed first; alert creation is attempted afterward. This means a notice may persist even if creating its notification alerts fails. `seen_at`, `read_at` and `done_at` are separate timestamps on a notice-recipient row, although the read route sets both seen and read together. A deadline extracted from text is only a **candidate** until the sender chooses to include the supplied deadlines in the notice.

## C. Where it lives

- Compose UI, audience preview and date extraction: `frontend/src/pages/notices/ComposeNotice.jsx`
- Audience resolution, preview, create, recipient inbox and status routes: `backend/app/api/v1/endpoints/notices.py`
- Notice, recipient, deadline and saved-preset tables: `backend/app/models/notice.py`
- Rule-based date extraction: `backend/app/services/notice_extractor.py`
- In-app notification insert and de-duplication: `backend/app/services/notification_service.py`
- Student notice list and read/done controls: `frontend/src/pages/student/StudentNotices.jsx`
- Notice deadlines added to the task response: `backend/app/api/v1/endpoints/me.py`

## D. How it works

```mermaid
sequenceDiagram
    actor Staff
    participant UI as ComposeNotice.jsx
    participant API as notices.py
    participant Resolver as _resolve_targeted_audience
    participant DB as SQL database
    participant Notify as notification_service.py
    actor Student
    Staff->>UI: Enter message and audience filters
    UI->>API: POST /audience/preview (debounced)
    API->>Resolver: Resolve current matching users
    Resolver->>DB: Query roles, courses, mentees, risk, submissions
    API-->>UI: Count, sample, exclusions, summary
    Staff->>UI: Confirm and Send
    UI->>API: POST /notices with spec and optional deadlines
    API->>Resolver: Resolve again at send time
    API->>DB: Insert notice, recipient snapshot, deadlines, audit row; commit
    API->>Notify: Create deduplicated in-app alert for each recipient
    Notify->>DB: Insert alert rows; commit in a second transaction
    Student->>API: GET /notices/me
    API->>DB: Read notices joined by recipient snapshot
    Student->>API: POST /{id}/seen or /{id}/done
    API->>DB: Update that user's recipient timestamps
```

1. The composer builds a spec from its current UI fields. It sends a debounced preview after 400 ms; body changes separately trigger date extraction after 600 ms (`ComposeNotice.jsx:86–133, 135–165`).
2. The preview endpoint calls `_resolve_targeted_audience` and returns a count, a sample of up to 20 recipient IDs, excluded roll numbers, summary and broad-reach warning (`notices.py:457–524`).
3. On send, the UI checks title/body, preview count and broad-cohort confirmation, then sends a JSON-encoded spec and deadline array (`ComposeNotice.jsx:237–268`).
4. The server rejects a student sender, applies its daily notice limit, parses the spec, resolves the audience again and rejects an empty result (`notices.py:537–599`).
5. It inserts the notice and one `NoticeRecipientModel` row per unique user ID, optionally adds deadlines, writes an audit row and commits (`notices.py:601–653`). The recipient table's composite key is `(notice_id, user_id)` (`models/notice.py:28–37`).
6. After that commit, it tries to create one in-app alert per recipient. Errors are logged and swallowed so the notice endpoint can still return its notice result (`notices.py:655–672`).
7. The student inbox reads only notices whose IDs occur in that student's recipient rows. It reports read, seen and done from that row (`notices.py:771–822`). Clicking a notice invokes the seen/read route; Mark Done calls the done route (`StudentNotices.jsx:15–32, 80–91`; `notices.py:1138–1178`).
8. If the sender selected “add to deadlines,” those deadline rows can appear in the student's task response, matched through that student's recipient rows (`notices.py:626–638`; `me.py:1675–1719`).

### Audience scope in practice

`_resolve_targeted_audience` blocks student senders. It limits department and course choices for faculty/trainers/coordinators, and gates whole-department or institution-wide targeting to coordinators/admins (`notices.py:111–220`). Student filters include batch/programme, section, course enrollment, assigned mentees, semester, pending assignment and latest risk snapshot band (`notices.py:226–333`). Staff filters include role, department, course staff and selected duty (`notices.py:335–389`). Explicit roll numbers that are missing or outside the sender's scope are reported as excluded; recipients are keyed by user ID, so overlapping filters collapse to one row (`notices.py:391–419`).

## E. Line-by-line walkthrough

| Lines | Code | What it does | Why it matters |
|---|---|---|---|
| `ComposeNotice.jsx:112–133` | `buildCurrentSpec` | Converts UI state into fields like course, section, mentees, band and roll numbers. | This object is the filter contract shared with preview and send. |
| `notices.py:137–187` | Preset and audience-type handling | Expands named presets and restricts broad targeting by role and department. | Convenient UI labels still rely on server-side scope rules. |
| `notices.py:226–333` | Student query and filters | Applies student, enrollment, assignment and risk-snapshot filters. | Preview and send depend on current rows and risk data. |
| `notices.py:391–419` | Explicit roll handling | Resolves roll numbers, records exclusions and inserts IDs into the same map. | Overlap is deduplicated; out-of-scope targets are not silently included. |
| `notices.py:457–524` | `preview_audience` | Calls the resolver and returns counts, sample, excluded list and warning. | Preview informs the sender but does not freeze the list. |
| `ComposeNotice.jsx:237–268` | `handleSendNotice` | Checks inputs and sends the audience spec and optional deadline rows. | The server still makes the final selection. |
| `notices.py:590–623` | Re-resolve and recipient inserts | Resolves at publish time and records each selected user with reason and delivery timestamp. | This is the send's recipient snapshot. |
| `notices.py:626–668` | Deadlines, audit and alerts | Saves optional dates, commits notice data, then attempts alert inserts. | Alert creation is not in the same transaction as the notice commit. |
| `notification_service.py:48–71, 74–97` | De-duplication and in-app insert | Checks `dedup_key`, inserts an unread row and flushes it. | A repeated key is skipped; this function does not send email. |
| `notices.py:778–822` | `get_my_notices` | Uses recipient rows to build the inbox and exposes status flags. | Later audience changes do not recalculate this saved delivery list. |
| `notices.py:1138–1178` | Read/seen and done routes | Sets both read and seen timestamps; sets done separately. | “Done” is a user acknowledgement, not proof of completing an external task. |
| `me.py:1675–1719` | Deadline-to-task conversion | Adds notice deadline tasks for users with recipient rows. | The join is by notice membership; the task uses the notice's urgency and each recipient's done flag. |

## F. Design decisions

- Audience resolution is a shared function for preview and publication, which keeps the selection rules in one place. Re-running it at publish time favors current data over a possibly stale preview.
- Recipient rows store a reason and timestamps alongside the notice/user pair. The inbox can explain why a student received a message and track that recipient's acknowledgement.
- Optional notice deadlines use a separate table, so one notice can supply multiple date tasks without putting dates into the notice row itself.
- Notification de-duplication uses a notice/user key to avoid creating duplicate alerts for the same notice recipient.
- Broad audience sends can be confirmed in the UI and can return a warning above a configurable threshold (`notices.py:673–679`).

## G. Bugs, lessons and implementation gaps

- **Email is not implemented by this request path.** `NoticeCreate` accepts `send_email`, but a repository search found no other use of that field. The create route only calls `create_in_app_notification`. Do not claim notice emails are sent (`notices.py:75–85, 655–671`).
- **Notice alert type is normalized.** The route passes `notif_type="notice_new"`, but `create_in_app_notification` allows only `warning`, `reminder`, `alert`, `info` and `critical`; other values become `info` (`notices.py:659–667`; `notification_service.py:85–97`). The stored alert may therefore not retain the intended notice-specific kind.
- **Notice and alert commits are split.** Notice rows commit before the notification loop. A failure in that loop only logs a warning; no retry/outbox is visible in this path. The notice remains published without guaranteed alert rows (`notices.py:652–672`).
- **Date extraction is heuristic.** It recognizes month-name dates, ISO dates and relative weekdays/tomorrow. For a date without an explicit year it assumes the current year; ambiguous or invalid dates are not returned. Date candidates are deduplicated only by timestamp (`notice_extractor.py:44–152`).
- **The composer silently ignores extraction errors and accumulates candidates.** It swallows request failures and appends new unique timestamps to existing suggestions; editing the body later does not remove old suggestions automatically (`ComposeNotice.jsx:86–110`). A human should review candidates.
- **“Unread” uses seen state in the page.** The UI's unread filter checks `!n.seen`, while the API considers either `seen_at` or `read_at` as both read and seen. The terms are not independently actionable in this path (`StudentNotices.jsx:37–39`; `notices.py:814–816, 1152–1159`).
- **Deadline completion maps at notice level.** The task endpoint builds `done_map` by `notice_id`; if a notice has multiple deadlines, marking the notice done marks each generated task as submitted/done for that user (`me.py:1682–1716`). It is not per-deadline completion.
- **The task query excludes archived notices but does not visibly exclude withdrawn status in this block.** Whether another cleanup/status flow removes such rows is NOT VERIFIED (`me.py:1692–1716`).
- **Authorization caveat:** the notice endpoints shown use `get_current_user_optional` and default missing identity to user ID 1. This local behavior is not proof that unauthenticated access is possible in the deployed app; middleware/proxy/runtime enforcement is NOT VERIFIED (`notices.py:537–543, 771–776, 1140–1145`).

## H. Check yourself

1. Why can the preview count differ from the published recipient count?
2. What is stored in `notice_recipients`, and why is that called a snapshot?
3. If alert insertion fails after the first commit, what persists?
4. Does a detected date automatically create a student task?
5. What happens when the composer sends `notice_new` as the notification type?

## I. Practice

On paper or in a scratch branch, propose a design; do not implement or run it:

1. Add a notification outbox or retry record committed with the notice. Explain how it could recover alert delivery after a transient failure without duplicating alerts.
2. Make deadline completion per `NoticeDeadlineModel` row instead of per notice. Identify the schema/API/UI fields that would need to change.
3. Write boundary cases for a faculty member targeting another department, a roll number outside scope, and a student appearing through two filters. State which rows/counts should result from current code.
4. Propose how the composer should reconcile extracted date candidates when the notice body is edited, while preserving dates manually added by the sender.

## J. Viva Q&A

1. **What is an audience spec?** A set of filters describing the intended recipient group, such as course, section or assigned mentees.
2. **Why resolve the audience again at send time?** The preview can become stale; publication uses the current matching database rows and saves the chosen users.
3. **Where is the recipient snapshot stored?** In `notice_recipients`, one row per notice and user, with a composite key and reason/timestamps.
4. **Are notice and notification the same record?** No. The notice and recipient rows commit first; separate in-app alert rows are attempted afterward.
5. **Does `send_email=True` send an email?** Not in the inspected code path. The field is declared but unused, and no email dispatch was found for it.
6. **How does read tracking work?** Opening a notice calls the seen route, which sets both `seen_at` and `read_at` on that user's recipient row.
7. **What does Mark Done mean?** It sets `done_at` for the recipient's notice row. It is an acknowledgement and also marks all that notice's generated deadline tasks done in the current task mapping.
8. **Are extracted dates guaranteed correct?** No. A rule-based parser proposes candidates; the sender should verify them, and only selected deadlines are saved.
9. **How do notice deadlines reach a student task list?** The task endpoint finds deadlines for notices with recipient rows for that user and converts them to task items.
10. **What is one notification-kind mismatch?** The route passes `notice_new`, but the helper normalizes unknown kinds to `info`.

### ANSWERS

1. The underlying database can change between preview and publication; the resolver runs twice.
2. It stores the selected notice/user pair, reason, delivery timestamp and later read/seen/done timestamps. It records the send-time choice.
3. The notice, recipient snapshot, optional deadlines and audit row remain committed; alert creation may be partial or absent and is only logged.
4. No. Extraction only returns candidates; the sender must include deadlines by enabling `add_to_deadlines`.
5. The helper maps it to `info` because `notice_new` is outside its accepted kinds.

*Line references describe the local implementation reviewed for this lesson. No tests were run. Deployed authentication enforcement and delivery behavior are NOT VERIFIED.*
