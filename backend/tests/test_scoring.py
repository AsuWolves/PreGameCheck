# backend/tests/test_scoring.py
import pytest
from unittest.mock import MagicMock
from scoring import score_session, ewma_update, is_extreme_outlier

def make_payload(**kwargs):
    defaults = dict(
        reaction_ms=191.0, aim_accuracy=0.89, decision_ms=312.0,
        decision_accuracy=0.9, false_start_count=0,
        interrupted=False, focus_lost=False, duration_seconds=58,
    )
    defaults.update(kwargs)
    p = MagicMock()
    for k, v in defaults.items():
        setattr(p, k, v)
    return p

BASELINE = {"reaction_ms": 185.0, "aim_accuracy": 0.90, "decision_ms": 318.0}

# --- Invalid session ---

def test_interrupted_returns_invalid():
    result = score_session(make_payload(interrupted=True), BASELINE, 5)
    assert result["verdict"] == "invalid"
    assert result["per_test"] == []
    assert result["baseline_eligible"] is False
    assert result["exclusion_reason"] == "interrupted"

def test_focus_lost_returns_invalid():
    result = score_session(make_payload(focus_lost=True), BASELINE, 5)
    assert result["verdict"] == "invalid"
    assert result["exclusion_reason"] == "focus_lost"

# --- Calibrating ---

def test_calibrating_when_eligible_count_0():
    result = score_session(make_payload(), None, 0)
    assert result["verdict"] == "calibrating"
    assert result["baseline_eligible"] is True
    assert len(result["per_test"]) == 3
    assert all(t["status"] == "calibrating" for t in result["per_test"])
    assert all(t["baseline"] is None for t in result["per_test"])

def test_calibrating_when_eligible_count_2():
    result = score_session(make_payload(), BASELINE, 2)
    assert result["verdict"] == "calibrating"

def test_calibrating_per_test_has_raw_scores():
    result = score_session(make_payload(reaction_ms=200.0), None, 1)
    reaction = next(t for t in result["per_test"] if t["test"] == "reaction")
    assert reaction["score"] == 200.0

# --- Verdict mode ---

def test_green_verdict_all_within_threshold():
    # reaction: +3% (< 15%), aim: -1% (< 10%), decision: -2% (< 15%) → all green
    result = score_session(make_payload(reaction_ms=191.0, aim_accuracy=0.891, decision_ms=312.0), BASELINE, 3)
    assert result["verdict"] == "green"
    assert result["baseline_eligible"] is True

def test_yellow_verdict_reaction_16_percent_slower():
    # 185 * 1.16 = 214.6
    result = score_session(make_payload(reaction_ms=215.0), BASELINE, 3)
    assert result["verdict"] == "yellow"

def test_red_verdict_reaction_31_percent_slower():
    # 185 * 1.31 = 242.35
    result = score_session(make_payload(reaction_ms=243.0), BASELINE, 3)
    assert result["verdict"] == "red"

def test_red_verdict_aim_21_percent_drop():
    # 0.90 * 0.79 = 0.711, so aim_accuracy=0.71 → 21% relative drop
    result = score_session(make_payload(aim_accuracy=0.71), BASELINE, 3)
    assert result["verdict"] == "red"

def test_weakest_link_one_red_overrides():
    # aim drops 21% → red, others green → overall red
    result = score_session(make_payload(aim_accuracy=0.71), BASELINE, 3)
    assert result["verdict"] == "red"
    aim = next(t for t in result["per_test"] if t["test"] == "aim")
    assert aim["status"] == "red"
    reaction = next(t for t in result["per_test"] if t["test"] == "reaction")
    assert reaction["status"] == "green"

# --- Extreme outlier ---

def test_extreme_outlier_reaction_excluded_from_baseline_but_gets_verdict():
    # 185 * 3.1 = 573.5 → outlier
    result = score_session(make_payload(reaction_ms=574.0), BASELINE, 3)
    assert result["verdict"] == "red"
    assert result["baseline_eligible"] is False
    assert result["exclusion_reason"] == "extreme_outlier"

def test_extreme_outlier_aim_excluded():
    # 0.90 * 0.49 = 0.441 → outlier (< 0.5 * baseline)
    result = score_session(make_payload(aim_accuracy=0.44), BASELINE, 3)
    assert result["baseline_eligible"] is False

def test_is_extreme_outlier_false_when_no_baseline():
    p = make_payload(reaction_ms=999.0)
    assert is_extreme_outlier(p, None) is False

# --- Decision accuracy cap ---

def test_decision_accuracy_below_0_8_cannot_be_green():
    # decision time within threshold → would be green, but accuracy 0.75 floors to yellow
    result = score_session(make_payload(decision_ms=312.0, decision_accuracy=0.75), BASELINE, 3)
    d = next(t for t in result["per_test"] if t["test"] == "decision")
    assert d["status"] != "green"
    assert d["status"] == "yellow"

def test_decision_accuracy_below_0_6_is_red():
    result = score_session(make_payload(decision_ms=312.0, decision_accuracy=0.5), BASELINE, 3)
    d = next(t for t in result["per_test"] if t["test"] == "decision")
    assert d["status"] == "red"

# --- EWMA update ---

def test_ewma_update():
    baseline = {"reaction_ms": 200.0, "aim_accuracy": 0.90, "decision_ms": 300.0}
    payload = make_payload(reaction_ms=180.0, aim_accuracy=0.95, decision_ms=280.0)
    result = ewma_update(baseline, payload)
    assert result["reaction_ms"] == pytest.approx(0.25 * 180.0 + 0.75 * 200.0)  # 195.0
    assert result["aim_accuracy"] == pytest.approx(0.25 * 0.95 + 0.75 * 0.90)   # 0.9125
    assert result["decision_ms"] == pytest.approx(0.25 * 280.0 + 0.75 * 300.0)  # 295.0

# --- delta_pct sign convention ---

def test_aim_delta_pct_is_negative_when_worse():
    # aim_accuracy drops from 0.90 to 0.79 → delta_pct should be negative
    result = score_session(make_payload(aim_accuracy=0.79), BASELINE, 3)
    aim = next(t for t in result["per_test"] if t["test"] == "aim")
    assert aim["delta_pct"] < 0  # worse aim = negative delta in response

def test_reaction_delta_pct_is_positive_when_slower():
    result = score_session(make_payload(reaction_ms=215.0), BASELINE, 3)
    r = next(t for t in result["per_test"] if t["test"] == "reaction")
    assert r["delta_pct"] > 0  # slower = positive delta in response

def test_transition_boundary_at_calibration_min():
    # eligible_count == 3 triggers verdict mode (not calibrating)
    result = score_session(make_payload(reaction_ms=191.0, aim_accuracy=0.891, decision_ms=312.0), BASELINE, 3)
    assert result["verdict"] != "calibrating"
    assert result["verdict"] in ("green", "yellow", "red")

def test_score_session_raises_when_baseline_none_in_verdict_mode():
    # If caller passes baseline=None with eligible_count >= 3, raises ValueError
    with pytest.raises(ValueError):
        score_session(make_payload(), None, 3)
