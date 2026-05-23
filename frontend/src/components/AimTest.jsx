import { useRef, useState, useCallback, useEffect } from 'react'

const TOTAL_TARGETS = 15
const RADIUS = 15
const TIMEOUT_MS = 1100
const CANVAS_W = 600
const CANVAS_H = 400
const MARGIN = 30 + RADIUS

export default function AimTest({ onComplete }) {
  const canvasRef = useRef(null)
  const [started, setStarted] = useState(false)
  const [progress, setProgress] = useState(0)

  const state = useRef({
    hits: 0,
    spawned: 0,
    target: null,
    done: false,
  })

  const drawTarget = useCallback((ctx, x, y) => {
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H)
    ctx.beginPath()
    ctx.arc(x, y, RADIUS, 0, Math.PI * 2)
    ctx.fillStyle = '#06b6d4'
    ctx.fill()
  }, [])

  const spawnNext = useCallback(() => {
    const s = state.current
    if (s.done) return
    if (s.spawned >= TOTAL_TARGETS) {
      s.done = true
      onComplete({ aim_accuracy: s.hits / TOTAL_TARGETS })
      return
    }
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const x = MARGIN + Math.random() * (CANVAS_W - 2 * MARGIN)
    const y = MARGIN + Math.random() * (CANVAS_H - 2 * MARGIN)
    drawTarget(ctx, x, y)
    const timer = setTimeout(() => {
      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H)
      s.target = null
      s.spawned += 1
      setProgress(s.spawned)
      spawnNext()
    }, TIMEOUT_MS)
    s.target = { x, y, timer }
  }, [onComplete, drawTarget])

  const handleStart = useCallback(() => {
    state.current.spawned = 0
    state.current.hits = 0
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
      clearTimeout(s.target.timer)
      s.target = null
      s.hits += 1
      s.spawned += 1
      setProgress(s.spawned)
      const ctx = canvas.getContext('2d')
      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H)
      spawnNext()
    }
  }, [spawnNext])

  useEffect(() => {
    return () => {
      state.current.done = true
      if (state.current.target) clearTimeout(state.current.target.timer)
    }
  }, [])

  if (!started) {
    return (
      <div className="test-center">
        <h2 style={{ fontSize: 28, fontWeight: 700 }}>Aim Test</h2>
        <p style={{ color: '#94a3b8' }}>Click {TOTAL_TARGETS} targets as fast as possible.</p>
        <button className="btn btn-primary" onClick={handleStart}>Start</button>
      </div>
    )
  }

  return (
    <div className="test-center">
      <p style={{ color: '#94a3b8', marginBottom: 12 }}>
        {progress} / {TOTAL_TARGETS} targets
      </p>
      <canvas
        ref={canvasRef}
        width={CANVAS_W}
        height={CANVAS_H}
        onClick={handleClick}
        style={{ background: '#1e293b', borderRadius: 8, cursor: 'crosshair', display: 'block' }}
      />
    </div>
  )
}
