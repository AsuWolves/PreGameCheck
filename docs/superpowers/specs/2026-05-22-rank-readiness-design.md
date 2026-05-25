# PreGameCheck — Rank Readiness App Design

**Date:** 2026-05-22
**Scope:** 4–8 hour solo project. Local only, single user, no auth.

---

## Context

Before queuing for ranked play in competitive games (League of Legends, CS2, Overwatch), the user wants an objective cognitive/reflex check to determine whether they're sharp enough to play ranked or should sit it out. The app runs 3 short tests, compares results against the user's personal baseline, and returns a green/yellow/red verdict.

---

## Section 1 — Architecture & File Structure

### Stack
- **Frontend:** React + Vite (port 5173), dark gaming UI
- **Backend:** Python FastAPI + uvicorn (port 8000), SQLite via Python
- **Communication:** REST API; Vite proxies `/api` → `localhost:8000`

### File Structure

```
rank-readiness/
├── README.md
├── backend/
│   ├── main.py          # FastAPI app, all routes
│   ├── database.py      # SQLite init, CRUD helpers
│   ├── scoring.py       # EWMA baseline, deltas, thresholds, verdict, outlier/interruption logic
│   ├── models.py        # Pydantic request/response schemas
│   └── requirements.txt
├── frontend/
│   ├── package.json
│   ├── vite.config.js   # proxy /api → localhost:8000
│   └── src/
│       ├── main.jsx
│       ├── App.jsx              # routing: / → SessionWizard, /history → History
│       ├── api.js               # fetch wrappers for all backend calls
│       └── components/
│           ├── SessionWizard.jsx  # test sequencing, score collection, focus tracking
│           ├── ReactionTest.jsx
│           ├── AimTest.jsx
│           ├── DecisionTest.jsx
│           ├── VerdictScreen.jsx
│           └── History.jsx
└── docs/
    └── superpowers/specs/
```

### Dev Start (two commands)
```bash
cd backend && uvicorn main:app --reload --port 8000
cd frontend && npm run dev
```

### Session Payload (frontend → backend)

```json
{
  "reaction_ms": 191,
  "aim_accuracy": 0.89,
  "decision_ms": 312,
  "decision_accuracy": 0.9,
  "false_start_count": 0,
  "interrupted": false,
  "focus_lost": false,
  "duration_seconds": 58
}
```

**Backend validation (`models.py` — Pydantic):**
- `reaction_ms > 0`
- `decision_ms > 0`
- `0 <= aim_accuracy <= 1`
- `0 <= decision_accuracy <= 1`
- `false_start_count >= 0`
- `duration_seconds > 0`

Invalid payloads return HTTP 422 (FastAPI default for Pydantic validation errors).

### Scoring Pipeline (`scoring.py`)

1. Receive + validate session payload
2. **If `interrupted` or `focus_lost`:** save as invalid (`baseline_eligible=false`, no verdict, no baseline update), return invalid response early
3. Load baseline row + `eligible_count`
4. **If `eligible_count < 3`:** save session, update baseline (or initialize if first session), return calibrating response with raw scores
5. **If `eligible_count >= 3`:** compute deltas, detect `extreme_outlier`, calculate per-test verdicts → weakest-link overall verdict
6. Save session to DB (all raw + derived fields)
7. If `baseline_eligible=true` → update EWMA baseline
8. Return verdict + per-test breakdown

**`sessions_until_verdict` is calculated after saving:**
```python
eligible_count_after = eligible_count_before + (1 if baseline_eligible else 0)
sessions_until_verdict = max(0, 3 - eligible_count_after)
```

| Condition | Verdict calculated? | Baseline updated? |
|---|---|---|
| Normal session | Yes | Yes |
| `interrupted` or `focus_lost` | No (marked invalid) | No |
| `extreme_outlier` | Yes — still red/yellow | No |
| `< 3 eligible sessions` | No (calibrating) | Yes |

---

## Section 2 — Test Mechanics & Scoring

### Test 1: Reaction Time (~10s)
- 5 trials, random 1.5–4s delay before each flash
- Full-screen dark canvas; flash color: cyan `#06b6d4` (not green/red)
- Timer starts in `requestAnimationFrame` callback when flash renders
- Score = **median** reaction time in ms (robust to single misclick)
- False starts: 1 → retry trial, no penalty; 2+ → `suspicious=true` on session
- Returns: `{ reaction_ms, false_start_count }`

### Test 2: Aim Accuracy (~15s)
- 15 targets, 30px diameter circles (15px radius), random positions in 600×400 canvas
- Each target disappears after 1.0–1.2s whether hit or not
- Click detection uses `getBoundingClientRect()` offset for correct coordinates
- Hit = click within **15px radius** of target center
- Score = hits ÷ 15
- Returns: `{ aim_accuracy }`

