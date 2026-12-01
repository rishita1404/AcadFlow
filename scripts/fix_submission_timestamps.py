#!/usr/bin/env python3
"""
Fix bogus/duplicate submission timestamps and recompute per-(assignment, student) versions.

Defaults to --dry-run (no database writes). Pass --apply to execute changes.

Usage:
  python3 scripts/fix_submission_timestamps.py --dry-run
  python3 scripts/fix_submission_timestamps.py --apply --unrecoverable null
"""

from __future__ import annotations

import argparse
import os
import sqlite3
import sys
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DB = REPO_ROOT / "backend" / "acadflow.db"
BOGUS_PREFIX = "2026-11-24T12:16:28.636700"


def _check_mongo_audit(submission_id: int) -> Optional[str]:
    """Attempt to recover timestamp from MongoDB audit_logs if pymongo is configured."""
    mongo_uri = os.environ.get("MONGODB_URI") or os.environ.get("MONGO_URL")
    if not mongo_uri:
        return None
    try:
        from pymongo import MongoClient  # type: ignore

        client = MongoClient(mongo_uri, serverSelectionTimeoutMS=1000)
        db = client.get_default_database()
        doc = db["audit_logs"].find_one(
            {"entity": "submissions", "entity_id": str(submission_id)},
            sort=[("created_at", 1)],
        )
        if doc and doc.get("created_at"):
            val = doc["created_at"]
            if isinstance(val, datetime):
                if val.tzinfo is None:
                    val = val.replace(tzinfo=timezone.utc)
                return val.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
            return str(val)
    except Exception:
        return None
    return None


def _check_sqlite_audit(conn: sqlite3.Connection, submission_id: int) -> Optional[str]:
    try:
        row = conn.execute(
            "SELECT created_at FROM audit_log WHERE entity = 'submissions' AND entity_id = ? ORDER BY created_at ASC LIMIT 1",
            (str(submission_id),),
        ).fetchone()
        if row and row[0]:
            return str(row[0])
    except Exception:
        pass
    return None


def _check_file_mtime(file_key: Optional[str]) -> Optional[str]:
    if not file_key:
        return None
    candidates = [
        REPO_ROOT / file_key,
        REPO_ROOT / "backend" / file_key,
        REPO_ROOT / "backend" / "uploads" / file_key,
    ]
    for path in candidates:
        if path.is_file():
            mtime = datetime.fromtimestamp(path.stat().st_mtime, tz=timezone.utc)
            return mtime.isoformat().replace("+00:00", "Z")
    return None


def find_target_rows(conn: sqlite3.Connection) -> List[Dict[str, Any]]:
    rows = conn.execute(
        "SELECT id, assignment_id, student_id, version, status, submitted_at, file_key, file_hash, dedupe_key "
        "FROM submissions ORDER BY assignment_id, student_id, id"
    ).fetchall()

    # Group by (assignment_id, student_id, submitted_at) to catch duplicate timestamps per student+assignment
    dup_groups: Dict[Tuple[int, int, str], List[int]] = defaultdict(list)
    for r in rows:
        sid, aid, stid, _, _, sub_at, *_ = r
        if sub_at is not None:
            dup_groups[(aid, stid, str(sub_at))].append(sid)

    targets: List[Dict[str, Any]] = []
    for r in rows:
        sid, aid, stid, ver, status, sub_at, file_key, file_hash, dedupe_key = r
        sub_at_str = str(sub_at) if sub_at is not None else None
        is_bogus = sub_at_str is not None and sub_at_str.startswith(BOGUS_PREFIX)
        is_dup = sub_at_str is not None and len(dup_groups[(aid, stid, sub_at_str)]) > 1
        if is_bogus or is_dup:
            targets.append(
                {
                    "id": sid,
                    "assignment_id": aid,
                    "student_id": stid,
                    "version": ver,
                    "status": status,
                    "old_submitted_at": sub_at_str,
                    "file_key": file_key,
                    "reason": "bogus_seed_timestamp" if is_bogus else "duplicate_timestamp_same_student_assignment",
                }
            )
    return targets


