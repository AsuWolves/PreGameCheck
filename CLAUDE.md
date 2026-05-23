# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Dev commands

**Backend** (activate venv first):
```bash
cd backend && source venv/bin/activate
uvicorn main:app --reload --port 8000   # run server
python -m pytest -v                     # all tests
python -m pytest tests/test_scoring.py -v           # single file
python -m pytest tests/test_scoring.py::test_name   # single test
```

**Frontend:**
```bash
cd frontend
npm run dev     # dev server on port 5173
npm run build   # production build
```

Both servers must run simultaneously. Vite proxies `/api/*` → `http://localhost:8000`.

## Architecture

Single-user local app. No auth.

**Backend layout:**
- `database.py` — all SQLite I/O. `DB_PATH` is a module-level `Path` constant; tests monkeypatch it via `conftest.py`'s `tmp_db` fixture.
- `scoring.py` — pure functions, no I/O. `score_session(payload, baseline, eligible_count)` is the main entry point; it returns a dict (not a Pydantic model). `main.py` calls it and owns all DB writes.
- `main.py` — three routes. The POST `/api/sessions` route is the only place that orchestrates score → save → baseline-update. This ordering is intentional: save happens before the baseline update so `eligible_count` is calculated correctly.
- `models.py` — Pydantic v2 schemas. `SessionPayload` validates incoming data; `SessionResponse` is wired as `response_model` on the POST route.

**Scoring pipeline (in order):**
1. `interrupted` or `focus_lost` → return `invalid`, skip everything
2. `eligible_count < 3` → return `calibrating`, update baseline
3. Otherwise: compute deltas, check outlier, run thresholds, apply decision accuracy cap, weakest-link verdict

**Baseline:**
- Single row in `baseline` table enforced by `CHECK (id = 1)`.
- EWMA α=0.25. First eligible session bootstraps directly (no EWMA). Updates skipped for `interrupted`, `focus_lost`, and `extreme_outlier` sessions — but outlier sessions still produce a verdict.
- `eligible_count` lives in the baseline row, not counted from the sessions table.

**Delta sign conventions (important for scoring.py changes):**
- Reaction/Decision: positive delta = slower = worse → thresholds applied directly
- Aim: negative delta = lower accuracy = worse → threshold applied to `-delta`
- `delta_pct` stored in `per_test` always uses raw `(current - baseline) / baseline`, so aim delta is negative when performance drops

**Frontend layout:**
- `SessionWizard.jsx` is the top-level state machine for a session. Steps: home screen → ReactionTest → AimTest → DecisionTest → confirmation → VerdictScreen.
- All mutable timing state in test components lives in `useRef` objects (not `useState`) to avoid stale closures.
- AimTest spawns targets via recursive `setTimeout` inside `spawnNext`. The initial `spawnNext` call must come from a `useEffect` after `started` becomes true — calling it directly from `handleStart` will fail because the canvas hasn't mounted yet.
- `index.css` defines all shared CSS variables (`--bg`, `--surface`, `--green`, etc.) and utility classes (`.btn-*`, `.chip-*`, `.test-fullscreen`, `.test-center`). Components use inline styles for layout and CSS classes for theme-consistent colors.
- `api.js` exports `submitSession`, `fetchSessions`, `fetchBaseline` — thin fetch wrappers that throw on non-2xx.
