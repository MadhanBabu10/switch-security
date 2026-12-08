const securityRoutes = require('./security-routes.cjs')
const path = require('node:path')
require('dotenv').config({ path: path.join(__dirname, '.env') })

const express = require('express')
const cors = require('cors')
const bcrypt = require('bcryptjs')
const session = require('express-session')
const { rateLimit } = require('express-rate-limit')
const { db, companyDate } = require('./database.cjs')

const {
  PORT = '3001',
  FRONTEND_ORIGIN,
  SECURITY_EMAIL,
  SECURITY_PASSWORD_HASH,
  SESSION_SECRET,
} = process.env

if (
  !FRONTEND_ORIGIN ||
  !SECURITY_EMAIL ||
  !SECURITY_PASSWORD_HASH?.startsWith('$2') ||
  !SESSION_SECRET ||
  SESSION_SECRET.length < 32
) {
  throw new Error('Check your server/.env settings before starting.')
}

const app = express()

app.disable('x-powered-by')

app.use(cors({
  origin: FRONTEND_ORIGIN,
  credentials: true,
}))

app.use((req, res, next) => {
  if (
    ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) &&
    req.get('origin') !== FRONTEND_ORIGIN
  ) {
    return res.status(403).json({
      message: 'Request origin not allowed.',
    })
  }

  next()
})

app.use(express.json({ limit: '10kb' }))

// Login sessions remain temporary during local development.
// Visitor passes and gate records are stored in SQLite.
app.use(session({
  name: 'switch.sid',
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: false,
    maxAge: 8 * 60 * 60 * 1000,
  },
}))

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: 'Too many attempts. Try again in 15 minutes.',
  },
})

function requireSecurity(req, res, next) {
  if (req.session.user?.role !== 'security') {
    return res.status(401).json({
      message: 'Please sign in as security.',
    })
  }

  next()
}

function validToken(token) {
  return (
    typeof token === 'string' &&
    /^[a-f0-9]{64}$/.test(token)
  )
}

function getPass(token) {
  return db.prepare(`
    SELECT *
    FROM visitor_passes
    WHERE token = ?
  `).get(token)
}

function rejectRequest(status, message) {
  const error = new Error(message)
  error.status = status
  error.publicMessage = message
  throw error
}

