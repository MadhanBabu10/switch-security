const path = require('node:path')
const fs = require('node:fs')
const crypto = require('node:crypto')
const { DatabaseSync } = require('node:sqlite')

const dataDirectory = path.join(__dirname, 'data')
fs.mkdirSync(dataDirectory, { recursive: true })

const databasePath = path.join(dataDirectory, 'security.db')
const db = new DatabaseSync(databasePath)

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;

  CREATE TABLE IF NOT EXISTS visitor_passes (
    token TEXT PRIMARY KEY,
    requestId TEXT NOT NULL UNIQUE,
    companyName TEXT NOT NULL,
    vendorName TEXT NOT NULL,
    mobile TEXT NOT NULL,
    visitorCount INTEGER NOT NULL CHECK (visitorCount > 0),
    purpose TEXT NOT NULL,
    personToMeet TEXT NOT NULL,
    department TEXT NOT NULL,
    email TEXT NOT NULL,
    visitDate TEXT NOT NULL,
    approvalStatus TEXT NOT NULL
      CHECK (approvalStatus IN ('pending', 'approved', 'rejected', 'cancelled')),
    entryTime TEXT,
    exitTime TEXT,
    entryRecordedBy TEXT,
    exitRecordedBy TEXT,
    createdAt TEXT NOT NULL,
    CHECK (exitTime IS NULL OR entryTime IS NOT NULL)
  );

  CREATE INDEX IF NOT EXISTS idx_pass_visit_date
    ON visitor_passes (visitDate);

  CREATE TABLE IF NOT EXISTS gate_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    passToken TEXT NOT NULL,
    eventType TEXT NOT NULL CHECK (eventType IN ('entry', 'exit')),
    recordedAt TEXT NOT NULL,
    securityUserId TEXT NOT NULL,
    FOREIGN KEY (passToken) REFERENCES visitor_passes(token),
    UNIQUE (passToken, eventType)
  );
`)

function companyDate() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())

  const value = (type) => {
    return parts.find((part) => part.type === type).value
  }

  return `${value('year')}-${value('month')}-${value('day')}`
}

// Insert the development pass only once.
// Restarting the backend will not reset its token or recorded times.
const existingDemoPass = db.prepare(`
  SELECT token
  FROM visitor_passes
  WHERE requestId = ?
`).get('DEMO-001')

if (!existingDemoPass) {
  db.prepare(`
    INSERT INTO visitor_passes (
      token,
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
      createdAt
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    crypto.randomBytes(32).toString('hex'),
    'DEMO-001',
    'ABC Services',
    'Demo Visitor',
    '9000000000',
    3,
    'Equipment maintenance',
    'Maintenance Manager',
    'Maintenance',
    'visitor@example.com',
    companyDate(),
    'approved',
    new Date().toISOString()
  )
}

module.exports = {
  db,
  companyDate,
  databasePath,
}