import { useState, useRef, useCallback, useEffect } from 'react'

const TRIALS = 10
const MIN_GAP_MS = 1000
const MAX_GAP_MS = 2500
const NO_RESPONSE_TIMEOUT_MS = 2000
const WRONG_PENALTY_MS = 1000
const NO_RESPONSE_PENALTY_MS = 1200
const CORRECT_KEY = { '←': 'a', '→': 'd' }

export default function DecisionTest({ onComplete }) {
  const [phase, setPhase] = useState('start')
  const [stimulus, setStimulus] = useState(null)
  const [trialDisplay, setTrialDisplay] = useState(1)

  const s = useRef({
    times: [], correct: 0, trialsDone: 0,
    stimulusTime: null, active: false,
    gapTimer: null, noResponseTimer: null,
    done: false,
  })

  const finish = useCallback(() => {
    s.current.done = true
    const sorted = [...s.current.times].sort((a, b) => a - b)
    const median = sorted[Math.floor(TRIALS / 2)]
    onComplete({ decision_ms: Math.round(median), decision_accuracy: s.current.correct / TRIALS })
  }, [onComplete])

  const scheduleNext = useCallback(() => {
    setPhase('gap')
    setStimulus(null)
    const gap = MIN_GAP_MS + Math.random() * (MAX_GAP_MS - MIN_GAP_MS)
    s.current.gapTimer = setTimeout(() => {
      if (s.current.done) return
      const arrow = Math.random() < 0.5 ? '←' : '→'
      s.current.stimulusTime = performance.now()
      s.current.active = true
      setStimulus(arrow)
      setPhase('stimulus')
      s.current.noResponseTimer = setTimeout(() => {
        if (!s.current.active) return
        s.current.active = false
        s.current.times.push(NO_RESPONSE_PENALTY_MS)
        s.current.trialsDone += 1
        if (s.current.trialsDone >= TRIALS) { finish(); return }
        setTrialDisplay(s.current.trialsDone + 1)
        scheduleNext()
      }, NO_RESPONSE_TIMEOUT_MS)
    }, gap)
  }, [finish])

  useEffect(() => {
    if (phase !== 'stimulus') return
    const handleKey = (e) => {
      if (e.repeat) return
      const key = e.key.toLowerCase()
      if (key !== 'a' && key !== 'd') return
      if (!s.current.active) return
      s.current.active = false
      clearTimeout(s.current.noResponseTimer)
      const rt = performance.now() - s.current.stimulusTime
      if (CORRECT_KEY[stimulus] === key) {
        s.current.correct += 1
        s.current.times.push(rt)
      } else {
        s.current.times.push(WRONG_PENALTY_MS)
      }
      s.current.trialsDone += 1
      if (s.current.trialsDone >= TRIALS) { finish(); return }
      setTrialDisplay(s.current.trialsDone + 1)
      scheduleNext()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [phase, stimulus, scheduleNext, finish])

  useEffect(() => {
    return () => {
      s.current.done = true
      clearTimeout(s.current.gapTimer)
      clearTimeout(s.current.noResponseTimer)
    }
  }, [])

  if (phase === 'start') {
    return (
      <div className="test-center">
        <h2 style={{ fontSize: 28, fontWeight: 700 }}>Decision Test</h2>
        <p style={{ color: '#94a3b8' }}>Press <strong>A</strong> for ← and <strong>D</strong> for →</p>
        <button className="btn btn-primary" onClick={scheduleNext}>Start</button>
      </div>
    )
  }

  return (
    <div className="test-fullscreen" style={{ background: '#0f172a' }}>
      <div style={{ textAlign: 'center' }}>
        {phase === 'stimulus' && (
          <div style={{ fontSize: 96, fontWeight: 900, color: '#06b6d4', lineHeight: 1 }}>{stimulus}</div>
        )}
        {phase === 'gap' && (
          <div style={{ color: '#334155', fontSize: 14 }}>Trial {trialDisplay} of {TRIALS}</div>
        )}
      </div>
    </div>
  )
}
