import pytest
from database import init_db, insert_session, get_baseline, upsert_baseline, get_sessions

def test_init_creates_tables(tmp_db):
    import sqlite3
    conn = sqlite3.connect(tmp_db)
    tables = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()}
    assert "sessions" in tables
    assert "baseline" in tables
    conn.close()

def test_get_baseline_returns_none_when_empty(tmp_db):
    assert get_baseline() is None

def test_insert_session_returns_int_id(tmp_db):
    data = {
        "reaction_ms": 200.0, "aim_accuracy": 0.85, "decision_ms": 310.0,
        "decision_accuracy": 0.9, "false_start_count": 0, "suspicious": False,
        "interrupted": False, "focus_lost": False, "duration_seconds": 55,
        "baseline_eligible": True, "exclusion_reason": None, "verdict": "calibrating",
    }
    session_id = insert_session(data)
    assert isinstance(session_id, int)
    assert session_id > 0

def test_upsert_baseline_creates_then_updates(tmp_db):
    upsert_baseline(200.0, 0.85, 310.0, 1)
    b = get_baseline()
    assert b["reaction_ms"] == pytest.approx(200.0)
    assert b["eligible_count"] == 1

    upsert_baseline(195.0, 0.88, 305.0, 2)
    b = get_baseline()
    assert b["reaction_ms"] == pytest.approx(195.0)
    assert b["eligible_count"] == 2

def test_get_sessions_returns_newest_first(tmp_db):
    data = lambda v: {
        "reaction_ms": 200.0, "aim_accuracy": 0.85, "decision_ms": 310.0,
        "decision_accuracy": 0.9, "false_start_count": 0, "suspicious": False,
        "interrupted": False, "focus_lost": False, "duration_seconds": 55,
        "baseline_eligible": True, "exclusion_reason": None, "verdict": v,
    }
    insert_session(data("calibrating"))
    insert_session(data("green"))
    sessions = get_sessions()
    assert sessions[0]["verdict"] == "green"
    assert sessions[1]["verdict"] == "calibrating"
