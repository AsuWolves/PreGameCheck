import pytest
from fastapi.testclient import TestClient

@pytest.fixture
def client(tmp_db):
    from main import app
    with TestClient(app) as c:
        yield c

VALID_PAYLOAD = {
    "reaction_ms": 191.0, "aim_accuracy": 0.89, "decision_ms": 312.0,
    "decision_accuracy": 0.9, "false_start_count": 0,
    "interrupted": False, "focus_lost": False, "duration_seconds": 58,
}

def test_post_session_invalid_payload_returns_422(client):
    bad = {**VALID_PAYLOAD, "reaction_ms": -1}
    r = client.post("/api/sessions", json=bad)
    assert r.status_code == 422

def test_first_session_returns_calibrating(client):
    r = client.post("/api/sessions", json=VALID_PAYLOAD)
    assert r.status_code == 200
    data = r.json()
    assert data["verdict"] == "calibrating"
    assert data["sessions_until_verdict"] == 2
    assert data["calibrating"] is True
    assert isinstance(data["session_id"], int)

def test_third_session_sessions_until_verdict_is_0(client):
    for _ in range(3):
        r = client.post("/api/sessions", json=VALID_PAYLOAD)
    data = r.json()
    assert data["verdict"] == "calibrating"
    assert data["sessions_until_verdict"] == 0

def test_fourth_session_returns_real_verdict(client):
    for _ in range(4):
        r = client.post("/api/sessions", json=VALID_PAYLOAD)
    data = r.json()
    assert data["verdict"] in ("green", "yellow", "red")
    assert data["calibrating"] is False

def test_invalid_session_not_counted_toward_baseline(client):
    # 2 valid sessions, then 1 interrupted
    for _ in range(2):
        client.post("/api/sessions", json=VALID_PAYLOAD)
    r = client.post("/api/sessions", json={**VALID_PAYLOAD, "interrupted": True})
    data = r.json()
    assert data["verdict"] == "invalid"
    assert data["sessions_until_verdict"] == 1  # still needs 1 more

def test_get_sessions_returns_list(client):
    client.post("/api/sessions", json=VALID_PAYLOAD)
    r = client.get("/api/sessions")
    assert r.status_code == 200
    sessions = r.json()
    assert len(sessions) == 1
    assert "verdict" in sessions[0]
    assert "reaction_ms" in sessions[0]

def test_get_baseline_empty(client):
    r = client.get("/api/baseline")
    assert r.status_code == 200
    data = r.json()
    assert data["calibrating"] is True
    assert data["sessions_until_verdict"] == 3

def test_get_baseline_after_sessions(client):
    client.post("/api/sessions", json=VALID_PAYLOAD)
    r = client.get("/api/baseline")
    data = r.json()
    assert data["eligible_count"] == 1
    assert data["reaction_ms"] == pytest.approx(191.0)
