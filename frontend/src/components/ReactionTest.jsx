import { useState, useRef, useCallback, useEffect } from 'react'

const TRIALS = 5
const MIN_DELAY_MS = 1500
const MAX_DELAY_MS = 4000
const FLASH_COLOR = '#06b6d4'

export default function ReactionTest({ onComplete }) {
  const [isFlashing, setIsFlashing] = useState(false)
  const [message, setMessage] = useState('Click anywhere to start')
  const [trialNum, setTrialNum] = useState(0)
  const [trialTimes, setTrialTimes] = useState([])

  const state = useRef({
    phase: 'idle', // 'idle' | 'waiting' | 'flash'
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
    setIsFlashing(false)
    setMessage('Wait for the flash and click')
    const delay = MIN_DELAY_MS + Math.random() * (MAX_DELAY_MS - MIN_DELAY_MS)
    state.current.timer = setTimeout(() => {
      requestAnimationFrame(() => {
        state.current.phase = 'flash'
        state.current.flashStart = performance.now()
        setIsFlashing(true)
        setMessage('')
      })
    }, delay)
  }, [])

  useEffect(() => () => clearTimeout(state.current.timer), [])

  const handleClick = useCallback(() => {
    const s = state.current
    if (s.phase === 'idle') {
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
      const rtMs = Math.round(rt)
      s.times = [...s.times, rt]
      setTrialTimes(prev => [...prev, rtMs])
      setIsFlashing(false)
      if (s.times.length >= TRIALS) {
        s.phase = 'done'
        finishReaction()
      } else {
        const next = s.times.length + 1
        setTrialNum(next)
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
      <div style={{
        width: '40vw',
        height: '40vh',
        minWidth: 200,
        minHeight: 150,
        background: isFlashing ? FLASH_COLOR : '#1e293b',
        borderRadius: 16,
        transition: isFlashing ? 'none' : 'background 0.15s',
      }} />
      {message && (
        <div className="test-message">
          <p>{message}</p>
        </div>
      )}
      {trialTimes.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'center' }}>
          {trialTimes.map((ms, i) => (
            <div key={i} style={{ fontFamily: 'monospace', fontSize: 14, color: '#94a3b8' }}>
              <span style={{ color: '#334155', marginRight: 8 }}>Attempt {i + 1}</span>{ms}ms
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
