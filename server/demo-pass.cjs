// Development data only. Real passes will come from the database.
const crypto = require('node:crypto')

function companyDate() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())

  const value = (type) => parts.find((part) => part.type === type).value

  return `${value('year')}-${value('month')}-${value('day')}`
}

const demoPass = {
  token: crypto.randomBytes(32).toString('hex'),
  requestId: 'DEMO-001',
  companyName: 'ABC Services',
  vendorName: 'Demo Visitor',
  mobile: '9000000000',
  visitorCount: 3,
  purpose: 'Equipment maintenance',
  personToMeet: 'Maintenance Manager',
  department: 'Maintenance',
  email: 'visitor@example.com',
  visitDate: companyDate(),
  approvalStatus: 'approved',
  entryTime: null,
  exitTime: null,
}

module.exports = { demoPass, companyDate }