import { BrowserRouter, Routes, Route, Link } from 'react-router-dom'
import SessionWizard from './components/SessionWizard'
import History from './components/History'

export default function App() {
  return (
    <BrowserRouter>
      <nav className="app-nav">
        <span className="app-logo">PreGameCheck</span>
        <Link to="/">Check Readiness</Link>
        <Link to="/history">History</Link>
      </nav>
      <main className="app-main">
        <Routes>
          <Route path="/" element={<SessionWizard />} />
          <Route path="/history" element={<History />} />
        </Routes>
      </main>
    </BrowserRouter>
  )
}
