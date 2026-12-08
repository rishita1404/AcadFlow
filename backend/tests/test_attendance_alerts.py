"""Tests verifying that ONLY buffer < 0 produces unrecoverable warnings/notifications.

Covers CS501 (34/50, 60 planned, buffer=-1), CS503 (8/12, 50 planned, buffer=8),
and CS505 (11/15, 40 planned, buffer=6).
"""

from unittest.mock import MagicMock, patch

from app.services.buffer import compute_attendance_buffer
from app.services.notification_service import notify_attendance_buffer


def test_cs501_cs503_cs505_buffer_and_recoverability():
    cs501 = compute_attendance_buffer(attended=34, held=50, total_classes=60)
    assert cs501["buffer"] == -1
    assert cs501["remaining"] == 10
    assert cs501["still_need"] == 11
    assert cs501["attendance_pct"] == 68.0
    assert "Not recoverable" in cs501["status_message"]

    cs503 = compute_attendance_buffer(attended=8, held=12, total_classes=50)
    assert cs503["buffer"] == 8
    assert cs503["remaining"] == 38
    assert cs503["still_need"] == 30
    assert cs503["attendance_pct"] == 66.7
    assert "Not recoverable" not in cs503["status_message"]

    cs505 = compute_attendance_buffer(attended=11, held=15, total_classes=40)
    assert cs505["buffer"] == 6
    assert cs505["remaining"] == 25
    assert cs505["still_need"] == 19
    assert cs505["attendance_pct"] == 73.3
    assert "Not recoverable" not in cs505["status_message"]


def test_exactly_75_and_no_classes_remaining():
    exact = compute_attendance_buffer(attended=15, held=20, total_classes=40)
    assert exact["attendance_pct"] == 75.0
    assert exact["buffer"] == 5

    done = compute_attendance_buffer(attended=30, held=40, total_classes=40)
    assert done["remaining"] == 0
    assert done["buffer"] == 0

    none_held = compute_attendance_buffer(attended=0, held=0, total_classes=40)
    assert none_held["insufficient_data"] is True


def test_notify_attendance_buffer_alerts():
    db = MagicMock()
    with patch("app.services.notification_service._upsert_notification") as upsert:
        notify_attendance_buffer(db, 1, 101, "CS501", buffer=-1, attendance_pct=68.0)
        cs501_call = upsert.call_args.kwargs
        assert cs501_call["kind"] == "critical"
        assert "Can't reach 75%" in cs501_call["title"]
        assert "Can't reach 75% this semester" in cs501_call["message"]

        upsert.reset_mock()
        notify_attendance_buffer(db, 1, 103, "CS503", buffer=8, attendance_pct=66.7)
        cs503_call = upsert.call_args.kwargs
        assert cs503_call["kind"] == "warning"
        assert "Below 75% (recoverable)" in cs503_call["title"]
        assert "Can't reach" not in cs503_call["title"]

        upsert.reset_mock()
        notify_attendance_buffer(db, 1, 105, "CS505", buffer=6, attendance_pct=73.3)
        cs505_call = upsert.call_args.kwargs
        assert cs505_call["kind"] == "warning"
        assert "Below 75% (recoverable)" in cs505_call["title"]
        assert "Can't reach" not in cs505_call["title"]
