import { useEffect, useState, type FormEvent } from 'react'

const API = 'http://localhost:3001'

type Summary = {
  entryGroups: number
  entryVisitors: number
  exitGroups: number
  exitVisitors: number
  insideGroups: number
  insideVisitors: number
}

type Visit = {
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
  entryRecordedBy: string | null
  exitRecordedBy: string | null
  visitStatus: string
}

type History = {
  records: Visit[]
  totalRequests: number
  totalVisitors: number
  page: number
  pageSize: number
  totalPages: number
}

type Filters = {
  startDate: string
  endDate: string
  status: string
}

type SecurityReportsProps = {
  refreshVersion?: number
}

const emptyFilters: Filters = {
  startDate: '',
  endDate: '',
  status: 'all',
}

function formatTime(value: string | null) {
  if (!value) return 'Not recorded'

  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

function statusLabel(status: string) {
  if (status === 'inside') return 'Inside'
  if (status === 'checked-out') return 'Checked out'
  return 'Not entered'
}

export default function SecurityReports({
  refreshVersion = 0,
}: SecurityReportsProps) {
  const [summary, setSummary] = useState<Summary | null>(null)
  const [reportDate, setReportDate] = useState('')
  const [history, setHistory] = useState<History | null>(null)

  const [draft, setDraft] = useState<Filters>({ ...emptyFilters })
  const [filters, setFilters] = useState<Filters>({ ...emptyFilters })

  const [page, setPage] = useState(1)
  const [refreshKey, setRefreshKey] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filterError, setFilterError] = useState('')

  useEffect(() => {
    const controller = new AbortController()

    async function loadReports() {
      setLoading(true)
      setError('')

      const query = new URLSearchParams({
        startDate: filters.startDate,
        endDate: filters.endDate,
        status: filters.status,
        page: String(page),
      })

      try {
        const options = {
          credentials: 'include' as const,
          signal: controller.signal,
        }

        const [summaryResponse, historyResponse] = await Promise.all([
          fetch(`${API}/api/security/summary`, options),
          fetch(`${API}/api/security/history?${query}`, options),
        ])

        if (
          summaryResponse.status === 401 ||
          historyResponse.status === 401
        ) {
          throw new Error('Your session expired. Sign out and sign in again.')
        }

        if (!summaryResponse.ok) {
          throw new Error('Unable to load dashboard counts.')
        }

        if (!historyResponse.ok) {
          const data = await historyResponse.json()
          throw new Error(data.message || 'Unable to load history.')
        }

        const [summaryData, historyData] = await Promise.all([
          summaryResponse.json(),
          historyResponse.json(),
        ])

        if (controller.signal.aborted) return

        setSummary(summaryData.summary)
        setReportDate(summaryData.date)
        setHistory(historyData)
      } catch (requestError) {
        if (controller.signal.aborted) return

        setSummary(null)
        setHistory(null)
        setError(
          requestError instanceof Error
            ? requestError.message
            : 'Unable to connect to the backend.'
        )
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }

    void loadReports()

    return () => controller.abort()
  }, [filters, page, refreshKey, refreshVersion])

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFilterError('')

    if (draft.startDate && draft.endDate && draft.startDate > draft.endDate) {
      setFilterError('Start date cannot be after end date.')
      return
    }

    setPage(1)
    setFilters({ ...draft })
  }

  function clearFilters() {
    setDraft({ ...emptyFilters })
    setFilters({ ...emptyFilters })
    setPage(1)
    setFilterError('')
  }

  function downloadCsv() {
    if (!history || history.records.length === 0) return

    const columns: (keyof Visit)[] = [
      'requestId', 'companyName', 'vendorName', 'mobile', 'email',
      'visitorCount', 'purpose', 'personToMeet', 'department', 'visitDate',
      'approvalStatus', 'visitStatus', 'entryTime', 'exitTime',
      'entryRecordedBy', 'exitRecordedBy',
    ]

    const escapeCell = (value: unknown) => {
      const text = value == null ? '' : String(value)
      return `"${text.replaceAll('"', '""')}"`
    }

    const lines = [
      columns.join(','),
      ...history.records.map((record) =>
        columns.map((column) => escapeCell(record[column])).join(',')
      ),
    ]

    const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
      type: 'text/csv;charset=utf-8',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'security-visit-history.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <section className="security-reports" aria-labelledby="reports-title">
      <div className="reports-heading">
        <h2 id="reports-title">Dashboard and history</h2>

        <button
          type="button"
          disabled={loading}
          onClick={() => setRefreshKey((value) => value + 1)}
        >
          Refresh records
        </button>
      </div>

      {loading && <p role="status">Loading records…</p>}
      {error && <p role="alert">{error}</p>}

      {!loading && !error && summary && (
        <>
          <p>Today: {reportDate} · India time</p>

          <div className="summary-grid">
            <article className="summary-card">
              <h3>Today’s entries</h3>
              <strong>{summary.entryVisitors}</strong>
              <p>visitors in {summary.entryGroups} groups</p>
            </article>

            <article className="summary-card">
              <h3>Today’s exits</h3>
              <strong>{summary.exitVisitors}</strong>
              <p>visitors in {summary.exitGroups} groups</p>
            </article>

            <article className="summary-card">
              <h3>Currently inside</h3>
              <strong>{summary.insideVisitors}</strong>
              <p>visitors in {summary.insideGroups} groups</p>
            </article>
          </div>
        </>
      )}

      <h3>Visit history</h3>
      <p>Date filters use the scheduled visit date, including both dates.</p>
      <button type="button" onClick={downloadCsv} disabled={!history?.records.length}>
        Download visible records as CSV
      </button>

      <form className="history-filters" onSubmit={applyFilters}>
        <div>
          <label htmlFor="history-start">Start date</label>
          <input
            id="history-start"
            type="date"
            value={draft.startDate}
            onChange={(event) => {
              setDraft({ ...draft, startDate: event.target.value })
            }}
          />
        </div>

        <div>
          <label htmlFor="history-end">End date</label>
          <input
            id="history-end"
            type="date"
            value={draft.endDate}
            onChange={(event) => {
              setDraft({ ...draft, endDate: event.target.value })
            }}
          />
        </div>

        <div>
          <label htmlFor="history-status">Visit status</label>
          <select
            id="history-status"
            value={draft.status}
            onChange={(event) => {
              setDraft({ ...draft, status: event.target.value })
            }}
          >
            <option value="all">Everybody</option>
            <option value="not-entered">Not entered</option>
            <option value="inside">Inside</option>
            <option value="checked-out">Checked out</option>
          </select>
        </div>

        <div className="report-buttons">
          <button type="submit" disabled={loading}>Apply filters</button>
          <button type="button" disabled={loading} onClick={clearFilters}>
            Clear
          </button>
        </div>
      </form>

      {filterError && <p role="alert">{filterError}</p>}

      {!loading && !error && history && (
        <>
          <p>
            Matching requests: <strong>{history.totalRequests}</strong>
            {' · '}
            Total visitors: <strong>{history.totalVisitors}</strong>
          </p>

          {history.records.length === 0 ? (
            <p>No visits found for these filters.</p>
          ) : (
            <div
              className="history-table-wrapper"
              role="region"
              aria-label="Visit history table"
              tabIndex={0}
            >
              <table className="history-table">
                <thead>
                  <tr>
                    <th>Visitor</th>
                    <th>Group size</th>
                    <th>Visit date</th>
                    <th>Status</th>
                    <th>Entry time</th>
                    <th>Exit time</th>
                  </tr>
                </thead>

                <tbody>
                  {history.records.map((visit) => (
                    <tr key={visit.requestId}>
                      <td>
                        <strong>{visit.vendorName}</strong>
                        <div>{visit.companyName}</div>

                        <details>
                          <summary>Details</summary>
                          <p>Request: {visit.requestId}</p>
                          <p>Meeting: {visit.personToMeet}</p>
                          <p>Department: {visit.department}</p>
                          <p>Purpose: {visit.purpose}</p>
                          <p>Approval: {visit.approvalStatus}</p>
                          <p>Mobile: {visit.mobile}</p>
                          <p>Email: {visit.email}</p>
                          <p>Entry recorded by: {visit.entryRecordedBy || '—'}</p>
                          <p>Exit recorded by: {visit.exitRecordedBy || '—'}</p>
                        </details>
                      </td>

                      <td>{visit.visitorCount}</td>
                      <td>{visit.visitDate}</td>
                      <td>{statusLabel(visit.visitStatus)}</td>
                      <td>{formatTime(visit.entryTime)}</td>
                      <td>{formatTime(visit.exitTime)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {history.totalPages > 0 && (
            <div className="report-buttons pagination">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((value) => value - 1)}
              >
                Previous
              </button>

              <span>Page {history.page} of {history.totalPages}</span>

              <button
                type="button"
                disabled={page >= history.totalPages}
                onClick={() => setPage((value) => value + 1)}
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </section>
  )
}