### Test 3: Decision Speed (~15s)
- 10 trials, show `←` or `→`, user presses A (left) or D (right)
- `if (event.repeat) return;` guard on keydown; listeners cleaned up on unmount
- Correct → actual response ms; wrong → 1000ms penalty; no response → 1200ms penalty
- Score = **median of all 10 trial scores** (including penalties)
- Also stores `decision_accuracy = correct / 10` (shown in breakdown, not used for verdict)
- Returns: `{ decision_ms, decision_accuracy }`

### Verdict Thresholds (vs personal baseline)

| Test | Formula | Yellow | Red |
|---|---|---|---|
| Reaction | `(current − baseline) / baseline` | 15–30% slower | >30% slower |
| Aim | `(baseline − current) / baseline` | 10–20% relative drop | >20% drop |
| Decision | `(current − baseline) / baseline` | 15–30% slower | >30% slower |

**Decision accuracy cap (applied after time-based threshold):**
- `decision_accuracy < 0.8` → decision status cannot be green (floor: yellow)
- `decision_accuracy < 0.6` → decision status is red regardless of median time

This prevents fast-but-wrong responses from looking good.

**Verdict rule:** weakest-link — overall verdict = worst individual test verdict.

---

## Section 3 — Data Layer & API

### SQLite Schema

```sql
CREATE TABLE sessions (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    timestamp         DATETIME DEFAULT CURRENT_TIMESTAMP,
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
    exclusion_reason  TEXT,     -- NULL | "interrupted" | "focus_lost" | "extreme_outlier"
    verdict           TEXT      -- "calibrating" | "green" | "yellow" | "red" | "invalid"
);

CREATE TABLE baseline (
    id             INTEGER PRIMARY KEY CHECK (id = 1),
    reaction_ms    REAL,
    aim_accuracy   REAL,
    decision_ms    REAL,
    eligible_count INTEGER DEFAULT 0,
    updated_at     DATETIME
);
```

Baseline always upserted via `INSERT ... ON CONFLICT(id) DO UPDATE SET ...`.

### API Routes

```
POST /api/sessions    create session, score it, save, update baseline if eligible
GET  /api/sessions    history list (newest first)
GET  /api/baseline    current EWMA values + calibration state
```

**GET /api/sessions — response shape:**

```json
[
  {
    "id": 12,
    "timestamp": "2026-05-22T20:15:00",
    "verdict": "yellow",
    "reaction_ms": 205,
    "aim_accuracy": 0.80,
    "decision_ms": 340,
    "decision_accuracy": 0.90,
    "false_start_count": 2,
    "suspicious": true,
    "baseline_eligible": true,
    "exclusion_reason": null,
    "duration_seconds": 61
  }
]
```

### POST /api/sessions — Response Shapes

```json
// Normal verdict
{
  "session_id": 12,
  "verdict": "yellow",
  "per_test": [
    { "test": "reaction", "score": 191, "baseline": 185, "delta_pct": 0.032, "status": "green" },
    { "test": "aim",      "score": 0.79, "baseline": 0.90, "delta_pct": -0.122, "status": "yellow" },
    { "test": "decision", "score": 312, "baseline": 318, "delta_pct": -0.019, "status": "green" }
  ],
  "baseline_eligible": true,
  "exclusion_reason": null,
  "eligible_count": 4,
  "calibrating": false,
  "sessions_until_verdict": 0
}

// Calibrating
{
  "session_id": 2,
  "verdict": "calibrating",
  "calibrating": true,
  "sessions_until_verdict": 2,
  "per_test": [
    { "test": "reaction", "score": 191, "baseline": null, "delta_pct": null, "status": "calibrating" },
    { "test": "aim",      "score": 0.89, "baseline": null, "delta_pct": null, "status": "calibrating" },
    { "test": "decision", "score": 312,  "baseline": null, "delta_pct": null, "status": "calibrating" }
  ]
}

// Invalid (interrupted or focus_lost)
{
  "session_id": 5,
  "verdict": "invalid",
  "per_test": [],
  "baseline_eligible": false,
  "exclusion_reason": "focus_lost",
  "eligible_count": 2,
  "calibrating": false,
  "sessions_until_verdict": 1
}
```

### Baseline Algorithm (EWMA)

