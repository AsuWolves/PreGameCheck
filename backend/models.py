from pydantic import BaseModel, Field

class SessionPayload(BaseModel):
    reaction_ms: float = Field(gt=0)
    aim_accuracy: float = Field(gt=0)  # avg ms per target
    decision_ms: float = Field(gt=0)
    decision_accuracy: float = Field(default=1.0, ge=0.0, le=1.0)
    false_start_count: int = Field(ge=0)
    interrupted: bool
    focus_lost: bool
    duration_seconds: int = Field(gt=0)

class PerTestResult(BaseModel):
    test: str
    score: float
    baseline: float | None
    delta_pct: float | None
    status: str

class SessionResponse(BaseModel):
    session_id: int
    verdict: str
    per_test: list[PerTestResult]
    baseline_eligible: bool
    exclusion_reason: str | None
    eligible_count: int
    calibrating: bool
    sessions_until_verdict: int
