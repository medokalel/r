// Run: node --test tests/notifications.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

function makeStorage() {
  const map = new Map()
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)) }
}

/** Loads the real notifications API with a stubbed backend, session, plan notices and routes. */
function load({ rows = [], plans = [], client = true, userId = 'u1', storage = makeStorage() } = {}) {
  const exports = {}
  const calls = { plans: 0 }
  const path = (name) => (...a) => `${name}(${a.filter(Boolean).join(',')})`
  const source = readFileSync(new URL('../src/lib/api/notificationsApi.ts', import.meta.url), 'utf8')
  runInNewContext(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, {
    exports, localStorage: storage, Date, JSON, Promise, Object, Math,
    require: (d) => {
      if (d === '@/lib/api/authorizedClient') return { authorizedRequest: async () => rows }
      if (d === '@/lib/api/clientNotificationsApi') return { listClientPlanNotifications: async () => { calls.plans++; return plans } }
      if (d === '@/lib/authStorage') return { getAuthSession: () => ({ user: { id: userId } }), isAuditClientSession: () => client }
      if (d === '@/lib/routes') {
        return {
          ROUTES: { certificationRequests: '/certification-requests' },
          cabApplicationInformationRequiredPath: path('cabInfo'),
          cabApplicationQuotationPath: path('cabQuotation'),
          cabApplicationReviewPath: path('cabReview'),
          cabCertificationAgreementDetailsPath: path('cabAgreement'),
          clientAgreementDetailsPath: path('clientAgreement'),
          clientQuotationPath: path('clientQuotation'),
        }
      }
      return {}
    },
  })
  return { api: exports, calls, storage }
}

const row = (kind, over = {}) => ({ id: `${kind}:1:1`, kind, entityId: 'E1', applicationId: 'A1', reference: 'R1', occurredAt: '2026-01-01T00:00:00Z', pending: false, ...over })

test('an audit client notification opens the offer, the agreement or the requests page', () => {
  const { api } = load()
  const to = (kind) => api.notificationPath(row(kind), true)
  assert.equal(to('quotationIssued'), 'clientQuotation(E1)')
  assert.equal(to('quotationComment'), 'clientQuotation(E1)')
  assert.equal(to('agreementSent'), 'clientAgreement(E1)')
  assert.equal(to('agreementActive'), 'clientAgreement(E1)')
  for (const kind of ['applicationApproved', 'applicationRejected', 'informationRequested']) assert.equal(to(kind), '/certification-requests')
})

test('a CAB notification opens the review, the quotation, the agreement or the information request', () => {
  const { api } = load()
  const to = (kind) => api.notificationPath(row(kind), false)
  assert.equal(to('applicationSubmitted'), 'cabReview(E1)')
  assert.equal(to('agreementSigned'), 'cabAgreement(E1)')
  assert.equal(to('informationResponded'), 'cabInfo(A1)')
  for (const kind of ['quotationAccepted', 'quotationRejected', 'quotationComment']) assert.equal(to(kind), 'cabQuotation(A1)')
})

test('the audit client list adds the reschedule notices (the service reports sent plans) and is newest first; the CAB list does not', async () => {
  const plans = [
    { id: 'plan-1', kind: 'planRescheduled', reference: 'AP-1', targetPath: '/plan', occurredAt: '2026-03-01T00:00:00Z' },
    { id: 'plan-2', kind: 'planSent', reference: 'AP-1', targetPath: '/plan', occurredAt: '2026-02-01T00:00:00Z' },
  ]
  const client = load({ rows: [row('quotationIssued', { pending: true })], plans })
  const list = Array.from(await client.api.listNotifications())
  assert.deepEqual(list.map((n) => n.id), ['plan-1', 'quotationIssued:1:1'])
  assert.equal(list[0].pending, false)
  assert.equal(list[0].targetPath, '/plan')
  const cab = load({ rows: [row('applicationSubmitted')], plans, client: false })
  assert.equal((await cab.api.listNotifications()).length, 1)
  assert.equal(cab.calls.plans, 0)
})

test('read state: opening one marks only it, mark all marks the rest, and it is kept per user', async () => {
  const storage = makeStorage()
  const rows = [row('quotationIssued', { id: 'a' }), row('agreementSent', { id: 'b' })]
  const me = load({ rows, storage })
  assert.equal((await me.api.listNotifications()).filter((n) => !n.readAt).length, 2)
  me.api.markNotificationRead('a')
  assert.deepEqual(Array.from((await me.api.listNotifications()).filter((n) => !n.readAt), (n) => n.id), ['b'])
  me.api.markAllNotificationsRead(await me.api.listNotifications())
  assert.equal((await me.api.listNotifications()).filter((n) => !n.readAt).length, 0)
  const someoneElse = load({ rows, storage, userId: 'u2' })
  assert.equal((await someoneElse.api.listNotifications()).filter((n) => !n.readAt).length, 2)
})

test('every notification the server can send has a text in English and Arabic', () => {
  const source = readFileSync(new URL('../src/lib/api/notificationsApi.ts', import.meta.url), 'utf8')
  const tasks = readFileSync(new URL('../src/lib/api/memberApi.ts', import.meta.url), 'utf8')
  const kindsIn = (text, from, to) => [...text.slice(text.indexOf(from), text.indexOf(to, text.indexOf(from))).matchAll(/'(\w+)'/g)].map((m) => m[1])
  for (const lang of ['en', 'ar']) {
    const locale = JSON.parse(readFileSync(new URL(`../src/i18n/locales/${lang}.json`, import.meta.url), 'utf8'))
    const missing = [
      ...kindsIn(source, 'export type NotificationKind', 'export interface').filter((k) => k !== 'kind' && !locale.notifications.items[k]),
      ...kindsIn(tasks, 'export interface MemberTask', 'id: string').filter((k) => !locale.memberAccess.tasks[k]),
    ]
    assert.deepEqual(missing, [], lang)
  }
})
