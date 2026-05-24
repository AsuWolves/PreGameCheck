import { useEffect, useState } from 'react'
import { fetchSessions } from '../api'

function fmt(test, value) {
  if (value == null) return '—'
  return `${Math.round(value)}ms`
}

function fmtDate(iso) {
  const utc = iso.endsWith('Z') || iso.includes('+') ? iso : iso + 'Z'
  return new Date(utc).toLocaleString('en-US', {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
    timeZone: 'America/New_York',
  })
}

export default function History() {
  const [sessions, setSessions] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    fetchSessions().then(setSessions).catch(() => setError('Failed to load history.'))
  }, [])

  if (error) return (
    <div style={{ textAlign: 'center', padding: 48 }}>
      <p style={{ color: '#94a3b8', fontSize: 18, fontWeight: 600 }}>No history yet</p>
      <p style={{ color: '#94a3b8', fontSize: 18, fontWeight: 600, marginTop: 8 }}>Complete your first PreGameCheck session to see your results here.</p>
    </div>
  )
  if (!sessions) return <p style={{ color: '#94a3b8' }}>Loading...</p>
  if (sessions.length === 0) return (
    <div style={{ textAlign: 'center', padding: 48 }}>
      <p style={{ color: '#94a3b8' }}>No sessions yet. Run your first check!</p>
    </div>
  )

  return (
    <div>
      <h2 style={{ fontSize: 24, fontWeight: 700, marginBottom: 24 }}>Session History</h2>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <thead>
            <tr style={{ color: '#64748b', textTransform: 'uppercase', fontSize: 11 }}>
              {['Date', 'Verdict', 'Reaction', 'Aim', 'Decision', 'Baseline', 'Notes'].map(h => (
                <th key={h} style={{ padding: '8px 12px', textAlign: 'left', borderBottom: '1px solid #1e293b' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sessions.map(s => (
              <tr key={s.id} style={{ borderBottom: '1px solid #1e293b' }}>
                <td style={{ padding: '10px 12px', color: '#94a3b8' }}>{fmtDate(s.timestamp)}</td>
                <td style={{ padding: '10px 12px' }}>
                  <span className={`chip chip-${s.verdict}`}>{s.verdict}</span>
                </td>
                <td style={{ padding: '10px 12px', fontFamily: 'monospace' }}>{fmt('reaction', s.reaction_ms)}</td>
                <td style={{ padding: '10px 12px', fontFamily: 'monospace' }}>{fmt('aim', s.aim_accuracy)}</td>
                <td style={{ padding: '10px 12px', fontFamily: 'monospace' }}>{fmt('decision', s.decision_ms)}</td>
                <td style={{ padding: '10px 12px' }}>
                  {s.baseline_eligible
                    ? <span style={{ color: '#22c55e' }}>✓ counted</span>
                    : <span style={{ color: '#64748b' }}>{s.exclusion_reason ?? 'excluded'}</span>}
                </td>
                <td style={{ padding: '10px 12px', color: '#64748b' }}>
                  {s.suspicious ? `⚠ ${s.false_start_count} false starts` : ''}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
