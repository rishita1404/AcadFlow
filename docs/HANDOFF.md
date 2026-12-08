# AcadFlow Handoff

## Branch & Status
- Branch: `feature/ux-overhaul` (local only, never push/pull/fetch)
- Latest changes:
  - Seeded & uploaded medical leave document viewing (`backend/app/api/v1/endpoints/leave.py`): `_enrich_leave_out` now exposes `document_url`/`document_name` for seeded `Medical document: <filename>` entries as well as disk-stored uploads, and `GET /leave/{leave_id}/document` serves a generated summary PDF when no uploaded file exists on disk.

## Verification
- `python -m py_compile app/api/v1/endpoints/leave.py`: passed.
- `npm run build`: succeeded.
