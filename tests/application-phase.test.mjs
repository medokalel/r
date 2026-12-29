// Run: node --test tests/application-phase.test.mjs
// The server decides the phase (application-phase.test.js in the backend); this keeps every phase readable on both sides.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const en = JSON.parse(read('../src/i18n/locales/en.json'))
const ar = JSON.parse(read('../src/i18n/locales/ar.json'))

const STEPS = [
  'draft', 'received', 'underReview', 'informationNeeded', 'rejected',
  'offerPreparing', 'offerSent', 'offerExpired', 'offerRejected',
  'receiptNeeded', 'receiptSent', 'receiptRejected',
  'agreementPreparing', 'agreementSent', 'agreementSigned', 'agreementEnded',
  'planPreparing', 'planSent', 'planObjected', 'planConfirmed', 'auditRunning',
  'reportPreparing', 'reportInReview', 'reportReady',
  'findingsOpen', 'decisionPending', 'certificatePreparing', 'certificateIssued', 'certificateNotActive',
]

test('every phase has its words for the client and for the CAB, in both languages', () => {
  for (const locale of [en, ar]) {
    const titles = STEPS.map((step) => locale.accreditation.phase[step]?.title)
    const cab = STEPS.map((step) => locale.cab.applicationPhase[step])
    assert.ok(titles.every(Boolean) && cab.every(Boolean))
    assert.ok(STEPS.every((step) => locale.accreditation.phase[step].subtitle))
    assert.equal(new Set(titles).size, STEPS.length, 'two phases read the same to the client')
    assert.equal(new Set(cab).size, STEPS.length, 'two phases read the same to the CAB')
  }
})

test('the bar has a label for each of its steps', () => {
  const keys = [...read('../src/lib/applicationPhase.ts').match(/REQUEST_STAGE_KEYS = \[([^\]]+)\]/)[1].matchAll(/'(\w+)'/g)].map((m) => m[1])
  assert.equal(keys.length, 10)
  for (const key of keys) assert.ok(en.clientRequestStages[key] && ar.clientRequestStages[key], key)
})

test('the client page and the CAB page draw the same phase', () => {
  for (const page of ['CertificationRequestFormPage', 'CabApplicationSubmissionPage']) {
    const source = read(`../src/pages/${page}.tsx`)
    assert.match(source, /useApplicationPhase\(applicationId, status, /, page)
    assert.match(source, /<ProcessStepper\s+stage=\{phase\.stage\}/, page)
  }
})
