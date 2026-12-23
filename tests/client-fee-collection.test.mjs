// Run: node --test tests/client-fee-collection.test.mjs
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

const fees = run('../src/lib/clientFees.ts', {})

const application = (status, orderNumber = 'CASCO-N-QMS-050-26') => ({
  id: `app-${orderNumber}`,
  status,
  orderNumber,
  legalInfo: { organizationName: 'ISSC' },
})

const invoice = (orderNumber, status) => ({ id: `inv-${orderNumber}-${status}`, orderNumber, status, email: 'a@b.co' })

/** The dashboard data layer with the client's applications and invoices behind it. */
function loadDashboard({ applications = [], invoices = [], invoicesFail = false }) {
  return run('../src/lib/api/dashboardApi.ts', {
    '@/lib/routes': {
      ROUTES: { quotations: '/client/offers', certificationRequests: '/client/certification-requests' },
      certificationRequestFormPath: (id, view) => `/client/certification-request/new?id=${id}&view=${view}`,
    },
    '@/lib/api/clientNotificationsApi': { listClientPlanNotifications: async () => [] },
    '@/lib/api/clientCertificatesApi': { listClientCertificates: async () => [] },
    '@/lib/api/certificationApplicationApi': { listApplications: async () => applications },
    '@/lib/api/usersApi': { getUsersStats: async () => ({ total: 1 }) },
    '@/lib/api/clientQuotationsApi': { listClientQuotationActivities: async () => [] },
    '@/lib/api/invoicesApi': {
      listInvoices: async (params = {}) => {
        if (invoicesFail) throw new Error('billing is down')
        const items = invoices.filter((item) => !params.status || item.status === params.status)
        return { items, total: items.length, page: 1, limit: params.limit ?? 10, totalPages: 1 }
      },
    },
    '@/lib/clientFees': fees,
  })
}

const feeTasks = (tasks) => tasks.filter((task) => task.taskType === 'feeCollection')

test('a paid invoice takes the fee task off the dashboard', async () => {
  const dashboard = loadDashboard({
    applications: [application('QUOTATION_ACCEPTED')],
    invoices: [invoice('CASCO-N-QMS-050-26', 'PAYMENT_MADE')],
  })
  assert.deepEqual(feeTasks(await dashboard.getDashboardTasks()), [])
})

test('an unpaid invoice keeps the fee task, pending', async () => {
  const dashboard = loadDashboard({
    applications: [application('QUOTATION_ACCEPTED')],
    invoices: [invoice('CASCO-N-QMS-050-26', 'PENDING')],
  })
  const tasks = feeTasks(await dashboard.getDashboardTasks())
  assert.equal(tasks.length, 1)
  assert.equal(tasks[0].taskType, 'feeCollection')
  assert.equal(tasks[0].status, 'pending')
  assert.equal(tasks[0].companyCode, 'CASCO-N-QMS-050-26')
})

test('an overdue invoice is urgent', async () => {
  const dashboard = loadDashboard({
    applications: [application('QUOTATION_ACCEPTED')],
    invoices: [invoice('CASCO-N-QMS-050-26', 'OVERDUE')],
  })
  const tasks = feeTasks(await dashboard.getDashboardTasks())
  assert.equal(tasks.length, 1)
  assert.equal(tasks[0].status, 'urgent')
})

test('an accepted offer with no invoice at all keeps the fee task', async () => {
  const dashboard = loadDashboard({
    applications: [application('QUOTATION_ACCEPTED')],
    invoices: [],
  })
  const tasks = feeTasks(await dashboard.getDashboardTasks())
  assert.equal(tasks.length, 1)
  assert.equal(tasks[0].status, 'pending')
})

