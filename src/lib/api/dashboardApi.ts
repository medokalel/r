import { ROUTES, certificationRequestFormPath, clientAuditPlanPath, clientFindingPath } from '@/lib/routes'
/** Dashboard data layer: every number is read from the signed-in client's own records. */

import { listClientPlanNotifications } from '@/lib/api/clientNotificationsApi'
import { listClientCertificates } from '@/lib/api/clientCertificatesApi'
import { getPlanConfirmation, listClientAudits } from '@/lib/api/clientAuditsApi'
import { listClientFindings } from '@/lib/api/clientFindingsApi'
import { isAwaitingResponse } from '@/lib/clientFindings'
import { listApplications } from '@/lib/api/certificationApplicationApi'
import { getUsersStats } from '@/lib/api/usersApi'
import { listClientQuotationActivities, listClientQuotations } from '@/lib/api/clientQuotationsApi'
import { listInvoices } from '@/lib/api/invoicesApi'
import { feeStateByOrder, feeTaskStatus, type ClientFeeState } from '@/lib/clientFees'

export interface DashboardStats {
  approvedCertificates: number
  currentOrders: number
  pendingRequests: number
  users: number
}

export type DashboardTaskStatus = 'urgent' | 'received' | 'underReview' | 'pending'
export type DashboardTaskType = 'nonconformity' | 'auditPlan' | 'documentReview' | 'contractProcessing' | 'feeCollection'

export interface DashboardTask {
  id: string
  applicantName: string
  companyCode: string
  targetPath?: string
  taskType: DashboardTaskType
  status: DashboardTaskStatus
}

export type DashboardActivityType =
  | 'documentReceived'
  | 'correspondenceSent'
  | 'statusChanged'
  | 'auditPlanSent'
  | 'auditPlanRescheduled'
  | 'quotationIssued'
  | 'quotationAccepted'
  | 'quotationRejected'

export interface DashboardActivity {
  id: string
  type: DashboardActivityType
  titleKey: string
  entityName: string
  /** ISO timestamp; the UI derives a relative "x minutes/hours ago" label from it. */
  occurredAt: string
  /** Only set for statusChanged activities. */
  statusNote?: string
}

function delay<T>(value: T): Promise<T> {
  return Promise.resolve(value)
}

const OPEN_STATUSES = ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'QUOTATION_CREATED', 'QUOTATION_ISSUED', 'QUOTATION_ACCEPTED']

/** Counts come from the client's own certificates, applications and users. */
export async function getDashboardStats(): Promise<DashboardStats> {
  const [certificates, applications, users] = await Promise.all([
    listClientCertificates().catch(() => []),
    listApplications().catch(() => []),
    getUsersStats().catch(() => ({ total: 0 })),
  ])
  return {
    approvedCertificates: certificates.length,
    currentOrders: applications.filter((a) => OPEN_STATUSES.includes(a.status)).length,
    pendingRequests: applications.filter((a) => a.status === 'SUBMITTED' || a.status === 'UNDER_REVIEW').length,
    users: users.total,
  }
}

/** How many invoices are read per request, and how many requests are read at most. */
const FEE_INVOICE_PAGE = 100
const FEE_INVOICE_MAX_PAGES = 10

/**
 * The client's invoices, by order.
 *
 * Every page is read, not just the first hundred: an old order's paid invoice
 * falling off the first page would put its fee back on the list. `null` means
 * billing could not be read at all (no permission, or the service is down), which
 * is a different thing from an order that has no invoice.
 */
async function clientFeeState(): Promise<ClientFeeState | null> {
  try {
    // Page against the server's own count, not against a short page: a service that
    // caps a page below the limit asked for would look like the last page and leave a
    // paid invoice past it unread, putting its fee back on the list.
    const first = await listInvoices({ page: 1, limit: FEE_INVOICE_PAGE })
    const invoices = [...first.items]
    const totalPages = Math.min(first.totalPages || 1, FEE_INVOICE_MAX_PAGES)
    for (let page = 2; page <= totalPages; page += 1) {
      const next = await listInvoices({ page, limit: first.limit || FEE_INVOICE_PAGE })
      invoices.push(...next.items)
    }
    return feeStateByOrder(invoices)
  } catch {
    return null
  }
}

/**
 * What is waiting on the client. Each task is read from the record that owns it:
 * the application for its review state, the receipt the client sent for its fee, and the
 * invoice for the money still owed.
 * One fee task per order, whatever the billing rows say.
 */
