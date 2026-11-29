// Run: node --test tests/client-quotations.test.mjs
// The audit client's quotation API talks to the backend (which scopes quotations to the client's own
// organization and enforces who may decide); these tests stub that backend and check the requests.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

function load(handler = async () => ({})) {
  const calls = []
  class ApiError extends Error {
    constructor(message, status) {
      super(message)
      this.status = status
    }
  }
  const exports = {}
  const source = readFileSync(new URL('../src/lib/api/clientQuotationsApi.ts', import.meta.url), 'utf8')
  runInNewContext(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, {
    exports, Date, JSON, Promise, encodeURIComponent, Number,
    require: (dependency) => {
      if (dependency === '@/lib/api/client') return { ApiError }
      if (dependency === '@/lib/api/authorizedClient') {
        return {
          authorizedRequest: async (path, init) => {
            calls.push({ path, method: init?.method ?? 'GET', body: init?.body ? JSON.parse(init.body) : undefined })
            return handler(path, init, ApiError)
          },
        }
      }
      return {}
    },
  })
  return { api: exports, calls, ApiError }
}

const quotation = (over = {}) => ({
  id: 'q-1', quotationNumber: 'QUO-1', status: 'ISSUED', offerEndDate: '2999-01-01',
  currency: 'USD', totalAmount: '100', standardCodesUsed: ['ISO_9001'], events: [], additionalItems: [], ...over,
})
const record = (over = {}, q = {}) => ({ quotationId: 'q-1', publishedAt: '2026-01-01T00:00:00Z', quotation: quotation(q), ...over })

test('the offers list and one offer are read from the client endpoints', async () => {
  const { api, calls } = load(async (path) => (path === '/client/quotations' ? [record()] : record()))
  assert.equal((await api.listClientQuotations()).length, 1)
  assert.equal((await api.getClientQuotation('q 1')).quotationId, 'q-1')
  assert.deepEqual(calls.map((c) => c.path), ['/client/quotations', '/client/quotations/q%201'])
})

test('an offer that is missing or belongs to another client reads as null (404), other errors surface', async () => {
  const missing = load(async (_p, _i, ApiError) => { throw new ApiError('Quotation not found.', 404) })
  assert.equal(await missing.api.getClientQuotation('q-9'), null)
  assert.equal(await missing.api.getClientQuotation(''), null)
  const down = load(async (_p, _i, ApiError) => { throw new ApiError('boom', 500) })
  await assert.rejects(down.api.getClientQuotation('q-1'), /boom/)
})

test('accept and reject post the decision; a rejection sends the trimmed reason as the note', async () => {
  const { api, calls } = load(async () => record())
  await api.acceptClientQuotation('q-1')
  await api.rejectClientQuotation('q-1', '  The price is above our budget.  ')
  assert.deepEqual(calls.map((c) => [c.method, c.path]), [['POST', '/client/quotations/q-1/accept'], ['POST', '/client/quotations/q-1/reject']])
  assert.deepEqual(calls[1].body, { note: 'The price is above our budget.' })
})

test('a refused decision (already decided or expired) is thrown to the page, not swallowed', async () => {
  const { api } = load(async (_p, _i, ApiError) => { throw new ApiError('This quotation has already been decided.', 409) })
  await assert.rejects(api.acceptClientQuotation('q-1'), /already been decided/)
})

test('comments use the client path for the client and the CAB path for the CAB, and send the trimmed body', async () => {
  const { api, calls } = load(async () => [])
  await api.listQuotationComments('client', 'q-1')
  await api.listQuotationComments('cab', 'q-1')
  await api.addQuotationComment('client', 'q-1', '  hello  ')
  await api.addQuotationComment('cab', 'q-1', 'hi')
  assert.deepEqual(calls.map((c) => `${c.method} ${c.path}`), [
    'GET /client/quotations/q-1/comments',
    'GET /cab/quotations/q-1/comments',
    'POST /client/quotations/q-1/comments',
    'POST /cab/quotations/q-1/comments',
  ])
  assert.deepEqual(calls[2].body, { body: 'hello' })
})

test('the client state follows the decision, the status and the offer end date', () => {
  const { api } = load()
  assert.equal(api.getClientQuotationState(record()), 'pending')
  assert.equal(api.getClientQuotationState(record({}, { offerEndDate: '2000-01-01' })), 'expired')
  assert.equal(api.getClientQuotationState(record({}, { status: 'ACCEPTED' })), 'accepted')
  assert.equal(api.getClientQuotationState(record({}, { status: 'REJECTED' })), 'rejected')
  assert.equal(api.getClientQuotationState(record({ decision: { decision: 'rejected', at: 'x' } })), 'rejected')
  assert.equal(api.isQuotationExpired(quotation({ offerEndDate: null })), false)
})

test('the rejection reason minimum matches the backend rule', () => {
  assert.equal(load().api.QUOTATION_REJECTION_REASON_MIN_LENGTH, 10)
})
