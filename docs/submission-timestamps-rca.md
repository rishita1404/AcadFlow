# Submission Version History — Root Cause Analysis (RCA)

## 1. Where the "Date" column comes from
- **Table & column**: `submissions.submitted_at` defined in `backend/app/models/submission.py:37`:
  ```python
  submitted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
  ```
- There is no `created_at` or `updated_at` column on `SubmissionModel`.
- **Model default**: `submitted_at` has **no** `default` or `server_default` on the SQLAlchemy column (`backend/app/models/submission.py:37`). It relies on callers passing `submitted_at` explicitly.
- **API input schema**: `SubmissionCreate` (`backend/app/api/v1/endpoints/submissions.py:30-36`) does **not** include `submitted_at` (it only accepts `assignment_id`, `student_id`, `file_key`, `file_content`). The server sets `now = datetime.now(timezone.utc)` at `submissions.py:101` and assigns `submitted_at=now` at `submissions.py:142`.
- **SQLite timezone stripping on serialization**: When `SubmissionModel` is persisted to SQLite, `DateTime(timezone=True)` returns a naive `datetime` on read (e.g. `2026-12-01 11:52:13.930982` without `+00:00` or `Z`). `SubmissionOut` (`submissions.py:39-50`) serializes naive `datetime` objects without `Z`, causing browsers (`new Date(...)`) to interpret UTC timestamps as local time.

## 2. Why 70 rows share `2026-11-24T12:16:28.636700+00:00`
- In `backend/seed_clean_demo.py:15`, `NOW = datetime.now(timezone.utc)` is evaluated **once** at the start of `seed()` (run on `2026-11-25T12:16:28.636700+00:00`).
- In `backend/seed_clean_demo.py:346-351`:
  ```python
  if due_days <= 7:
      for s_idx, sid in enumerate(student_ids[:14]):
          cur.execute(
              "INSERT INTO submissions (assignment_id, student_id, version, status, submitted_at, dedupe_key) VALUES (?, ?, 1, 'on_time', ?, ?)",
              (asg_id, sid, (NOW - timedelta(days=1)).isoformat(), f"{asg_id}:{sid}:1"),
          )
  ```
- Across 5 assignments (`due_days <= 7`: `assignment_id` 1, 3, 5, 7, 9) × 14 students, all **70 rows** were inserted with the identical ISO string `(NOW - timedelta(days=1)).isoformat()` = `2026-11-24T12:16:28.636700+00:00`.

## 3. Why "Just now" appears and never changes
- In `frontend/src/pages/student/StudentAssignmentDetail.jsx:251`:
  ```jsx
  <td style={{ padding: '10px 12px', color: 'var(--text-muted)' }}>{s.submitted_at || 'Just now'}</td>
  ```
- `'Just now'` is a hardcoded fallback whenever `s.submitted_at` is `null`/`undefined` (for example, `missed` rows created by `backend/app/workers/missed_submission_worker.py:89-96` which have `submitted_at=None`).
- For non-null rows, `StudentAssignmentDetail.jsx:251` renders the raw `s.submitted_at` ISO string without formatting.
- Meanwhile, `StudentAssignmentDetail.jsx:40,148` uses `new Date().toISOString()` + `toLocaleString()` on the receipt card instead of `data.submitted_at` in `Asia/Kolkata`, and `frontend/src/pages/faculty/FacultyAssignments.jsx:337` uses `new Date(sub.submitted_at).toLocaleString()`.

## 4. Why 20 versions (`v20 (#29)`, `v7 (#42)`, `v6 (#77)`) and inconsistent ordering appear
1. **Cross-student leakage in `list_submissions` & `StudentAssignmentDetail`**:
   - `GET /api/v1/submissions` (`backend/app/api/v1/endpoints/submissions.py:53-68`) does not filter by `current_user["sub"]` when called by a student without `student_id`.
   - `StudentAssignmentDetail.jsx:24` calls `submissionApi.list({ assignment_id: assignmentId })` without `student_id`, so it receives **all students'** submissions for that assignment (e.g., 14 seeded `on_time` rows + 6 `missed` rows = 20 rows).
   - `StudentAssignmentDetail.jsx:250` ignores `s.version` and fabricates the version label from array index: `v{submissions.length - idx} (#{s.id})`.
2. **Ordering lacks a deterministic tie-breaker**:
   - `submissions.py:66` orders only by `SubmissionModel.submitted_at.desc()`. When multiple rows share `submitted_at` (or `NULL`), SQLite row order is arbitrary, scrambling `#ID`s (`#29`, `#42`, `#77`).
3. **Version computation & duplicate-submit gaps in `create_submission`**:
   - `submissions.py:117-123` computes `next_version = len(existing_submissions) + 1` instead of `MAX(version) + 1` inside a transaction, which can collide if rows are missing or requests race.
   - `submissions.py:77-158` has no duplicate-resubmission guard for identical double-clicks/retries within a short window.
   - `StudentAssignmentDetail.jsx:30-33` sends `{ assignment_id, content }` instead of `file_content`, so `file_hash` is not computed on text submissions.
