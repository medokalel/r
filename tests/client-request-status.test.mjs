// Run: node --test tests/client-request-status.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

function transpile(path) {
  return ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
}

function run(path, requires, extra = {}) {
  const exports = {}
  runInNewContext(transpile(path), {
    exports, Date, JSON, Promise, Number, String, Math, RegExp, Set, Map, Array, Object, Boolean,
    ...extra,
    require: (name) => requires[name] ?? {},
  })
  return exports
}

const quotationsApi = run('../src/lib/api/clientQuotationsApi.ts', {}, {
  localStorage: { getItem: () => null, setItem() {} },
})
const status = run('../src/lib/clientRequestStatus.ts', {
  '@/lib/api/clientQuotationsApi': quotationsApi,
})

const app = (appStatus, id = 'app-1') => ({ id, status: appStatus })

const record = (applicationId, decision) => ({
  quotationId: 'q1',
  applicationId,
  applicationNumber: 'APP-1',
  clientName: 'ISSC',
  organizationId: 'org-1',
  publishedAt: '2026-12-01T10:00:00Z',
  quotation: {
    id: 'q1', quotationNumber: 'QUO-1', status: 'ISSUED', offerEndDate: '2999-01-01',
    currency: 'USD', totalAmount: '100', standardCodesUsed: [], events: [], additionalItems: [],
  },
  ...(decision ? { decision } : {}),
})

test('a request the CAB rejected stays rejected, even with an accepted quotation', () => {
  const app = { id: 'app-1', status: 'REJECTED' }
  const accepted = [{ applicationId: 'app-1', quotationId: 'q-1', status: 'ACCEPTED', acceptedAt: '2026-01-02T00:00:00Z' }]
  assert.equal(status.resolveRequestStatus(app, accepted).status, 'rejected')
  assert.equal(status.resolveRequestStatus(app, []).status, 'rejected')
})

test('an accepted offer reads as Approved, whatever the application status says', () => {
  for (const appStatus of ['QUOTATION_ACCEPTED', 'QUOTATION_ISSUED', 'APPROVED', 'UNDER_REVIEW']) {
    const result = status.resolveRequestStatus(app(appStatus), [record('app-1', { decision: 'accepted' })])
    assert.equal(result.status, 'approved', `application status ${appStatus}`)
    assert.equal(result.quotationId, 'q1')
  }
})

test('the request stays approved after the offer was accepted, not "awaiting offer"', () => {
  const stale = status.resolveRequestStatus(app('APPROVED'), [record('app-1', { decision: 'accepted' })])
  assert.equal(stale.status, 'approved')
})

test('no offer leaves the application status alone', () => {
  assert.equal(status.resolveRequestStatus(app('APPROVED'), []).status, 'approved')
  assert.equal(status.resolveRequestStatus(app('UNDER_REVIEW'), []).status, 'underReview')
  assert.equal(status.resolveRequestStatus(app('REJECTED'), []).status, 'rejected')
  assert.equal(status.resolveRequestStatus(app('DRAFT'), []).status, 'underConstruction')
})

test('an offer that is still open, refused or expired keeps its own label', () => {
  assert.equal(status.resolveRequestStatus(app('QUOTATION_ISSUED'), [record('app-1')]).status, 'quotationIssued')
  assert.equal(
    status.resolveRequestStatus(app('QUOTATION_ACCEPTED'), [record('app-1', { decision: 'rejected' })]).status,
    'quotationRejected',
  )
  assert.equal(
    status.resolveRequestStatus(app('QUOTATION_ISSUED'), [record('app-1', { decision: 'expired' })]).status,
    'quotationExpired',
  )
})

test('another request\'s offer never changes this card', () => {
  const result = status.resolveRequestStatus(app('QUOTATION_ACCEPTED', 'app-2'), [record('app-1', { decision: 'accepted' })])
  assert.equal(result.status, 'quotationAccepted')
})

test('the approved label no longer mentions the offer, in both languages', () => {
  const en = JSON.parse(readFileSync(new URL('../src/i18n/locales/en.json', import.meta.url), 'utf8'))
  const ar = JSON.parse(readFileSync(new URL('../src/i18n/locales/ar.json', import.meta.url), 'utf8'))
  assert.equal(en.certificationRequests.status.approved, 'Approved')
  assert.equal(ar.certificationRequests.status.approved, 'معتمد')
})