- **α = 0.25** (recent form weighted heavier)
- `new_baseline = α * current_score + (1 − α) * old_baseline`
- **Bootstrap:** first eligible session initializes the baseline directly (no EWMA). EWMA applies from session 2+.
- Minimum **3 eligible sessions** before verdict mode; stabilizes at 5+
- Skip baseline update when: `interrupted`, `focus_lost`, or `extreme_outlier`
- Extreme outliers still produce a verdict (they're real — you were off tonight)

**Extreme outlier definitions (metric-specific):**
- Reaction: `current_ms > baseline_ms × 3`
- Decision: `current_ms > baseline_ms × 3`
- Aim: `current_accuracy < baseline_accuracy × 0.5`

Before a baseline exists, no outlier check is performed.

---

## Section 4 — Frontend Components & UX

### SessionWizard.jsx
- Maintains `scores` object and `currentTest` index
- Each test calls `onComplete(score)` → wizard advances
- After all 3 complete → shows **post-test confirmation screen** before POST:
  > "Did anything interrupt this session?"
  > [No, count it] [Yes, mark interrupted]
  - "No" → `interrupted: false`
  - "Yes" → `interrupted: true`
- Then POST to `/api/sessions` → transition to VerdictScreen
- Tracks `document.visibilitychange` and `window.blur` → sets `focus_lost: true` in payload
- Does not abort on focus loss — flags it and submits normally

### ReactionTest.jsx
- Full-screen dark canvas, "Ready..." state, random delay, then cyan flash
- Timer starts: `requestAnimationFrame(() => { setFlashVisible(true); flashStartRef.current = performance.now(); })`
- Response: `performance.now() − flashStartRef.current`
- False start tracking (click before flash)

### AimTest.jsx
- HTML `<canvas>` 600×400, targets spawned sequentially
- Click coords: `const rect = canvas.getBoundingClientRect(); const x = e.clientX − rect.left; ...`
- Hit = click within **15px radius** of target center (targets are 30px diameter)

### DecisionTest.jsx
- Centered `←` / `→` stimulus, A/D response
- `if (event.repeat) return;` on keydown
- Listeners added when test starts, removed on unmount
- Timing via `performance.now()`

### VerdictScreen.jsx
Receives POST response, renders:

```
QUEUE UP              ← big title, color-coded
You're sharp tonight  ← subtitle

Reaction Time   191ms   +3.2%   ✅
Aim Accuracy    79%    −12.2%   ⚠️
Decision Speed  312ms   −1.9%   ✅

[Queue Ranked]        ← dynamic CTA
```

Verdict → title mapping:
| Verdict | Title | CTA |
|---|---|---|
| green | QUEUE UP | Queue Ranked |
| yellow | WARM UP FIRST | Warm Up First |
| red | SIT OUT TONIGHT | Sit Out Tonight |
| calibrating | CALIBRATING | Keep Practicing |
| invalid | INVALID | Retry |

Calibrating shows raw score rows with `baseline: —` and subtitle:
- `sessions_until_verdict > 0` → "N more valid sessions until verdict mode."
- `sessions_until_verdict == 0` → "Verdict mode unlocked for your next session."

### History.jsx
Fetches `GET /api/sessions`, renders newest-first table:
```
May 22 · Yellow  · 205ms · 80% · 340ms · counted    · ⚠ 2 false starts
May 21 · Invalid · 191ms · 89% · 312ms · focus_lost
May 20 · Green   · 188ms · 91% · 305ms · counted
```

### Dark Gaming Theme
- Background: `#0f172a`
- Card surfaces: `#1e293b`
- Green: `#22c55e`, Yellow: `#eab308`, Red: `#ef4444`
- Cyan accent: `#06b6d4`
- Monospace font for scores
- Simple fade-in on verdict title; no heavy animations

---

## Verification

**"Done" criteria per component:**

1. **Backend boots** — `uvicorn main:app --reload` starts with no errors; SQLite file created on first run
2. **POST /api/sessions** — returns correct verdict shape for normal, calibrating, and invalid cases; baseline updates after eligible sessions
3. **GET /api/baseline** — returns calibration state correctly before and after 3 eligible sessions
4. **ReactionTest** — 5 trials complete, false starts tracked, median returned
5. **AimTest** — 15 targets spawn and disappear correctly, hit detection works
6. **DecisionTest** — A/D responds correctly, repeat keydown ignored, penalties applied
7. **VerdictScreen** — correct title/color/CTA for each verdict state; calibrating shows raw rows
8. **History page** — lists sessions with correct verdict chips, exclusion reasons, suspicious flags
9. **End-to-end** — run 3+ complete sessions, verify verdict mode activates, EWMA baseline shifts correctly after eligible sessions

**Manual test run:**
```bash
# Terminal 1
cd backend && uvicorn main:app --reload --port 8000

# Terminal 2
cd frontend && npm run dev

# Open http://localhost:5173
# Run 3 sessions → verify calibrating → verdict transition
# Run one session and switch tabs mid-test → verify focus_lost flag in history
```
