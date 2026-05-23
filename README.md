# PreGameCheck

Cognitive and reflex readiness check before playing ranked. Runs 3 short tests (reaction time, aim accuracy, decision speed) and compares your scores against your personal baseline to give a green/yellow/red verdict.

## Setup

**Backend**
```bash
cd backend
python -m venv venv
source venv/bin/activate    # Windows: venv\Scripts\activate
pip install -r requirements.txt
```

**Frontend**
```bash
cd frontend
npm install
```

## Run

Open two terminals:

```bash
# Terminal 1 — backend
cd backend && source venv/bin/activate && uvicorn main:app --reload --port 8000

# Terminal 2 — frontend
cd frontend && npm run dev
```

Open **http://localhost:5173**

## How It Works

- Run all 3 tests in sequence each session (~40–50 seconds total)
- First 3 valid sessions: calibrating mode — shows raw scores, builds your baseline
- Session 4+: verdict mode — compares against your EWMA baseline (α=0.25)
- Verdict: **Green** (queue ranked), **Yellow** (warm up first), **Red** (sit out tonight)
- Sessions interrupted by tab-switch or marked as interrupted are saved but excluded from baseline

## Running Backend Tests

```bash
cd backend && source venv/bin/activate && python -m pytest -v
```
