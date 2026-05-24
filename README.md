# PreGameCheck

Cognitive and reflex readiness check before playing ranked. Runs 3 short tests (reaction time, aim speed, decision speed) and compares your scores against your personal baseline to give a green/yellow/red verdict.

## Setup & Run

Open two terminals:

**Terminal 1 — backend**
```bash
cd backend
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000

# On subsequent runs (venv already exists):
# cd backend && source venv/bin/activate && uvicorn main:app --reload --port 8000
```

**Terminal 2 — frontend**
```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173**

## How It Works

- Run all 3 tests in sequence each session (~40–50 seconds total)
- First session: calibrating mode — sets your baseline
- Session 2+: verdict mode — compares against your EWMA baseline (α=0.25)
- Each test scored green (0pts) / yellow (1pt) / red (2pts); total determines verdict:
  - 0–1 pts → **QUEUE UP** (green)
  - 2–3 pts → **WARM UP FIRST** (yellow)
  - 4–6 pts → **SIT OUT TONIGHT** (red)
- Thresholds: < 15% off baseline = green, 15–29% = yellow, ≥ 30% = red
- Sessions marked as interrupted are saved but excluded from baseline

## Running Backend Tests

```bash
cd backend && source venv/bin/activate && python -m pytest -v
```
