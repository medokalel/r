import { ROUTES, certificationRequestFormPath } from '@/lib/routes'
/** Dashboard data layer: every number is read from the signed-in client's own records. */

import { listClientPlanNotifications } from '@/lib/api/clientNotificationsApi'
import { listClientCertificates } from '@/lib/api/clientCertificatesApi'
import { listApplications } from '@/lib/api/certificationApplicationApi'
import { getUsersStats } from '@/lib/api/usersApi'
import { listClientQuotationActivities } from '@/lib/api/clientQuotationsApi'
import { listInvoices } from '@/lib/api/invoicesApi'
import { feeTaskStatus, outstandingFeeOrders, type OutstandingInvoiceStatus } from '@/lib/clientFees'

export interface DashboardStats {
  approvedCertificates: number
  currentOrders: number
  pendingRequests: number
  users: number
}

export type DashboardTaskStatus = 'urgent' | 'underReview' | 'pending'
export type DashboardTaskType = 'documentReview' | 'contractProcessing' | 'feeCollection'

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

/** How many invoices are read per outstanding state; the client's own orders, not a whole billing history. */
const FEE_INVOICE_PAGE = 100

/**
 * The orders whose invoice still waits for payment, keyed by order number.
 * `null` means billing could not be read: the caller keeps the fee task rather
 * than hiding a bill it cannot see.
 */
async function outstandingFeeOrdersByNumber(): Promise<Map<string, OutstandingInvoiceStatus> | null> {
  try {
    const [pending, overdue] = await Promise.all([
      listInvoices({ status: 'PENDING', limit: FEE_INVOICE_PAGE }),
      listInvoices({ status: 'OVERDUE', limit: FEE_INVOICE_PAGE }),
    ])
    return outstandingFeeOrders([...pending.items, ...overdue.items])
  } catch {
    return null
  }
}

/**
 * What is waiting on the client. Each task is read from the record that owns it:
 * the application for its review state, the invoice for the money still owed.
 * One fee task per order, whatever the billing rows say.
 */
export async function getDashboardTasks(): Promise<DashboardTask[]> {
  const [applications, feeOrders] = await Promise.all([
    listApplications().catch(() => []),
    outstandingFeeOrdersByNumber(),
  ])
  const taskFor = (
    status: string,
    orderNumber: string,
  ): Pick<DashboardTask, 'taskType' | 'status'> | null => {
    if (status === 'SUBMITTED') return { taskType: 'documentReview', status: 'pending' }
    if (status === 'UNDER_REVIEW') return { taskType: 'documentReview', status: 'underReview' }
    if (status === 'QUOTATION_ISSUED') return { taskType: 'contractProcessing', status: 'urgent' }
    if (status === 'QUOTATION_ACCEPTED') {
      // The invoice decides the fee task, not the application status: an accepted
      // offer whose invoice is paid is done, and no invoice means nothing to collect.
      if (!feeOrders) return { taskType: 'feeCollection', status: 'pending' }
      const invoiceStatus = feeOrders.get(orderNumber.trim().toUpperCase())
      return invoiceStatus
        ? { taskType: 'feeCollection', status: feeTaskStatus(invoiceStatus) }
        : null
    }
    return null
  }
  const raisedFeeOrders = new Set<string>()
  return applications.flatMap((a) => {
    const orderNumber = a.orderNumber?.trim() ?? ''
    const task = taskFor(a.status, orderNumber)
    if (!task) return []
    if (task.taskType === 'feeCollection') {
      // Two rows for one order would put the same bill on the list twice.
      const key = orderNumber.toUpperCase() || a.id
      if (raisedFeeOrders.has(key)) return []
      raisedFeeOrders.add(key)
    }
    return [{
      id: a.id,
      applicantName: a.legalInfo?.organizationName ?? a.orderNumber ?? '',
      companyCode: a.orderNumber ?? '',
      targetPath: task.taskType === 'contractProcessing' ? ROUTES.quotations : certificationRequestFormPath(a.id, 'status'),
      ...task,
    }]
  })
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
