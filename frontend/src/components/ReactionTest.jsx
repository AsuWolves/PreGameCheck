import { useState, useRef, useCallback, useEffect } from 'react'

const TRIALS = 5
const MIN_DELAY_MS = 1500
const MAX_DELAY_MS = 4000
const FLASH_COLOR = '#06b6d4'
const DIM_COLOR = '#1e293b'

export default function ReactionTest({ onComplete }) {
  const [message, setMessage] = useState('')
  const [trialTimes, setTrialTimes] = useState([])
  const [hasStarted, setHasStarted] = useState(false)
  const flashBoxRef = useRef(null)

  const state = useRef({
    phase: 'idle',
    times: [],
    falseStarts: 0,
    timer: null,
    flashStart: null,
  })

  const finishReaction = useCallback(() => {
    const { times, falseStarts } = state.current
    const sorted = [...times].sort((a, b) => a - b)
    const median = sorted[Math.floor(TRIALS / 2)]
    onComplete({ reaction_ms: Math.round(median), false_start_count: falseStarts })
  }, [onComplete])

  const startTrial = useCallback(() => {
    state.current.phase = 'waiting'
    if (flashBoxRef.current) flashBoxRef.current.style.background = DIM_COLOR
    setMessage('Wait for the flash and click')
    const delay = MIN_DELAY_MS + Math.random() * (MAX_DELAY_MS - MIN_DELAY_MS)
    state.current.timer = setTimeout(() => {
      requestAnimationFrame(() => {
        // Write directly to DOM — no React render cycle before the flash paints
        if (flashBoxRef.current) flashBoxRef.current.style.background = FLASH_COLOR
        state.current.phase = 'flash'
        state.current.flashStart = performance.now()
        setMessage('')
      })
    }, delay)
  }, [])

  useEffect(() => () => clearTimeout(state.current.timer), [])

  const handleClick = useCallback(() => {
    const s = state.current
    if (s.phase === 'idle') {
      setHasStarted(true)
      s.phase = 'waiting'
      startTrial()
      return
    }
    if (s.phase === 'waiting') {
      clearTimeout(s.timer)
      s.falseStarts += 1
      const msg = s.falseStarts >= 2
        ? `False start ×${s.falseStarts} — wait for the flash!`
        : 'False start — wait for the flash!'
      setMessage(msg)
      s.phase = 'idle'
      setTimeout(startTrial, 1200)
      return
    }
    if (s.phase === 'flash') {
      const rt = performance.now() - s.flashStart
      if (flashBoxRef.current) flashBoxRef.current.style.background = DIM_COLOR
      s.times = [...s.times, rt]
      setTrialTimes(prev => [...prev, Math.round(rt)])
      if (s.times.length >= TRIALS) {
        s.phase = 'done'
        finishReaction()
      } else {
        const next = s.times.length + 1
        setMessage(`Trial ${next} of ${TRIALS} — get ready`)
        s.phase = 'idle'
        setTimeout(startTrial, 800)
      }
    }
  }, [startTrial, finishReaction])

  return (
    <div
      className="test-fullscreen"
      style={{ background: '#0f172a', flexDirection: 'column', gap: 32 }}
      onClick={handleClick}
    >
      <div
        ref={flashBoxRef}
        style={{
          width: '40vw',
          height: '40vh',
          minWidth: 200,
          minHeight: 150,
          background: DIM_COLOR,
          borderRadius: 16,
        }}
      />

      {!hasStarted ? (
        <div style={{ textAlign: 'center' }}>
          <p style={{ fontSize: 18, color: '#94a3b8', marginBottom: 8 }}>
            When the box flashes cyan, click as fast as you can.
          </p>
          <p style={{ fontSize: 15, color: '#475569' }}>Click anywhere to start.</p>
        </div>
      ) : message ? (
        <div className="test-message"><p>{message}</p></div>
      ) : null}

      {trialTimes.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'center' }}>
          {trialTimes.map((ms, i) => (
            <div key={i} style={{ fontFamily: 'monospace', fontSize: 20, color: '#94a3b8' }}>
              <span style={{ color: '#475569', marginRight: 10 }}>Attempt {i + 1}</span>
              <span style={{ color: '#e2e8f0', fontWeight: 700 }}>{ms}ms</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