// Save the movement and audit event together.
// If either operation fails, neither change is committed.
function recordMovement(token, action, securityUserId) {
  db.exec('BEGIN IMMEDIATE')

  try {
    const pass = getPass(token)

    if (!pass) {
      rejectRequest(404, 'Pass not found.')
    }

    if (action === 'entry') {
      if (pass.exitTime) {
        rejectRequest(409, 'This visit is already completed.')
      }

      if (pass.entryTime) {
        rejectRequest(409, 'Entry has already been recorded.')
      }

      if (pass.approvalStatus !== 'approved') {
        rejectRequest(403, 'This visit is not approved.')
      }

      if (pass.visitDate !== companyDate()) {
        rejectRequest(403, 'Pass not valid for today.')
      }
    } else {
      if (!pass.entryTime) {
        rejectRequest(409, 'Record entry before recording exit.')
      }

      if (pass.exitTime) {
        rejectRequest(409, 'Exit has already been recorded.')
      }
    }

    const recordedAt = new Date().toISOString()

    if (action === 'entry') {
      db.prepare(`
        UPDATE visitor_passes
        SET entryTime = ?, entryRecordedBy = ?
        WHERE token = ?
      `).run(recordedAt, securityUserId, token)
    } else {
      db.prepare(`
        UPDATE visitor_passes
        SET exitTime = ?, exitRecordedBy = ?
        WHERE token = ?
      `).run(recordedAt, securityUserId, token)
    }

    db.prepare(`
      INSERT INTO gate_events (
        passToken,
        eventType,
        recordedAt,
        securityUserId
      )
      VALUES (?, ?, ?, ?)
    `).run(token, action, recordedAt, securityUserId)

    const updatedPass = getPass(token)

    db.exec('COMMIT')

    return updatedPass
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

// Backend health
app.get('/api/health', (req, res) => {
  db.prepare('SELECT 1').get()

  res.json({
    message: 'Security backend is running.',
    database: 'connected',
  })
})

// Security login
app.post('/api/login', loginLimiter, async (req, res, next) => {
  try {
    const { email, password } = req.body || {}

    if (
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      !email.trim() ||
      !password ||
      email.length > 254 ||
      Buffer.byteLength(password, 'utf8') > 72
    ) {
      return res.status(400).json({
        message: 'Enter a valid email and password.',
      })
    }

    const passwordMatches = await bcrypt.compare(
      password,
      SECURITY_PASSWORD_HASH
    )

    if (
      email.trim().toLowerCase() !== SECURITY_EMAIL.trim().toLowerCase() ||
      !passwordMatches
    ) {
      return res.status(401).json({
        message: 'Incorrect email or password.',
      })
    }

    req.session.regenerate((error) => {
      if (error) return next(error)

      req.session.user = {
        id: 'security-1',
        email: SECURITY_EMAIL,
        role: 'security',
      }

      req.session.save((error) => {
        if (error) return next(error)

        res.json({
          user: req.session.user,
        })
      })
    })
  } catch (error) {
    next(error)
  }
})

// Current security user
app.get('/api/me', requireSecurity, (req, res) => {
  res.json({
    user: req.session.user,
  })
})

// Logout
app.post('/api/logout', (req, res, next) => {
  req.session.destroy((error) => {
    if (error) return next(error)

    res.clearCookie('switch.sid', { path: '/' })

    res.json({
      message: 'Signed out.',
    })
  })
})

// Sample pass from the database: development only
app.get('/api/demo-pass', requireSecurity, (req, res) => {
  const pass = db.prepare(`
    SELECT *
    FROM visitor_passes
    WHERE requestId LIKE 'DEMO-%'
    ORDER BY createdAt DESC, requestId DESC
    LIMIT 1
  `).get()

  if (!pass) {
    return res.status(404).json({
      message: 'Sample pass not found.',
    })
  }

  res.json({ pass })
})

// Verify a scanned QR token
app.post('/api/passes/verify', requireSecurity, (req, res) => {
  const { token } = req.body || {}

  if (!validToken(token)) {
    return res.status(400).json({
      message: 'Invalid pass format.',
    })
  }

  const pass = getPass(token)

  if (!pass) {
    return res.status(404).json({
      message: 'Pass not found.',
    })
  }

  if (pass.exitTime) {
    return res.status(409).json({
      message: 'This visit is completed. The pass cannot be reused.',
    })
  }

  // New entry requires approval and the correct date.
  // Already-entered groups can still scan out after midnight.
  if (!pass.entryTime) {
    if (pass.approvalStatus !== 'approved') {
      return res.status(403).json({
        message: 'This visit is not approved.',
      })
    }

    if (pass.visitDate !== companyDate()) {
      return res.status(403).json({
        message: 'Pass not valid for today.',
      })
    }
  }

  res.json({ pass })
})

// Record group entry
app.post('/api/passes/check-in', requireSecurity, (req, res, next) => {
  try {
    const { token } = req.body || {}

    if (!validToken(token)) {
      return res.status(400).json({
        message: 'Invalid pass format.',
      })
    }

    const pass = recordMovement(
      token,
      'entry',
      req.session.user.id
    )

    res.json({
      message: 'Group entry recorded successfully.',
      pass,
    })
  } catch (error) {
    next(error)
  }
})

// Record group exit
app.post('/api/passes/check-out', requireSecurity, (req, res, next) => {
  try {
    const { token } = req.body || {}

    if (!validToken(token)) {
      return res.status(400).json({
        message: 'Invalid pass format.',
      })
    }

    const pass = recordMovement(
      token,
      'exit',
      req.session.user.id
    )

    res.json({
      message: 'Group exit recorded successfully.',
      pass,
    })
  } catch (error) {
    next(error)
  }
})
app.use('/api/security', requireSecurity, securityRoutes)


// Error handler
app.use((error, req, res, next) => {
  console.error(error.message)

  if (error.publicMessage) {
    return res.status(error.status).json({
      message: error.publicMessage,
    })
  }

  const status = error.status === 400 ? 400 : 500

  res.status(status).json({
    message: status === 400
      ? 'Invalid request data.'
      : 'Server error. Please try again.',
  })
})

// Start backend
app.listen(Number(PORT), '127.0.0.1', () => {
  console.log(`Security backend: http://localhost:${PORT}`)
  console.log('SQLite database connected.')
})