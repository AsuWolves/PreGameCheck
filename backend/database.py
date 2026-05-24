import sqlite3
from contextlib import contextmanager
from pathlib import Path

DB_PATH = Path(__file__).parent / "pregamecheck.db"

SCHEMA = """
CREATE TABLE IF NOT EXISTS sessions (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    timestamp         DATETIME DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    reaction_ms       REAL,
    aim_accuracy      REAL,
    decision_ms       REAL,
    decision_accuracy REAL,
    false_start_count INTEGER DEFAULT 0,
    suspicious        BOOLEAN DEFAULT FALSE,
    interrupted       BOOLEAN DEFAULT FALSE,
    focus_lost        BOOLEAN DEFAULT FALSE,
    duration_seconds  INTEGER,
    baseline_eligible BOOLEAN,
    exclusion_reason  TEXT,
    verdict           TEXT
);
CREATE TABLE IF NOT EXISTS baseline (
    id             INTEGER PRIMARY KEY CHECK (id = 1),
    reaction_ms    REAL,
    aim_accuracy   REAL,
    decision_ms    REAL,
    eligible_count INTEGER DEFAULT 0,
    updated_at     DATETIME
);
"""

def init_db():
    with get_conn() as conn:
        conn.executescript(SCHEMA)

@contextmanager
def get_conn():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()

def insert_session(data: dict) -> int:
    with get_conn() as conn:
        cursor = conn.execute(
            """INSERT INTO sessions
               (reaction_ms, aim_accuracy, decision_ms, decision_accuracy,
                false_start_count, suspicious, interrupted, focus_lost, duration_seconds,
                baseline_eligible, exclusion_reason, verdict)
               VALUES (:reaction_ms, :aim_accuracy, :decision_ms, :decision_accuracy,
                :false_start_count, :suspicious, :interrupted, :focus_lost, :duration_seconds,
                :baseline_eligible, :exclusion_reason, :verdict)""",
            data,
        )
        return cursor.lastrowid

def get_baseline() -> dict | None:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM baseline WHERE id = 1").fetchone()
        return dict(row) if row else None

def upsert_baseline(reaction_ms: float, aim_accuracy: float, decision_ms: float, eligible_count: int):
    with get_conn() as conn:
        conn.execute(
            """INSERT INTO baseline (id, reaction_ms, aim_accuracy, decision_ms, eligible_count, updated_at)
               VALUES (1, ?, ?, ?, ?, (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')))
               ON CONFLICT(id) DO UPDATE SET
                   reaction_ms = excluded.reaction_ms,
                   aim_accuracy = excluded.aim_accuracy,
                   decision_ms = excluded.decision_ms,
                   eligible_count = excluded.eligible_count,
                   updated_at = (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))""",
            (reaction_ms, aim_accuracy, decision_ms, eligible_count),
        )

def get_sessions() -> list[dict]:
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM sessions ORDER BY timestamp DESC, id DESC").fetchall()
        return [dict(row) for row in rows]
