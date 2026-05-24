import { useState, useRef, useCallback, useEffect } from 'react'

const TRIALS = 10
const MIN_GAP_MS = 1000
const MAX_GAP_MS = 2500
const CORRECT_KEY = { '←': 'a', '→': 'd' }
const CHORD_GUARD_MS = 50

export default function DecisionTest({ onComplete }) {
  const [phase, setPhase] = useState('start')
  const [stimulus, setStimulus] = useState(null)
  const [trialDisplay, setTrialDisplay] = useState(1)
  const [trialTimes, setTrialTimes] = useState([])
  const arrowRef = useRef(null)

  const s = useRef({
    times: [], trialsDone: 0,
    stimulusTime: null, active: false,
    gapTimer: null, chordTimer: null,
    pendingKey: null,       // key waiting out the chord guard
    heldKeys: new Set(),    // currently held A/D keys
    waitingRelease: false,  // chord detected — ignore until both released
    done: false,
  })

  const showFeedback = useCallback(() => {
    const el = arrowRef.current
    if (!el) return
    el.classList.remove('shake')
    void el.offsetWidth
    el.classList.add('shake')
    el.style.color = '#f87171'
    setTimeout(() => {
      el.classList.remove('shake')
      el.style.color = '#22d3ee'
    }, 400)
  }, [])

  const finish = useCallback(() => {
    s.current.done = true
    const sorted = [...s.current.times].sort((a, b) => a - b)
    const median = sorted[Math.floor(TRIALS / 2)]
    onComplete({ decision_ms: Math.round(median) })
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
    }, gap)
  }, [])

  // Commit a single key that survived the chord guard window
  const commitKey = useCallback((key, currentStimulus) => {
    const c = s.current
    c.pendingKey = null
    if (!c.active || c.waitingRelease) return

    if (CORRECT_KEY[currentStimulus] === key) {
      c.active = false
      const rt = performance.now() - c.stimulusTime
      c.times.push(rt)
      c.trialsDone += 1
      setTrialTimes(prev => [...prev, Math.round(rt)])
      if (c.trialsDone >= TRIALS) { finish(); return }
      setTrialDisplay(c.trialsDone + 1)
      scheduleNext()
    } else {
      showFeedback()
    }
  }, [finish, scheduleNext, showFeedback])

  useEffect(() => {
    if (phase !== 'stimulus') return
    const capturedStimulus = stimulus

    const handleKeyDown = (e) => {
      if (e.repeat) return
      const key = e.key.toLowerCase()
      if (key !== 'a' && key !== 'd') return

      const c = s.current
      c.heldKeys.add(key)

      if (!c.active || c.waitingRelease) return

      if (c.pendingKey !== null) {
        // Second key arrived within guard window — chord detected
        clearTimeout(c.chordTimer)
        c.chordTimer = null
        c.pendingKey = null
        c.waitingRelease = true
        showFeedback()
        return
      }

      // First key — start the guard window
      c.pendingKey = key
      c.chordTimer = setTimeout(() => {
        const pending = c.pendingKey
        if (pending) commitKey(pending, capturedStimulus)
      }, CHORD_GUARD_MS)
    }

    const handleKeyUp = (e) => {
      const key = e.key.toLowerCase()
      if (key !== 'a' && key !== 'd') return

      const c = s.current
      c.heldKeys.delete(key)

      // Clear a pending chord guard if the key is lifted before committing
      if (c.pendingKey === key) {
        clearTimeout(c.chordTimer)
        c.chordTimer = null
        c.pendingKey = null
        // Key was released without chord — treat as a valid press
        if (c.active && !c.waitingRelease) commitKey(key, capturedStimulus)
        return
      }

      // Release lock once both A and D are up
      if (c.waitingRelease && c.heldKeys.size === 0) {
        c.waitingRelease = false
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
    }
  }, [phase, stimulus, commitKey, showFeedback])

  useEffect(() => {
    s.current.done = false
    return () => {
      s.current.done = true
      clearTimeout(s.current.gapTimer)
      clearTimeout(s.current.chordTimer)
    }
  }, [])

  if (phase === 'start') {
    return (
      <div className="test-center">
        <h2 style={{ fontSize: 36, fontWeight: 800 }}>Decision Test</h2>
        <p style={{ color: '#94a3b8', fontSize: 18 }}>Press <strong>A</strong> for ← and <strong>D</strong> for →</p>
        <button className="btn btn-primary" onClick={scheduleNext}>Start</button>
      </div>
    )
  }

  const centeredAbs = {
    position: 'absolute',
    left: '50%', top: '50%',
    transform: 'translate(-50%, -50%)',
  }

  return (
    <div className="test-fullscreen" style={{ background: '#0f172a' }}>
      <div style={{
        position: 'absolute', top: 60, left: '50%', transform: 'translateX(-50%)',
        textAlign: 'center', whiteSpace: 'nowrap',
      }}>
        <div style={{ color: '#f1f5f9', fontSize: 48, fontWeight: 900 }}>
          Trial {trialDisplay} / {TRIALS}
        </div>
      </div>

      {phase === 'stimulus' && (
        <div style={centeredAbs}>
          <div
            ref={arrowRef}
            style={{ fontSize: 140, fontWeight: 900, color: '#22d3ee', lineHeight: 1, whiteSpace: 'nowrap' }}
          >
            {stimulus}
          </div>
        </div>
      )}

      {trialTimes.length > 0 && (
        <div style={{
          position: 'absolute', bottom: 32, left: '50%', transform: 'translateX(-50%)',
          display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '4px 24px',
        }}>
          {trialTimes.map((ms, i) => (
            <div key={i} style={{ fontFamily: 'monospace', fontSize: 18, whiteSpace: 'nowrap', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <span style={{ color: '#475569' }}>#{i + 1}</span>
              <span style={{ color: '#e2e8f0', fontWeight: 700 }}>{ms}ms</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