def main() -> int:
    parser = argparse.ArgumentParser(description="Fix bogus/duplicate submission timestamps.")
    parser.add_argument("--db", default=str(DEFAULT_DB), help="Path to SQLite DB")
    parser.add_argument("--dry-run", action="store_true", default=True, help="Preview changes only (default)")
    parser.add_argument("--apply", action="store_true", help="Apply changes to the database")
    parser.add_argument(
        "--unrecoverable",
        choices=["null"],
        default="null",
        help="How to handle rows with no recoverable real timestamp (default: null)",
    )
    args = parser.parse_args()

    dry_run = not args.apply
    db_path = Path(args.db)
    if not db_path.exists():
        print(f"ERROR: Database not found at {db_path}", file=sys.stderr)
        return 1

    conn = sqlite3.connect(str(db_path))
    targets = find_target_rows(conn)

    counts = {"audit_log": 0, "file_mtime": 0, "other_column": 0, "unrecoverable": 0}
    plan: List[Dict[str, Any]] = []

    for row in targets:
        recovered = _check_sqlite_audit(conn, row["id"]) or _check_mongo_audit(row["id"])
        source = "audit_log" if recovered else None
        if not recovered:
            recovered = _check_file_mtime(row["file_key"])
            source = "file_mtime" if recovered else None
        if not recovered:
            source = "unrecoverable"
            counts["unrecoverable"] += 1
        else:
            counts[source] += 1

        new_val = recovered if recovered is not None else None
        plan.append({**row, "new_submitted_at": new_val, "source": source})

    mode_label = "DRY-RUN" if dry_run else "APPLY"
    print(f"=== Submission Timestamp Fix ({mode_label}) ===")
    print(f"Database: {db_path}")
    print(f"Target rows found: {len(plan)}")
    print(f"  Recovered from audit_log:    {counts['audit_log']}")
    print(f"  Recovered from file_mtime:   {counts['file_mtime']}")
    print(f"  Recovered from other column: {counts['other_column']}")
    print(f"  Unrecoverable (-> NULL):     {counts['unrecoverable']}")
    print("")
    for item in plan[:20]:
        print(
            f"  id={item['id']:>3} (asgn={item['assignment_id']}, stu={item['student_id']}, v={item['version']}): "
            f"{item['old_submitted_at']} -> {item['new_submitted_at']} [{item['source']}]"
        )
    if len(plan) > 20:
        print(f"  ... and {len(plan) - 20} more rows.")

    if not dry_run and plan:
        cur = conn.cursor()
        for item in plan:
            cur.execute(
                "UPDATE submissions SET submitted_at = ? WHERE id = ?",
                (item["new_submitted_at"], item["id"]),
            )
        # Recompute version numbers per (assignment_id, student_id) ordered by submitted_at ASC (NULLs first), id ASC
        pairs = cur.execute("SELECT DISTINCT assignment_id, student_id FROM submissions").fetchall()
        for aid, stid in pairs:
            group = cur.execute(
                "SELECT id FROM submissions WHERE assignment_id = ? AND student_id = ? "
                "ORDER BY (submitted_at IS NULL) ASC, submitted_at ASC, id ASC",
                (aid, stid),
            ).fetchall()
            # Two-phase update to avoid unique constraint collision on (assignment_id, student_id, version)
            for idx, (sub_id,) in enumerate(group, start=1):
                cur.execute(
                    "UPDATE submissions SET version = ?, dedupe_key = ? WHERE id = ?",
                    (-idx, f"tmp:{aid}:{stid}:{idx}", sub_id),
                )
            for idx, (sub_id,) in enumerate(group, start=1):
                cur.execute(
                    "UPDATE submissions SET version = ?, dedupe_key = ? WHERE id = ?",
                    (idx, f"{aid}:{stid}:{idx}", sub_id),
                )
        conn.commit()
        print("\nChanges applied and versions recomputed.")
    elif dry_run:
        print("\nDry-run complete. No rows were modified. Re-run with --apply to commit.")

    conn.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
