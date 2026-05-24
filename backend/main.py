from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from models import SessionPayload, SessionResponse
from database import init_db, insert_session, get_baseline, upsert_baseline, get_sessions
from scoring import score_session, ewma_update, CALIBRATION_MIN

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
def startup():
    init_db()

@app.post("/api/sessions", response_model=SessionResponse)
def create_session(payload: SessionPayload):
    baseline = get_baseline()
    eligible_count_before = baseline["eligible_count"] if baseline else 0

    try:
        result = score_session(payload, baseline, eligible_count_before)
    except ValueError as e:
        raise HTTPException(status_code=500, detail=str(e))

    baseline_eligible = result["baseline_eligible"]
    eligible_count_after = eligible_count_before + (1 if baseline_eligible else 0)
    sessions_until_verdict = max(0, CALIBRATION_MIN - eligible_count_after)
    calibrating = eligible_count_after < CALIBRATION_MIN
    suspicious = payload.false_start_count >= 2

    session_data = {
        "reaction_ms": payload.reaction_ms,
        "aim_accuracy": payload.aim_accuracy,
        "decision_ms": payload.decision_ms,
        "decision_accuracy": payload.decision_accuracy,
        "false_start_count": payload.false_start_count,
        "suspicious": suspicious,
        "interrupted": payload.interrupted,
        "focus_lost": payload.focus_lost,
        "duration_seconds": payload.duration_seconds,
        "baseline_eligible": baseline_eligible,
        "exclusion_reason": result.get("exclusion_reason"),
        "verdict": result["verdict"],
    }
    session_id = insert_session(session_data)

    if baseline_eligible:
        if baseline is None:
            upsert_baseline(payload.reaction_ms, payload.aim_accuracy, payload.decision_ms, eligible_count_after)
        else:
            updated = ewma_update(baseline, payload)
            upsert_baseline(updated["reaction_ms"], updated["aim_accuracy"], updated["decision_ms"], eligible_count_after)

    return {
        "session_id": session_id,
        "verdict": result["verdict"],
        "per_test": result.get("per_test", []),
        "baseline_eligible": baseline_eligible,
        "exclusion_reason": result.get("exclusion_reason"),
        "eligible_count": eligible_count_after,
        "calibrating": calibrating,
        "sessions_until_verdict": sessions_until_verdict,
    }

@app.get("/api/sessions")
def list_sessions():
    return get_sessions()

@app.get("/api/baseline")
def read_baseline():
    baseline = get_baseline()
    if baseline is None:
        return {"reaction_ms": None, "aim_accuracy": None, "decision_ms": None,
                "eligible_count": 0, "calibrating": True, "sessions_until_verdict": CALIBRATION_MIN}
    count = baseline["eligible_count"]
    return {
        "reaction_ms": baseline["reaction_ms"],
        "aim_accuracy": baseline["aim_accuracy"],
        "decision_ms": baseline["decision_ms"],
        "eligible_count": count,
        "calibrating": count < CALIBRATION_MIN,
        "sessions_until_verdict": max(0, CALIBRATION_MIN - count),
    }