test('the fee task comes back while the invoice is still being raised', async () => {
  // The offer was accepted two days ago and billing has not issued anything yet.
  const dashboard = loadDashboard({
    applications: [application('QUOTATION_ACCEPTED', 'CASCO-N-QMS-051-26')],
    invoices: [invoice('CASCO-N-QMS-050-26', 'PAYMENT_MADE')],
  })
  const tasks = feeTasks(await dashboard.getDashboardTasks())
  assert.equal(tasks.length, 1)
  assert.equal(tasks[0].companyCode, 'CASCO-N-QMS-051-26')
  assert.equal(tasks[0].status, 'pending')
})

test('the invoice is matched on its order number, not on the application id', async () => {
  const dashboard = loadDashboard({
    applications: [application('QUOTATION_ACCEPTED', 'CASCO-N-QMS-050-26')],
    invoices: [invoice('casco-n-qms-050-26 ', 'PENDING')],
  })
  assert.equal(feeTasks(await dashboard.getDashboardTasks()).length, 1)
})

test('a paid invoice for another order does not clear this one', async () => {
  const dashboard = loadDashboard({
    applications: [application('QUOTATION_ACCEPTED', 'CASCO-N-QMS-050-26')],
    invoices: [invoice('CASCO-N-QMS-049-26', 'PAYMENT_MADE'), invoice('CASCO-N-QMS-050-26', 'PENDING')],
  })
  const tasks = feeTasks(await dashboard.getDashboardTasks())
  assert.equal(tasks.length, 1)
  assert.equal(tasks[0].companyCode, 'CASCO-N-QMS-050-26')
})

test('two invoices on one order raise the fee task once', async () => {
  const dashboard = loadDashboard({
    applications: [application('QUOTATION_ACCEPTED')],
    invoices: [invoice('CASCO-N-QMS-050-26', 'PENDING'), invoice('CASCO-N-QMS-050-26', 'OVERDUE')],
  })
  const tasks = feeTasks(await dashboard.getDashboardTasks())
  assert.equal(tasks.length, 1)
})

test('when billing cannot be read at all no fee task is invented', async () => {
  // Unreadable billing is not evidence of a bill. Putting "collect the fees" on an
  // order that was already paid is the defect this came from, so it raises nothing;
  // the invoices page still shows whatever billing holds.
  const dashboard = loadDashboard({
    applications: [application('QUOTATION_ACCEPTED')],
    invoicesFail: true,
  })
  const tasks = feeTasks(await dashboard.getDashboardTasks())
  assert.equal(tasks.length, 0)
})

test('a state the API has not named yet keeps the bill on the list', async () => {
  // Only PAYMENT_MADE is settled. A partial payment or a disputed invoice, if the
  // service adds one, must not be read as paid.
  const dashboard = loadDashboard({
    applications: [application('QUOTATION_ACCEPTED')],
    invoices: [invoice('CASCO-N-QMS-050-26', 'PARTIALLY_PAID')],
  })
  const tasks = feeTasks(await dashboard.getDashboardTasks())
  assert.equal(tasks.length, 1)
  assert.equal(tasks[0].status, 'pending')
})

test('a paid invoice is the only thing that settles the fee', () => {
  assert.equal(fees.isInvoiceOutstanding('PAYMENT_MADE'), false)
  assert.equal(fees.isInvoiceOutstanding('PENDING'), true)
  assert.equal(fees.isInvoiceOutstanding('OVERDUE'), true)
  assert.equal(fees.isInvoiceOutstanding('DISPUTED'), true)
  assert.equal(fees.isInvoiceOutstanding(undefined), false)
  assert.equal(fees.feeTaskStatus('OVERDUE'), 'urgent')
  assert.equal(fees.feeTaskStatus('DISPUTED'), 'pending')
})

test('the other client tasks are unchanged', async () => {
  const dashboard = loadDashboard({
    applications: [application('SUBMITTED', 'A-1'), application('QUOTATION_ISSUED', 'A-2')],
    invoices: [],
  })
  const tasks = await dashboard.getDashboardTasks()
  assert.deepEqual(
    tasks.map((task) => [task.taskType, task.status]),
    [['documentReview', 'pending'], ['contractProcessing', 'urgent']],
  )
})
