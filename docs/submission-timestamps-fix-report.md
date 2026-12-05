# Submission Timestamps Data Fix Report

## Backup & Rollback
- **Backup file**: `/Users/himanshi/AcadFlow/acadflow.db.bak.20261201` (5.2 MB, created via SQLite `.backup` before any data modification).
- **Rollback instruction**:
  ```bash
  cp /Users/himanshi/AcadFlow/acadflow.db.bak.20261201 backend/acadflow.db
  ```
  (Stop the backend process before replacing `backend/acadflow.db` and remove any stale `-wal`/`-shm` files if present.)

## Script & Execution
- **Script**: `scripts/fix_submission_timestamps.py`
- **Dry-run**: `python3 scripts/fix_submission_timestamps.py --dry-run`
- **Apply**: `python3 scripts/fix_submission_timestamps.py --apply --unrecoverable null`

## Results Summary
- **Total rows inspected**: 85
- **Target rows found** (bogus shared timestamp `2026-11-24T12:16:28.636700+00:00` from `backend/seed_clean_demo.py`): **70** (`id` 1–70 across `assignment_id` 1, 3, 5, 7, 9 and `student_id` 4–17)
- **Recovered from `audit_log` (SQLite / MongoDB)**: **0**
- **Recovered from `file_mtime` (`file_key` on disk)**: **0**
- **Recovered from other timestamp columns**: **0**
- **Unrecoverable (set to `NULL`, UI displays `"Time not recorded"`)**: **70**
- **Real submissions preserved untouched**: **3** (`id` 83, 84, 85 for `assignment_id=2, student_id=4`, versions 1–3)
- **Missed rows preserved untouched**: **12** (`submitted_at=NULL`)
- **Versions recomputed**: All `(assignment_id, student_id)` groups recomputed in `(submitted_at IS NULL) ASC, submitted_at ASC, id ASC` order; unique constraint `(assignment_id, student_id, version)` verified. No submission rows were deleted.

## Sample Before / After
| ID | Assignment | Student | Version | Old `submitted_at` | New `submitted_at` | Source |
|---:|---:|---:|---:|---|---|---|
| 1–14 | 1 | 4–17 | 1 | `2026-11-24T12:16:28.636700+00:00` | `NULL` | unrecoverable (seed) |
| 15–28 | 3 | 4–17 | 1 | `2026-11-24T12:16:28.636700+00:00` | `NULL` | unrecoverable (seed) |
| 29–42 | 5 | 4–17 | 1 | `2026-11-24T12:16:28.636700+00:00` | `NULL` | unrecoverable (seed) |
| 43–56 | 7 | 4–17 | 1 | `2026-11-24T12:16:28.636700+00:00` | `NULL` | unrecoverable (seed) |
| 57–70 | 9 | 4–17 | 1 | `2026-11-24T12:16:28.636700+00:00` | `NULL` | unrecoverable (seed) |
| 83–85 | 2 | 4 | 1–3 | `2026-12-01 11:52:03..13` | preserved | real submission |
