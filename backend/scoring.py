# backend/scoring.py
ALPHA = 0.25
CALIBRATION_MIN = 1

def _delta(current, baseline):
    """(current - baseline) / baseline. Positive = higher than baseline."""
    if baseline == 0:
        return 0.0
    return (current - baseline) / baseline

def _threshold_status(delta, yellow_threshold, red_threshold):
    if delta >= red_threshold:
        return "red"
    if delta >= yellow_threshold:
        return "yellow"
    return "green"


def ewma_update(baseline: dict, payload) -> dict:
    a = ALPHA
    return {
        "reaction_ms": a * payload.reaction_ms + (1 - a) * baseline["reaction_ms"],
        "aim_accuracy": a * payload.aim_accuracy + (1 - a) * baseline["aim_accuracy"],
        "decision_ms": a * payload.decision_ms + (1 - a) * baseline["decision_ms"],
    }

def score_session(payload, baseline: dict | None, eligible_count: int) -> dict:
    # Step 2: invalid early exit
    if payload.interrupted:
        return {"verdict": "invalid", "per_test": [], "baseline_eligible": False, "exclusion_reason": "interrupted"}

    # Step 4: calibrating
    if eligible_count < CALIBRATION_MIN:
        per_test = [
            {"test": "reaction", "score": payload.reaction_ms, "baseline": None, "delta_pct": None, "status": "calibrating"},
            {"test": "aim",      "score": payload.aim_accuracy, "baseline": None, "delta_pct": None, "status": "calibrating"},
            {"test": "decision", "score": payload.decision_ms,  "baseline": None, "delta_pct": None, "status": "calibrating"},
        ]
        return {"verdict": "calibrating", "per_test": per_test, "baseline_eligible": True, "exclusion_reason": None}

    # Step 5: verdict mode
    if baseline is None:
        raise ValueError("baseline must not be None when eligible_count >= CALIBRATION_MIN")
    baseline_eligible = True
    exclusion_reason = None

    # Reaction: higher ms = worse → positive delta = worse
    r_delta = _delta(payload.reaction_ms, baseline["reaction_ms"])
    r_status = _threshold_status(r_delta, 0.15, 0.30)

    # Aim: higher avg_ms = slower = worse → positive delta = worse (same as reaction/decision)
    a_delta = _delta(payload.aim_accuracy, baseline["aim_accuracy"])
    a_status = _threshold_status(a_delta, 0.15, 0.30)

    # Decision: higher ms = worse → positive delta = worse
    d_delta = _delta(payload.decision_ms, baseline["decision_ms"])
    d_status = _threshold_status(d_delta, 0.15, 0.30)

    # Point-based verdict: green=0, yellow=1, red=2
    POINTS = {"green": 0, "yellow": 1, "red": 2}
    total = POINTS[r_status] + POINTS[a_status] + POINTS[d_status]
    if total >= 4:
        overall = "red"
    elif total >= 2:
        overall = "yellow"
    else:
        overall = "green"

    per_test = [
        {"test": "reaction", "score": payload.reaction_ms, "baseline": baseline["reaction_ms"],
         "delta_pct": round(r_delta, 4), "status": r_status},
        {"test": "aim",      "score": payload.aim_accuracy, "baseline": baseline["aim_accuracy"],
         "delta_pct": round(a_delta, 4), "status": a_status},
        {"test": "decision", "score": payload.decision_ms,  "baseline": baseline["decision_ms"],
         "delta_pct": round(d_delta, 4), "status": d_status},
    ]

    return {"verdict": overall, "per_test": per_test, "baseline_eligible": baseline_eligible, "exclusion_reason": exclusion_reason}
