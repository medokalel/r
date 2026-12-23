// Run: node --test tests/client-notifications-dedupe.test.mjs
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

const routes = {
  ROUTES: { certificationRequests: '/client/certification-requests' },
  certificationRequestFormPath: (id, view) => `/client/certification-request/new?id=${id}&view=${view}`,
  clientQuotationPath: (id) => `/client/offers/${id}`,
  clientAgreementDetailsPath: (id) => `/client/agreements/${id}`,
  clientAuditPlanPath: (id) => `/client/audits/${id}`,
  clientAuditReportPath: (id) => `/client/audits/${id}/report`,
  clientFindingPath: (id) => `/client/findings/${id}`,
  cabApplicationInformationRequiredPath: (id) => `/cab/applications/${id}/information`,
  cabApplicationQuotationPath: (id) => `/cab/applications/${id}/quotation`,
  cabApplicationReviewPath: (id) => `/cab/applications/${id}/review`,
  cabCertificationAgreementDetailsPath: (id) => `/cab/agreements/${id}`,
  cabBuildAuditPlanPath: (id) => `/cab/audit-plans/${id}`,
  cabDecisionPath: (id) => `/cab/decisions/${id}`,
}

function loadNotifications({ rows = [], plans = [] }) {
  return run('../src/lib/api/notificationsApi.ts', {
    '@/lib/api/authorizedClient': { authorizedRequest: async () => rows },
    '@/lib/api/clientNotificationsApi': { listClientPlanNotifications: async () => plans },
    '@/lib/authStorage': { isAuditClientSession: () => true, getAuthSession: () => null },
    '@/lib/routes': routes,
  }, { localStorage: { getItem: () => null, setItem() {} } })
}

test('an event that arrives from the service and the plan history is shown once', async () => {
  const api = loadNotifications({
    rows: [{ id: 'evt-1', kind: 'auditPlanSent', entityId: 'plan-1', reference: 'AUD-0001', occurredAt: '2026-12-20T09:00:00Z', pending: true }],
    plans: [{ id: 'evt-1', reference: 'AUD-0001', kind: 'planRescheduled', occurredAt: '2026-12-20T09:00:00Z', targetPath: '/client/audits/plan-1' }],
  })
  const list = await api.listNotifications()
  assert.equal(list.length, 1)
  assert.equal(list[0].id, 'evt-1')
})

test('the same event under two different ids is shown once', async () => {
  // The two sources do not share an id space: an event can arrive from the service
  // and from the plan history with different ids. Identity is the kind, the
  // reference and the moment.
  // Only planRescheduled rows come from the plan source, so the pair has to be a
  // reschedule for the filter to let it through at all.
  const api = loadNotifications({
    rows: [{ id: 'svc-9', kind: 'planRescheduled', entityId: 'plan-1', reference: 'AUD-0001', occurredAt: '2026-12-20T09:00:00Z', pending: false }],
    plans: [{ id: 'plan-9', reference: 'AUD-0001', kind: 'planRescheduled', occurredAt: '2026-12-20T09:00:00Z', targetPath: '/client/audits/plan-1' }],
  })
  const list = await api.listNotifications()
  assert.equal(list.length, 1)
  // The service's row is the one kept.
  assert.equal(list[0].id, 'svc-9')
})

test('two different events in the same second read as one, the known cost', async () => {
  // The service reports no finer time than the second, so two events of the same kind
  // on the same reference in the same second are indistinguishable. Pinned so the
  // behaviour is a decision rather than a surprise.
  const api = loadNotifications({
    rows: [
      { id: 'svc-1', kind: 'planRescheduled', entityId: 'plan-1', reference: 'AUD-0001', occurredAt: '2026-12-20T09:00:00Z', pending: false },
      { id: 'svc-2', kind: 'planRescheduled', entityId: 'plan-2', reference: 'AUD-0001', occurredAt: '2026-12-20T09:00:00Z', pending: false },
    ],
  })
  const list = await api.listNotifications()
  assert.equal(list.length, 1)
})

test('two different events are both kept', async () => {
  const api = loadNotifications({
    rows: [{ id: 'evt-1', kind: 'auditPlanSent', entityId: 'plan-1', reference: 'AUD-0001', occurredAt: '2026-12-20T09:00:00Z', pending: true }],
    plans: [{ id: 'evt-2', reference: 'AUD-0001', kind: 'planRescheduled', occurredAt: '2026-12-21T09:00:00Z', targetPath: '/client/audits/plan-1' }],
  })
  const list = await api.listNotifications()
  assert.equal(list.map((item) => item.id).join(','), 'evt-2,evt-1')
})
