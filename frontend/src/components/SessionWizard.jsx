import { useState, useRef, useEffect, useCallback } from 'react'
import ReactionTest from './ReactionTest'
import AimTest from './AimTest'
import DecisionTest from './DecisionTest'
import VerdictScreen from './VerdictScreen'
import { submitSession } from '../api'

export default function SessionWizard() {
  const [step, setStep] = useState(0)
  const [scores, setScores] = useState({})
  const [verdictData, setVerdictData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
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
  }, [])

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
