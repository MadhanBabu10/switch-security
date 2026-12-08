const crypto = require('node:crypto')
const { db, companyDate } = require('./database.cjs')

const requestId = `DEMO-${crypto.randomUUID()}`
const token = crypto.randomBytes(32).toString('hex')
const visitDate = companyDate()

try {
  db.prepare(`
    INSERT INTO visitor_passes (
      token, requestId, companyName, vendorName, mobile,
      visitorCount, purpose, personToMeet, department,
      email, visitDate, approvalStatus, createdAt
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    token,
    requestId,
    'ABC Services',
    'Today Test Visitor',
    '9000000000',
    3,
    'Security application testing',
    'Maintenance Manager',
    'Maintenance',
    'visitor@example.com',
    visitDate,
    'approved',
    new Date().toISOString()
  )

  console.log('New test pass created.')
  console.log('Request ID:', requestId)
  console.log('Visit date:', visitDate)
  console.log('Visitors: 3')
} finally {
  db.close()
}