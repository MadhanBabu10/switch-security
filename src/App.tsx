import { useEffect, useState, type FormEvent } from 'react'
import GatePanel from './gate-pannel'
import SecurityReports from './security-reports'
import './App.css'

type SecurityUser = {
  id: string
  email: string
  role: 'security'
}

const API = 'http://localhost:3001'

function Brand() {
  return (
    <div className="brand-lockup">
      <img src="/switch mark2.jpg" alt="Switch Mobility" />
      <span>SECURITY PORTAL</span>
    </div>
  )
}

export default function App() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [user, setUser] = useState<SecurityUser | null>(null)
  const [checkingSession, setCheckingSession] = useState(true)
  const [busy, setBusy] = useState(false)
  const [reportVersion, setReportVersion] = useState(0)

  useEffect(() => {
    async function checkSession() {
      try {
        const response = await fetch(`${API}/api/me`, {
          credentials: 'include',
        })

        if (response.ok) {
          const data = await response.json()
          setUser(data.user)
        } else if (response.status !== 401) {
          setMessage('Unable to check your session. Please try signing in.')
        }
      } catch {
        setMessage('Cannot connect to the backend. Check that it is running.')
      } finally {
        setCheckingSession(false)
      }
    }

    void checkSession()
  }, [])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage('')

    try {
      const response = await fetch(`${API}/api/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, password }),
      })

      const data = await response.json()

      if (!response.ok) {
        setMessage(data.message || 'Unable to sign in.')
        return
      }

      setUser(data.user)
      setPassword('')
    } catch {
      setMessage('Cannot connect to the backend. Check that it is running.')
    } finally {
      setBusy(false)
    }
  }

  async function handleLogout() {
    setBusy(true)
    setMessage('')

    try {
      const response = await fetch(`${API}/api/logout`, {
        method: 'POST',
        credentials: 'include',
      })

      if (!response.ok) {
        setMessage('Unable to sign out. Please try again.')
        return
      }

      setUser(null)
      setPassword('')
    } catch {
      setMessage('Cannot connect to the backend. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  if (checkingSession) {
    return (
      <main className="login-page">
        <div className="brand-watermark" aria-hidden="true" />
        <p role="status">Checking your session…</p>
      </main>
    )
  }

  if (user) {
    return (
      <main className="login-page">
        <div className="brand-watermark" aria-hidden="true" />
        <section className="login-card dashboard-card">
          <Brand />
          <h1>Security Dashboard</h1>
          <p className="description">Signed in as {user.email}</p>

          <GatePanel
            onMovementRecorded={() => {
              setReportVersion((value) => value + 1)
            }}
          />

          <SecurityReports refreshVersion={reportVersion} />

          <button
            type="button"
            onClick={handleLogout}
            disabled={busy}
          >
            {busy ? 'Signing out…' : 'Sign out'}
          </button>

          <p className="message" role="status">{message}</p>
        </section>
      </main>
    )
  }

  return (
    <main className="login-page">
      <div className="brand-watermark" aria-hidden="true" />
        <section className="login-card" aria-labelledby="login-title">
          <div className="login-visual" role="img" aria-label="Switch Mobility electric buses" />
          <div className="login-form-panel">
            <p className="login-eyebrow">SWITCH MOBILITY</p>
            <h1 id="login-title">Security Login<span className="title-period">.</span></h1>
            <p className="description">Sign in with your Security account.</p>
            <form onSubmit={handleSubmit}>
          <label htmlFor="email">Work email</label>
          <input
            id="email"
            type="email"
            autoComplete="username"
            placeholder="security@switch.local"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            disabled={busy}
            required
          />

          <label htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            placeholder="Enter your password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={busy}
            required
          />

          <button type="submit" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>

              <p className="message" role="status">{message}</p>
            </form>
          </div>
      </section>
    </main>
  )
}
