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
function loadDashboard({ findings = [], audits = [], applications = [], invoices = [], invoicesFail = false, pageSize = 0, quotations = [] }) {
  return run('../src/lib/api/dashboardApi.ts', {
    '@/lib/routes': {
      ROUTES: { quotations: '/client/offers', certificationRequests: '/client/certification-requests' },
      clientFindingPath: (id) => `/findings/${id}`,
      clientAuditPlanPath: (id) => `/audits/${id}`,
      certificationRequestFormPath: (id, view) => `/client/certification-request/new?id=${id}&view=${view}`,
    },
    '@/lib/api/clientNotificationsApi': { listClientPlanNotifications: async () => [] },
    '@/lib/api/clientCertificatesApi': { listClientCertificates: async () => [] },
    '@/lib/api/certificationApplicationApi': { listApplications: async () => applications },
    '@/lib/api/clientFindingsApi': { listClientFindings: async () => findings },
    '@/lib/clientFindings': { isAwaitingResponse: (status) => ['open', 'in_progress', 'overdue'].includes(status) },
    '@/lib/api/clientAuditsApi': { listClientAudits: async () => audits, getPlanConfirmation: (plan) => plan.confirmation },
    '@/lib/api/usersApi': { getUsersStats: async () => ({ total: 1 }) },
    '@/lib/api/clientQuotationsApi': { listClientQuotationActivities: async () => [], listClientQuotations: async () => quotations },
    '@/lib/api/invoicesApi': {
      listInvoices: async (params = {}) => {
        if (invoicesFail) throw new Error('billing is down')
        const matching = invoices.filter((item) => !params.status || item.status === params.status)
        if (!pageSize) {
          return { items: matching, total: matching.length, page: 1, limit: params.limit ?? 10, totalPages: 1 }
        }
        // A service that pages, and caps a page below the limit asked for.
        const page = params.page ?? 1
        const start = (page - 1) * pageSize
        return {
          items: matching.slice(start, start + pageSize),
          total: matching.length,
          page,
          limit: pageSize,
          totalPages: Math.ceil(matching.length / pageSize),
        }
      },
    },
    '@/lib/clientFees': fees,
  })
}

const feeTasks = (tasks) => tasks.filter((task) => task.taskType === 'feeCollection')

test('the receipt decides the fee task: approved clears it, even with no invoice', async () => {
  const withReceipt = (receiptStatus) =>
    loadDashboard({
      applications: [application('QUOTATION_ACCEPTED')],
      quotations: [{ quotationId: 'q1', applicationId: 'app-CASCO-N-QMS-050-26', quotation: { status: 'ACCEPTED', receiptStatus } }],
    }).getDashboardTasks()
  assert.equal((await withReceipt('APPROVED')).length, 0)
  assert.equal((await withReceipt('PENDING_REVIEW'))[0].status, 'underReview')
  assert.equal((await withReceipt('REJECTED'))[0].status, 'urgent')
  const [unpaid] = await withReceipt('NONE')
  assert.equal(unpaid.status, 'pending')
  assert.equal(unpaid.targetPath, '/client/offers/q1')
})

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

test('when billing cannot be read the fee task stays, so no fee is ever hidden', async () => {
  // Unknown is neither paid nor absent. A fee that is never shown is money the CAB
  // never collects, so unreadable billing keeps the task, the same as no invoice.
  const dashboard = loadDashboard({
    applications: [application('QUOTATION_ACCEPTED')],
    invoicesFail: true,
  })
  const tasks = feeTasks(await dashboard.getDashboardTasks())
  assert.equal(tasks.length, 1)
  assert.equal(tasks[0].status, 'pending')
})

test('a paid invoice past the first page still clears the fee', async () => {
  // Paging follows the server's own page count, so a service that caps a page below
  // the limit asked for cannot make page one look like the last page.
  const dashboard = loadDashboard({
    applications: [application('QUOTATION_ACCEPTED')],
    invoices: [
      invoice('OTHER-1', 'PAYMENT_MADE'),
      invoice('OTHER-2', 'PAYMENT_MADE'),
      invoice('CASCO-N-QMS-050-26', 'PAYMENT_MADE'),
    ],
    pageSize: 2,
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

test('paid and void clear the fee; unknown and missing status do not', () => {
  assert.equal(fees.isInvoiceOutstanding('PAYMENT_MADE'), false)
  assert.equal(fees.isInvoiceOutstanding('PENDING'), true)
  assert.equal(fees.isInvoiceOutstanding('OVERDUE'), true)
  assert.equal(fees.isInvoiceOutstanding('DISPUTED'), true)
  // An invoice with no status at all is not evidence of payment.
  assert.equal(fees.isInvoiceOutstanding(undefined), true)
  assert.equal(fees.isInvoiceOutstanding(null), true)
  // A cancelled or voided bill must not keep the task forever.
  assert.equal(fees.isInvoiceOutstanding('CANCELLED'), false)
  assert.equal(fees.isInvoiceOutstanding('VOID'), false)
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
    [['documentReview', 'received'], ['contractProcessing', 'urgent']],
  )
})

test('open nonconformities and unconfirmed audit plans are tasks, answered ones are not', async () => {
  const { getDashboardTasks } = loadDashboard({
    findings: [
      { id: 'n1', ncId: 'NC-0001', clientName: 'ISSC', status: 'overdue' },
      { id: 'n2', ncId: 'NC-0002', clientName: 'ISSC', status: 'submitted' },
    ],
    audits: [
      { id: 'p1', planNumber: 'AUD-1', clientName: 'ISSC', status: 'Planned', confirmation: 'pending' },
      { id: 'p2', planNumber: 'AUD-2', clientName: 'ISSC', status: 'Planned', confirmation: 'confirmed' },
      { id: 'p3', planNumber: 'AUD-3', clientName: 'ISSC', status: 'Completed', confirmation: 'pending' },
    ],
  })
  const tasks = await getDashboardTasks()
  assert.deepEqual(JSON.parse(JSON.stringify(tasks.map((t) => [t.taskType, t.companyCode, t.targetPath]))), [
    ['nonconformity', 'NC-0001', '/findings/n1'],
    ['auditPlan', 'AUD-1', '/audits/p1'],
  ])
})
