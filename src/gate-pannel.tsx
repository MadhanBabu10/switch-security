import { useCallback, useState } from 'react'
import QrScanner from './qr-scanner'

type VisitorPass = {
  token: string
  requestId: string
  companyName: string
  vendorName: string
  mobile: string
  visitorCount: number
  purpose: string
  personToMeet: string
  department: string
  email: string
  visitDate: string
  approvalStatus: string
  entryTime: string | null
  exitTime: string | null
}

type GatePanelProps = {
  onMovementRecorded?: () => void
}

const API = 'http://localhost:3001'

function formatTime(value: string | null) {
  if (!value) return 'Not recorded'

  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(new Date(value))
}

export default function GatePanel({
  onMovementRecorded,
}: GatePanelProps) {
  const [pass, setPass] = useState<VisitorPass | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [scanning, setScanning] = useState(false)

  const verifyToken = useCallback(async (rawToken: string) => {
    setScanning(false)
    setPass(null)
    setBusy(true)
    setMessage('Checking pass…')

    try {
      const response = await fetch(`${API}/api/passes/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ token: rawToken.trim() }),
      })

      const data = await response.json()

      if (!response.ok) {
        setMessage(data.message || 'Unable to verify this pass.')
        return
      }

      setPass(data.pass)
      setMessage(
        data.pass.entryTime
          ? 'Pass verified. The group is checked in; you can record exit.'
          : 'Pass verified. Check the visitor details before recording entry.'
      )
    } catch {
      setMessage('Cannot connect to the backend. Please scan again.')
    } finally {
      setBusy(false)
    }
  }, [])

  function startScanning() {
    setPass(null)
    setMessage('')
    setScanning(true)
  }

  async function recordMovement(action: 'check-in' | 'check-out') {
    if (!pass || busy) return

    const actionLabel = action === 'check-in' ? 'entry' : 'exit'
    const confirmed = window.confirm(
      `Record ${actionLabel} for the entire group of ${pass.visitorCount} visitors?`
    )

    if (!confirmed) return

    setBusy(true)
    setMessage('')

    try {
      const response = await fetch(`${API}/api/passes/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ token: pass.token }),
      })
      const data = await response.json()

      if (!response.ok) {
        setPass(null)
        setMessage(data.message || 'Unable to record movement.')
        return
      }

      setPass(data.pass)
      setMessage(data.message)
      onMovementRecorded?.()
    } catch {
      setPass(null)
      setMessage(
        'Connection interrupted. Scan the pass again to check its current status before continuing.'
      )
    } finally {
      setBusy(false)
    }
  }

  const visitStatus = !pass
    ? ''
    : pass.exitTime
      ? 'Checked out'
      : pass.entryTime
        ? 'Inside'
        : 'Not checked in'

  return (
    <section className="gate-panel" aria-labelledby="gate-title">
      <h2 id="gate-title">Visitor entry and exit</h2>

      {!scanning && (
        <div className="gate-actions">
          <button type="button" onClick={startScanning} disabled={busy}>
            Scan QR
          </button>
        </div>
      )}

      {scanning && (
        <QrScanner
          onScan={verifyToken}
          onClose={() => setScanning(false)}
        />
      )}

      <p className="scanner-hint">
        Scan the QR pass issued for an approved visit. The pass is checked
        against the visitor register before entry or exit can be recorded.
      </p>

      <p className="message" role="status">{message}</p>

      {pass && (
        <>
          <h3>Verified visitor details</h3>

          <dl className="visitor-details">
            <dt>Request ID</dt><dd>{pass.requestId}</dd>
            <dt>Company</dt><dd>{pass.companyName}</dd>
            <dt>Vendor name</dt><dd>{pass.vendorName}</dd>
            <dt>Mobile</dt><dd>{pass.mobile}</dd>
            <dt>Email</dt><dd>{pass.email}</dd>
            <dt>Number of visitors</dt><dd>{pass.visitorCount}</dd>
            <dt>Purpose</dt><dd>{pass.purpose}</dd>
            <dt>Person to meet</dt><dd>{pass.personToMeet}</dd>
            <dt>Department</dt><dd>{pass.department}</dd>
            <dt>Visit date</dt><dd>{pass.visitDate}</dd>
            <dt>Approval</dt><dd>{pass.approvalStatus}</dd>
            <dt>Visit status</dt><dd>{visitStatus}</dd>
            <dt>Entry time</dt><dd>{formatTime(pass.entryTime)}</dd>
            <dt>Exit time</dt><dd>{formatTime(pass.exitTime)}</dd>
          </dl>

          <p>Entry and exit apply to the entire group. Times shown in IST.</p>

          <div className="gate-actions">
            {!pass.entryTime && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void recordMovement('check-in')}
              >
                Record Entry
              </button>
            )}

            {pass.entryTime && !pass.exitTime && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void recordMovement('check-out')}
              >
                Record Exit
              </button>
            )}

            {pass.exitTime && <p>This visit is completed.</p>}
          </div>
        </>
      )}
    </section>
  )
}
