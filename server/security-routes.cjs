const express = require('express')
const { db, companyDate } = require('./database.cjs')

const router = express.Router()

router.get('/summary', (req, res) => {
  const today = companyDate()

  const summary = db.prepare(`
    SELECT
      COUNT(
        CASE WHEN date(entryTime, '+330 minutes') = ?
        THEN 1 END
      ) AS entryGroups,

      COALESCE(SUM(
        CASE WHEN date(entryTime, '+330 minutes') = ?
        THEN visitorCount ELSE 0 END
      ), 0) AS entryVisitors,

      COUNT(
        CASE WHEN date(exitTime, '+330 minutes') = ?
        THEN 1 END
      ) AS exitGroups,

      COALESCE(SUM(
        CASE WHEN date(exitTime, '+330 minutes') = ?
        THEN visitorCount ELSE 0 END
      ), 0) AS exitVisitors,

      COUNT(
        CASE WHEN entryTime IS NOT NULL AND exitTime IS NULL
        THEN 1 END
      ) AS insideGroups,

      COALESCE(SUM(
        CASE WHEN entryTime IS NOT NULL AND exitTime IS NULL
        THEN visitorCount ELSE 0 END
      ), 0) AS insideVisitors

    FROM visitor_passes
  `).get(today, today, today, today)

  res.json({
    date: today,
    timeZone: 'Asia/Kolkata',
    summary,
  })
})

function validDate(value) {
  if (typeof value !== 'string') return false
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false

  const parsed = new Date(`${value}T00:00:00Z`)

  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  )
}

router.get('/history', (req, res) => {
  const {
    startDate = '',
    endDate = '',
    status = 'all',
    page = '1',
  } = req.query

  if (
    typeof startDate !== 'string' ||
    typeof endDate !== 'string' ||
    typeof status !== 'string' ||
    typeof page !== 'string'
  ) {
    return res.status(400).json({
      message: 'Invalid history filters.',
    })
  }

  if (
    (startDate && !validDate(startDate)) ||
    (endDate && !validDate(endDate))
  ) {
    return res.status(400).json({
      message: 'Use valid dates in YYYY-MM-DD format.',
    })
  }

  if (startDate && endDate && startDate > endDate) {
    return res.status(400).json({
      message: 'Start date cannot be after end date.',
    })
  }

  if (!['all', 'not-entered', 'inside', 'checked-out'].includes(status)) {
    return res.status(400).json({
      message: 'Invalid visit status.',
    })
  }

  if (!/^[1-9]\d*$/.test(page)) {
    return res.status(400).json({
      message: 'Invalid page number.',
    })
  }

  const pageNumber = Number(page)
  const pageSize = 20
  const offset = (pageNumber - 1) * pageSize

  if (
    !Number.isSafeInteger(pageNumber) ||
    !Number.isSafeInteger(offset)
  ) {
    return res.status(400).json({
      message: 'Page number is too large.',
    })
  }

  const conditions = []
  const parameters = []

  if (startDate) {
    conditions.push('visitDate >= ?')
    parameters.push(startDate)
  }

  if (endDate) {
    conditions.push('visitDate <= ?')
    parameters.push(endDate)
  }

  if (status === 'not-entered') {
    conditions.push('entryTime IS NULL')
  } else if (status === 'inside') {
    conditions.push('entryTime IS NOT NULL AND exitTime IS NULL')
  } else if (status === 'checked-out') {
    conditions.push('exitTime IS NOT NULL')
  }

  const whereClause = conditions.length
    ? `WHERE ${conditions.join(' AND ')}`
    : ''

  const totals = db.prepare(`
    SELECT
      COUNT(*) AS totalRequests,
      COALESCE(SUM(visitorCount), 0) AS totalVisitors
    FROM visitor_passes
    ${whereClause}
  `).get(...parameters)

  const records = db.prepare(`
    SELECT
      requestId,
      companyName,
      vendorName,
      mobile,
      visitorCount,
      purpose,
      personToMeet,
      department,
      email,
      visitDate,
      approvalStatus,
      entryTime,
      exitTime,
      entryRecordedBy,
      exitRecordedBy,
      CASE
        WHEN exitTime IS NOT NULL THEN 'checked-out'
        WHEN entryTime IS NOT NULL THEN 'inside'
        ELSE 'not-entered'
      END AS visitStatus
    FROM visitor_passes
    ${whereClause}
    ORDER BY visitDate DESC, createdAt DESC, requestId DESC
    LIMIT ? OFFSET ?
  `).all(...parameters, pageSize, offset)

  res.json({
    records,
    totalRequests: totals.totalRequests,
    totalVisitors: totals.totalVisitors,
    page: pageNumber,
    pageSize,
    totalPages: Math.ceil(totals.totalRequests / pageSize),
  })
})

module.exports = router