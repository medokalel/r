// Run: node --test tests/client-activity-history.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const compile = (code) =>
  ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText

/**
 * Loads the real quotation API and dashboard API. The backend is stubbed: like the real one it answers
 * with the offers of the signed-in client's organization only.
 */
function load(planNotifications = []) {
  const state = { session: null, offers: {} }
  const quotations = {}
  runInNewContext(compile(read('src/lib/api/clientQuotationsApi.ts')), {
    exports: quotations, Date, JSON, Promise, encodeURIComponent, Number,
    require: (d) => {
      if (d === '@/lib/api/authorizedClient') return { authorizedRequest: async () => state.offers[state.session.organization.id] ?? [] }
      if (d === '@/lib/api/client') return { ApiError: class extends Error {} }
      return {}
    },
  })
  const dashboard = {}
  runInNewContext(compile(read('src/lib/api/dashboardApi.ts')), {
    exports: dashboard, Date, Promise, setTimeout,
    require: (d) => {
      if (d === '@/lib/api/clientQuotationsApi') return quotations
      if (d === '@/lib/api/clientNotificationsApi') return { listClientPlanNotifications: async () => planNotifications }
      return {}
    },
  })
  return { state, dashboard }
}

const offer = (id, over = {}) => ({
  quotationId: id, publishedAt: '2026-01-01T00:00:00.000Z',
  quotation: { quotationNumber: `QUO-${id}`, status: 'ISSUED' }, ...over,
})
const names = (feed) => Array.from(feed, (a) => a.entityName)

test('feed holds only real events, newest first, with no placeholder entries', async () => {
  const { state, dashboard } = load([
    { id: 'p1', kind: 'planSent', reference: 'AP-1', occurredAt: '2020-01-01T00:00:00.000Z' },
  ])
  state.session = { organization: { id: 'org-1' } }
  state.offers['org-1'] = [offer('1')]
  const feed = await dashboard.getDashboardActivities()
  assert.equal(feed.length, 2)
  assert.deepEqual(names(feed).sort(), ['AP-1', 'QUO-1'])
  assert.ok(!Array.from(feed).some((a) => ['Food Solutions Company', 'Arab Factory', 'Food factory'].includes(a.entityName)))
  const times = Array.from(feed, (a) => new Date(a.occurredAt).getTime())
  assert.deepEqual(times, [...times].sort((a, b) => b - a))
})

test('a client with no events gets an empty feed', async () => {
  const { state, dashboard } = load()
  state.session = { organization: { id: 'org-1' } }
  assert.equal((await dashboard.getDashboardActivities()).length, 0)
})

test('an offer shows as issued and then as the client\'s own decision', async () => {
  const { state, dashboard } = load()
  state.session = { organization: { id: 'org-1' } }
  state.offers['org-1'] = [offer('1', { decision: { decision: 'accepted', at: '2026-02-01T00:00:00.000Z' } })]
  const feed = Array.from(await dashboard.getDashboardActivities())
  assert.deepEqual(feed.map((a) => a.type).sort(), ['quotationAccepted', 'quotationIssued'])
})

test('each client\'s feed shows only the offers the backend returns for their organization', async () => {
  const { state, dashboard } = load()
  state.offers['org-1'] = [offer('mine')]
  state.offers['org-2'] = [offer('theirs')]
  state.session = { organization: { id: 'org-1' } }
  assert.deepEqual(names(await dashboard.getDashboardActivities()), ['QUO-mine'])
  state.session = { organization: { id: 'org-2' } }
  assert.deepEqual(names(await dashboard.getDashboardActivities()), ['QUO-theirs'])
})
