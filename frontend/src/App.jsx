import { useState } from 'react'
import { BrowserRouter, Routes, Route, Link, useLocation } from 'react-router-dom'
import SessionWizard from './components/SessionWizard'
import History from './components/History'

function Nav({ sessionActive }) {
  const { pathname } = useLocation()
  if (sessionActive) return null
  return (
    <nav className="app-nav">
      <span className="app-logo">PreGameCheck</span>
      {pathname === '/history' && <Link to="/">Check Readiness</Link>}
      <Link to="/history">History</Link>
    </nav>
  )
}

export default function App() {
  const [sessionActive, setSessionActive] = useState(false)

  return (
    <BrowserRouter>
      <Nav sessionActive={sessionActive} />
      <main className={sessionActive ? undefined : 'app-main'}>
        <Routes>
          <Route path="/" element={
            <SessionWizard
              onSessionStart={() => setSessionActive(true)}
              onSessionEnd={() => setSessionActive(false)}
            />
          } />
          <Route path="/history" element={<History />} />
        </Routes>
      </main>
    </BrowserRouter>
  )
}
