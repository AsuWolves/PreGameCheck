export async function submitSession(payload) {
  const res = await fetch('/api/sessions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!res.ok) throw new Error(`Session submit failed: ${res.status}`)
  return res.json()
}

export async function fetchSessions() {
  const res = await fetch('/api/sessions')
  if (!res.ok) throw new Error(`Failed to fetch sessions: ${res.status}`)
  return res.json()
}

export async function fetchBaseline() {
  const res = await fetch('/api/baseline')
  if (!res.ok) throw new Error(`Failed to fetch baseline: ${res.status}`)
  return res.json()
}