export async function getDashboardTasks(): Promise<DashboardTask[]> {
  const [applications, fees, quotations, findings, audits] = await Promise.all([
    listApplications().catch(() => []),
    clientFeeState(),
    listClientQuotations().catch(() => []),
    listClientFindings().catch(() => []),
    listClientAudits().catch(() => []),
  ])
  const accepted = new Map(quotations.filter((q) => q.quotation.status === 'ACCEPTED').map((q) => [q.applicationId, q]))
  const taskFor = (
    applicationId: string,
    status: string,
    orderNumber: string,
  ): Pick<DashboardTask, 'taskType' | 'status'> | null => {
    if (status === 'SUBMITTED') return { taskType: 'documentReview', status: 'received' }
    if (status === 'UNDER_REVIEW') return { taskType: 'documentReview', status: 'underReview' }
    if (status === 'QUOTATION_ISSUED') return { taskType: 'contractProcessing', status: 'urgent' }
    if (status === 'QUOTATION_ACCEPTED') {
      // The fee is paid by a transfer the CAB checks, so its receipt is the first to know.
      const receipt = accepted.get(applicationId)?.quotation.receiptStatus
      if (receipt === 'APPROVED') return null
      if (receipt === 'PENDING_REVIEW') return { taskType: 'feeCollection', status: 'underReview' }
      if (receipt === 'REJECTED') return { taskType: 'feeCollection', status: 'urgent' }
      // The invoice decides the fee task, not the application status. An order with
      // no invoice at all keeps the task, which is his answer, and so does unreadable
      // billing: unknown is neither paid nor absent, and a fee that is never shown is
      // money the CAB never collects. A paid or voided invoice takes it off the list.
      if (!fees) return { taskType: 'feeCollection', status: 'pending' }
      const order = orderNumber.trim().toUpperCase()
      const invoiceStatus = fees.outstanding.get(order)
      if (invoiceStatus) return { taskType: 'feeCollection', status: feeTaskStatus(invoiceStatus) }
      return fees.invoiced.has(order) ? null : { taskType: 'feeCollection', status: 'pending' }
    }
    return null
  }
  // What stops the certificate comes first: a finding without an answer, then a plan without a confirmation.
  const findingTasks: DashboardTask[] = findings
    .filter((nc) => isAwaitingResponse(nc.status))
    .map((nc) => ({ id: nc.id, applicantName: nc.clientName, companyCode: nc.ncId, targetPath: clientFindingPath(nc.id), taskType: 'nonconformity', status: 'urgent' }))
  const planTasks: DashboardTask[] = audits
    .filter((plan) => plan.status !== 'Completed' && getPlanConfirmation(plan) === 'pending')
    .map((plan) => ({ id: plan.id, applicantName: plan.clientName, companyCode: plan.planNumber, targetPath: clientAuditPlanPath(plan.id), taskType: 'auditPlan', status: 'urgent' }))
  const raisedFeeOrders = new Set<string>()
  const applicationTasks = applications.flatMap((a) => {
    const orderNumber = a.orderNumber?.trim() ?? ''
    const task = taskFor(a.id, a.status, orderNumber)
    if (!task) return []
    if (task.taskType === 'feeCollection') {
      // Two rows for one order would put the same bill on the list twice.
      const key = orderNumber.toUpperCase() || a.id
      if (raisedFeeOrders.has(key)) return []
      raisedFeeOrders.add(key)
    }
    const offer = accepted.get(a.id)
    return [{
      id: a.id,
      applicantName: a.legalInfo?.organizationName ?? a.orderNumber ?? '',
      companyCode: a.orderNumber ?? '',
      targetPath:
        task.taskType === 'contractProcessing'
          ? ROUTES.quotations
          : task.taskType === 'feeCollection' && offer
            ? `${ROUTES.quotations}/${offer.quotationId}` // the payment form is on the offer
            : certificationRequestFormPath(a.id, 'status'),
      ...task,
    }]
  })
  return findingTasks.concat(planTasks, applicationTasks)
}

export async function getDashboardActivities(): Promise<DashboardActivity[]> {
  const notifications = await listClientPlanNotifications()
  const planActivities: DashboardActivity[] = notifications
    .map((notification) => ({
      id: notification.id,
      type: notification.kind === 'planSent' ? 'auditPlanSent' : 'auditPlanRescheduled',
      titleKey:
        notification.kind === 'planSent'
          ? 'dashboard.activities.items.auditPlanSent'
          : 'dashboard.activities.items.auditPlanRescheduled',
      entityName: notification.reference,
      occurredAt: notification.occurredAt,
    }))
  // Quotation entries come from the local quotation bridge (quotation phase 1):
  // issued by the CAB, then the client's own accept or reject.
  const quotationActivities: DashboardActivity[] = (await listClientQuotationActivities()).map(
    (activity) => ({
      id: activity.id,
      type: activity.kind,
      titleKey: `dashboard.activities.items.${activity.kind}`,
      entityName: activity.reference,
      occurredAt: activity.occurredAt,
    }),
  )
  const merged = [...planActivities, ...quotationActivities].sort(
    (a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime(),
  )
  return delay(merged)
}
