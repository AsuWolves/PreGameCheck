# backend/scoring.py
ALPHA = 0.25
CALIBRATION_MIN = 3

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

def is_extreme_outlier(payload, baseline: dict | None) -> bool:
    if baseline is None:
        return False
    if payload.reaction_ms > baseline["reaction_ms"] * 3:
        return True
    if payload.decision_ms > baseline["decision_ms"] * 3:
        return True
    aim_bl = baseline["aim_accuracy"]
    if aim_bl > 0 and payload.aim_accuracy < aim_bl * 0.5:
        return True
    return False

def ewma_update(baseline: dict, payload) -> dict:
    a = ALPHA
    return {
        "reaction_ms": a * payload.reaction_ms + (1 - a) * baseline["reaction_ms"],
        "aim_accuracy": a * payload.aim_accuracy + (1 - a) * baseline["aim_accuracy"],
        "decision_ms": a * payload.decision_ms + (1 - a) * baseline["decision_ms"],
    }

def score_session(payload, baseline: dict | None, eligible_count: int) -> dict:
    # Step 2: invalid early exit
    if payload.interrupted or payload.focus_lost:
        reason = "interrupted" if payload.interrupted else "focus_lost"
        return {"verdict": "invalid", "per_test": [], "baseline_eligible": False, "exclusion_reason": reason}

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
    outlier = is_extreme_outlier(payload, baseline)
    baseline_eligible = not outlier
    exclusion_reason = "extreme_outlier" if outlier else None

    # Reaction: higher ms = worse → positive delta = worse
    r_delta = _delta(payload.reaction_ms, baseline["reaction_ms"])
    r_status = _threshold_status(r_delta, 0.15, 0.30)

    # Aim: lower accuracy = worse → negate delta for threshold check
    a_delta = _delta(payload.aim_accuracy, baseline["aim_accuracy"])  # negative when worse
    a_status = _threshold_status(-a_delta, 0.10, 0.20)

    # Decision: higher ms = worse → positive delta = worse
    d_delta = _delta(payload.decision_ms, baseline["decision_ms"])
    d_status = _threshold_status(d_delta, 0.15, 0.30)
    # Accuracy cap
    if payload.decision_accuracy < 0.6:
        d_status = "red"
    elif payload.decision_accuracy < 0.8 and d_status == "green":
        d_status = "yellow"

    # Weakest-link
    statuses = [r_status, a_status, d_status]
    if "red" in statuses:
        overall = "red"
    elif "yellow" in statuses:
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
