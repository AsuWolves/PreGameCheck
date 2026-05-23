const VERDICT_CONFIG = {
  green:       { title: 'QUEUE UP',         subtitle: "You're sharp tonight",                  btnClass: 'btn-green',  btnLabel: 'Queue Ranked' },
  yellow:      { title: 'WARM UP FIRST',    subtitle: 'A bit off your baseline',               btnClass: 'btn-yellow', btnLabel: 'Warm Up First' },
  red:         { title: 'SIT OUT TONIGHT',  subtitle: "Your performance is below baseline",    btnClass: 'btn-red',    btnLabel: 'Sit Out Tonight' },
  calibrating: { title: 'CALIBRATING',      subtitle: '',                                       btnClass: 'btn-ghost',  btnLabel: 'Keep Practicing' },
  invalid:     { title: 'INVALID SESSION',  subtitle: '',                                       btnClass: 'btn-ghost',  btnLabel: 'Retry' },
}

const VERDICT_COLORS = { green: '#22c55e', yellow: '#eab308', red: '#ef4444', calibrating: '#94a3b8', invalid: '#94a3b8' }

const TEST_LABELS = { reaction: 'Reaction Time', aim: 'Aim Accuracy', decision: 'Decision Speed' }

const STATUS_ICON = { green: '✅', yellow: '⚠️', red: '🔴', calibrating: '—' }

function formatScore(test, score) {
  if (score == null) return '—'
  if (test === 'aim') return `${Math.round(score * 100)}%`
  return `${Math.round(score)}ms`
}

function formatDelta(test, deltaPct) {
  if (deltaPct == null) return '—'
  const pct = (Math.abs(deltaPct) * 100).toFixed(1)
  return deltaPct >= 0 ? `+${pct}%` : `−${pct}%`
}

function calibratingSubtitle(sessionsUntilVerdict) {
  if (sessionsUntilVerdict === 0) return 'Verdict mode unlocked for your next session.'
  return `${sessionsUntilVerdict} more valid session${sessionsUntilVerdict > 1 ? 's' : ''} until verdict mode.`
}

export default function VerdictScreen({ data, onRestart }) {
  const verdict = data.verdict
  const config = VERDICT_CONFIG[verdict] ?? VERDICT_CONFIG.invalid
  const color = VERDICT_COLORS[verdict] ?? '#94a3b8'

  const subtitle = verdict === 'calibrating'
    ? calibratingSubtitle(data.sessions_until_verdict ?? 0)
    : config.subtitle

  const worstTest = data.per_test?.find(t => {
    if (verdict === 'red') return t.status === 'red'
    if (verdict === 'yellow') return t.status === 'yellow'
    return false
  })

  const dynamicSubtitle = worstTest
    ? `${TEST_LABELS[worstTest.test]} is below your baseline`
    : subtitle

  return (
    <div style={{ textAlign: 'center', padding: '48px 24px' }}>
      <div style={{ fontSize: 48, fontWeight: 900, color, letterSpacing: 2, marginBottom: 8 }}>
        {config.title}
      </div>
      <p style={{ color: '#94a3b8', fontSize: 16, marginBottom: 40 }}>
        {verdict === 'calibrating' ? dynamicSubtitle : (worstTest ? dynamicSubtitle : subtitle)}
      </p>

      {data.per_test && data.per_test.length > 0 && (
        <div style={{ marginBottom: 40, maxWidth: 480, margin: '0 auto 40px' }}>
          {data.per_test.map(t => (
            <div key={t.test} style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              padding: '12px 16px', background: '#1e293b', borderRadius: 8, marginBottom: 8,
            }}>
              <span style={{ color: '#94a3b8', fontSize: 14, width: 140, textAlign: 'left' }}>
                {TEST_LABELS[t.test]}
              </span>
              <span style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: 16, width: 80, textAlign: 'right' }}>
                {formatScore(t.test, t.score)}
              </span>
              <span style={{ fontFamily: 'monospace', fontSize: 13, color: '#64748b', width: 72, textAlign: 'right' }}>
                {verdict !== 'calibrating' ? formatDelta(t.test, t.delta_pct) : 'baseline: —'}
              </span>
              <span style={{ width: 28, textAlign: 'right' }}>
                {STATUS_ICON[t.status] ?? ''}
              </span>
            </div>
          ))}
        </div>
      )}

      {verdict === 'invalid' && data.exclusion_reason && (
        <p style={{ color: '#64748b', fontSize: 14, marginBottom: 32 }}>
          Session excluded: {data.exclusion_reason.replace('_', ' ')}
        </p>
      )}

      <button className={`btn ${config.btnClass}`} onClick={onRestart} style={{ fontSize: 18, padding: '14px 36px' }}>
        {config.btnLabel}
      </button>

      {data.eligible_count !== undefined && (
        <p style={{ color: '#334155', fontSize: 12, marginTop: 24 }}>
          {data.eligible_count} eligible session{data.eligible_count !== 1 ? 's' : ''} recorded
        </p>
      )}
    </div>
  )
}
