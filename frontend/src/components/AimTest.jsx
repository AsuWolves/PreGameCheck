import { useRef, useState, useCallback, useEffect } from 'react'

const TOTAL_TARGETS = 15
const RADIUS = 35
const CANVAS_W = 600
const CANVAS_H = 400
const MARGIN = 30 + RADIUS

export default function AimTest({ onComplete }) {
  const canvasRef = useRef(null)
  const [started, setStarted] = useState(false)
  const [progress, setProgress] = useState(0)
  const [avgResult, setAvgResult] = useState(null)
  const [targetTimes, setTargetTimes] = useState([])

  const state = useRef({
    hits: 0,
    spawned: 0,
    startTime: null,
    target: null,
    done: false,
  })

  const drawTarget = useCallback((ctx, x, y) => {
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H)
    ctx.beginPath()
    ctx.arc(x, y, RADIUS, 0, Math.PI * 2)
    ctx.fillStyle = '#22d3ee'
    ctx.fill()
  }, [])

  const spawnNext = useCallback(() => {
    const s = state.current
    if (s.done) return
    if (s.spawned >= TOTAL_TARGETS) {
      s.done = true
      const avgMs = Math.round((performance.now() - s.startTime) / TOTAL_TARGETS)
      setAvgResult(avgMs)
      setTimeout(() => onComplete({ aim_accuracy: avgMs }), 1200)
      return
    }
    if (s.spawned === 0) s.startTime = performance.now()
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const x = MARGIN + Math.random() * (CANVAS_W - 2 * MARGIN)
    const y = MARGIN + Math.random() * (CANVAS_H - 2 * MARGIN)
    drawTarget(ctx, x, y)
    s.target = { x, y, spawnTime: performance.now() }
  }, [onComplete, drawTarget])

  const handleStart = useCallback(() => {
    state.current.spawned = 0
    state.current.hits = 0
    state.current.startTime = null
    state.current.done = false
    setStarted(true)
  }, [])

  useEffect(() => {
    if (started) {
      spawnNext()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started])

  const handleClick = useCallback((e) => {
    const s = state.current
    if (!s.target || s.done) return
    const canvas = canvasRef.current
    const rect = canvas.getBoundingClientRect()
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height
    const x = (e.clientX - rect.left) * scaleX
    const y = (e.clientY - rect.top) * scaleY
    const dist = Math.hypot(x - s.target.x, y - s.target.y)
    if (dist <= RADIUS) {
      const ms = Math.round(performance.now() - s.target.spawnTime)
      s.target = null
      s.hits += 1
      s.spawned += 1
      setProgress(s.spawned)
      setTargetTimes(prev => [...prev, ms])
      const ctx = canvas.getContext('2d')
      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H)
      spawnNext()
    }
  }, [spawnNext])

  useEffect(() => {
    state.current.done = false  // reset after Strict Mode's intentional cleanup/remount cycle
    return () => { state.current.done = true }
  }, [])

  if (!started) {
    return (
      <div className="test-center">
        <h2 style={{ fontSize: 36, fontWeight: 800 }}>Aim Test</h2>
        <p style={{ color: '#94a3b8', fontSize: 18 }}>Click {TOTAL_TARGETS} targets as fast as possible.</p>
        <button className="btn btn-primary" onClick={handleStart}>Start</button>
      </div>
    )
  }

  return (
    <div className="test-fullscreen" style={{ background: '#0f172a', flexDirection: 'column', gap: 32 }}>
      <p style={{ fontSize: 28, fontWeight: 600, color: '#94a3b8', minHeight: 36 }}>
        {avgResult !== null
          ? <span style={{ color: '#22d3ee' }}>{avgResult}ms avg per target</span>
          : `${progress} / ${TOTAL_TARGETS} targets`}
      </p>
      {targetTimes.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '4px 24px', position: 'absolute', bottom: 32, left: '50%', transform: 'translateX(-50%)' }}>
          {targetTimes.map((ms, i) => (
            <div key={i} style={{ fontFamily: 'monospace', fontSize: 18, whiteSpace: 'nowrap', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <span style={{ color: '#475569' }}>#{i + 1}</span>
              <span style={{ color: '#e2e8f0', fontWeight: 700 }}>{ms}ms</span>
            </div>
          ))}
        </div>
      )}
      <canvas
        ref={canvasRef}
        width={CANVAS_W}
        height={CANVAS_H}
        onClick={handleClick}
        style={{
          width: 'min(80vw, 720px)',
          aspectRatio: '3 / 2',
          minWidth: 200,
          background: '#1e293b', borderRadius: 16,
          cursor: 'crosshair', display: 'block',
        }}
      />
    </div>
  )
}
