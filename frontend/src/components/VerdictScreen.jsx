const VERDICT_CONFIG = {
  green:       { title: 'QUEUE UP',         subtitle: "You're sharp tonight",                  btnClass: 'btn-green',  btnLabel: 'Queue Ranked' },
  yellow:      { title: 'WARM UP FIRST',    subtitle: 'A bit off your baseline',               btnClass: 'btn-yellow', btnLabel: 'Warm Up First' },
  red:         { title: 'SIT OUT TONIGHT',  subtitle: "Your performance is below baseline",    btnClass: 'btn-red',    btnLabel: 'Sit Out Tonight' },
  calibrating: { title: 'CALIBRATING',      subtitle: '',                                       btnClass: 'btn-ghost',  btnLabel: 'Keep Practicing' },
  invalid:     { title: 'INVALID SESSION',  subtitle: '',                                       btnClass: 'btn-ghost',  btnLabel: 'Retry' },
}

const VERDICT_COLORS = { green: '#22c55e', yellow: '#eab308', red: '#ef4444', calibrating: '#94a3b8', invalid: '#94a3b8' }

const TEST_LABELS = { reaction: 'Reaction Time', aim: 'Aim Speed', decision: 'Decision Speed' }

const STATUS_ICON = { green: '✅', yellow: '⚠️', red: '🔴', calibrating: '—' }

function formatScore(test, score) {
  if (score == null) return '—'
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
      <div style={{ fontSize: 56, fontWeight: 900, color, letterSpacing: 3, marginBottom: 10 }}>
        {config.title}
      </div>
      <p style={{ color: '#94a3b8', fontSize: 18, marginBottom: 44 }}>
        {verdict === 'calibrating' ? dynamicSubtitle : (worstTest ? dynamicSubtitle : subtitle)}
      </p>

      {data.per_test && data.per_test.length > 0 && (
        <div style={{ maxWidth: 480, margin: '0 auto 40px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 96px 96px 80px 28px', columnGap: 12, padding: '0 16px 6px', color: '#94a3b8', fontSize: 16 }}>
            <span />
            <span style={{ textAlign: 'right' }}>Score</span>
            <span style={{ textAlign: 'right' }}>Baseline</span>
            <span style={{ textAlign: 'right' }}>Delta</span>
            <span />
          </div>
          {data.per_test.map(t => (
            <div key={t.test} style={{
              display: 'grid', gridTemplateColumns: '1fr 96px 96px 80px 28px',
              columnGap: 12,
              alignItems: 'center',
              padding: '12px 16px', background: '#1e293b', borderRadius: 8, marginBottom: 8,
            }}>
              <span style={{ color: '#94a3b8', fontSize: 16 }}>
                {TEST_LABELS[t.test]}
              </span>
              <span style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: 18, textAlign: 'right' }}>
                {formatScore(t.test, t.score)}
              </span>
              <span style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: 18, textAlign: 'right' }}>
                {t.baseline != null ? formatScore(t.test, t.baseline) : '—'}
              </span>
              <span style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: 18, textAlign: 'right' }}>
                {verdict !== 'calibrating' ? formatDelta(t.test, t.delta_pct) : ''}
              </span>
              <span style={{ textAlign: 'right', fontSize: 16 }}>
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
        <p style={{ color: '#94a3b8', fontSize: 16, fontWeight: 600, marginTop: 24 }}>
          {data.eligible_count} eligible session{data.eligible_count !== 1 ? 's' : ''} recorded
        </p>
      )}
    </div>
  )
}
