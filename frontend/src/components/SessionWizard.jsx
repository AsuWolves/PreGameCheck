import { useState, useRef, useEffect, useCallback } from 'react'
import ReactionTest from './ReactionTest'
import AimTest from './AimTest'
import DecisionTest from './DecisionTest'
import VerdictScreen from './VerdictScreen'
import { submitSession, fetchSessions } from '../api'

export default function SessionWizard() {
  const [step, setStep] = useState(0)
  const [scores, setScores] = useState({})
  const [verdictData, setVerdictData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [showHome, setShowHome] = useState(true)
  const [bestScores, setBestScores] = useState(null)
  const focusLostRef = useRef(false)
  const startTimeRef = useRef(performance.now())

  useEffect(() => {
    const onHide = () => { if (document.hidden) focusLostRef.current = true }
    const onBlur = () => { focusLostRef.current = true }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('blur', onBlur)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('blur', onBlur)
    }
  }, [])

  useEffect(() => {
    if (!showHome) return
    fetchSessions()
      .then(sessions => {
        const valid = sessions.filter(s => s.verdict !== 'invalid' && s.reaction_ms != null)
        setBestScores({
          reaction_ms: valid.length ? Math.min(...valid.map(s => s.reaction_ms)) : null,
          aim_accuracy: valid.length ? Math.max(...valid.map(s => s.aim_accuracy)) : null,
          decision_ms: valid.length ? Math.min(...valid.map(s => s.decision_ms)) : null,
        })
      })
      .catch(() => setBestScores({}))
  }, [showHome])

  const handleTestComplete = useCallback((testScores) => {
    setScores(prev => ({ ...prev, ...testScores }))
    setStep(prev => prev + 1)
  }, [])

  const handleSubmit = useCallback(async (interrupted) => {
    setLoading(true)
    setError(null)
    const durationSeconds = Math.max(1, Math.round((performance.now() - startTimeRef.current) / 1000))
    try {
      const result = await submitSession({
        ...scores,
        interrupted,
        focus_lost: focusLostRef.current,
        duration_seconds: durationSeconds,
      })
      setVerdictData(result)
      setStep(4)
    } catch (err) {
      setError('Failed to submit session. Is the backend running?')
    } finally {
      setLoading(false)
    }
  }, [scores])

  const handleRestart = useCallback(() => {
    setStep(0)
    setScores({})
    setVerdictData(null)
    setError(null)
    focusLostRef.current = false
    startTimeRef.current = performance.now()
    setShowHome(true)
    setBestScores(null)
  }, [])

  if (showHome) {
    const tests = [
      { name: 'Reaction Time', key: 'reaction_ms', fmt: v => `${Math.round(v)}ms` },
      { name: 'Aim Accuracy', key: 'aim_accuracy', fmt: v => `${Math.round(v * 100)}%` },
      { name: 'Decision Speed', key: 'decision_ms', fmt: v => `${Math.round(v)}ms` },
    ]
    return (
      <div style={{ textAlign: 'center', padding: '48px 24px' }}>
        <h1 style={{ fontSize: 48, fontWeight: 900, color: '#06b6d4', letterSpacing: 2, marginBottom: 8 }}>
          PREGAME CHECK
        </h1>
        <p style={{ color: '#94a3b8', marginBottom: 48 }}>Check your readiness before queuing ranked</p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, maxWidth: 600, margin: '0 auto 48px' }}>
          {tests.map(t => (
            <div key={t.key} style={{ background: '#1e293b', borderRadius: 12, padding: '20px 16px' }}>
              <div style={{ color: '#94a3b8', fontSize: 12, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 }}>
                {t.name}
              </div>
              <div style={{ fontSize: 28, fontWeight: 700, color: '#e2e8f0', fontFamily: 'monospace' }}>
                {bestScores && bestScores[t.key] != null ? t.fmt(bestScores[t.key]) : '—'}
              </div>
              <div style={{ color: '#334155', fontSize: 11, marginTop: 4 }}>
                {bestScores == null ? 'loading...' : bestScores[t.key] != null ? 'personal best' : 'no data yet'}
              </div>
            </div>
          ))}
        </div>

        <button
          className="btn btn-primary"
          style={{ fontSize: 18, padding: '14px 48px' }}
          onClick={() => { startTimeRef.current = performance.now(); setShowHome(false) }}
        >
          Start Session
        </button>
      </div>
    )
  }

  if (step === 0) return <ReactionTest onComplete={handleTestComplete} />
  if (step === 1) return <AimTest onComplete={handleTestComplete} />
  if (step === 2) return <DecisionTest onComplete={handleTestComplete} />

  if (step === 3) {
    return (
      <div className="test-center" style={{ minHeight: '60vh' }}>
        <h2 style={{ fontSize: 28, fontWeight: 700 }}>All tests complete</h2>
        <p style={{ color: '#94a3b8' }}>Did anything interrupt this session?</p>
        {error && <p style={{ color: '#ef4444' }}>{error}</p>}
        <div style={{ display: 'flex', gap: 16 }}>
          <button className="btn btn-green" onClick={() => handleSubmit(false)} disabled={loading}>
            {loading ? 'Submitting...' : 'No, count it'}
          </button>
          <button className="btn btn-ghost" onClick={() => handleSubmit(true)} disabled={loading}>
            Yes, mark interrupted
          </button>
        </div>
      </div>
    )
  }

  if (step === 4 && verdictData) {
    return <VerdictScreen data={verdictData} onRestart={handleRestart} />
  }

  return <div className="test-center"><p>Loading...</p></div>
}
