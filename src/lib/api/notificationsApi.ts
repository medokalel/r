/**
 * Notifications for the bell in the header, for the CAB and for the audit client.
 *
 * The backend derives them from real events (GET /notifications): offers waiting for a decision,
 * comments, agreements to sign or countersign, requests approved or pending review, information
 * requested or supplied, audit plans sent or acknowledged. Read state is kept per user in this browser.
 */

import { authorizedRequest } from '@/lib/api/authorizedClient'
import { listClientPlanNotifications } from '@/lib/api/clientNotificationsApi'
import type { MemberTask } from '@/lib/api/memberApi'
import { getAuthSession, isAuditClientSession } from '@/lib/authStorage'
import {
  ROUTES,
  cabApplicationInformationRequiredPath,
  cabApplicationQuotationPath,
  cabApplicationReviewPath,
  cabAuditExecutionPath,
  cabCertificationAgreementDetailsPath,
  cabBuildAuditPlanPath,
  cabDecisionPath,
  cabStageReportPath,
  clientAgreementDetailsPath,
  clientAuditPlanPath,
  clientAuditReportPath,
  clientCertificatePath,
  clientFindingPath,
  clientQuotationPath,
  certificationRequestFormPath,
} from '@/lib/routes'

export type NotificationKind =
  // audit client
  | 'quotationIssued'
  | 'receiptApproved'
  | 'receiptRejected'
  | 'invoiceIssued'
  | 'agreementSent'
  | 'agreementActive'
  | 'applicationApproved'
  | 'applicationRejected'
  | 'informationRequested'
  | 'auditPlanSent'
  | 'planSent'
  | 'planRescheduled'
  | 'nonconformityRaised'
  | 'nonconformityReturned'
  | 'nonconformityClosed'
  | 'stageReportIssued'
  | 'certificateIssued'
  | 'certificateReissued'
  // CAB
  | 'applicationSubmitted'
  | 'quotationAccepted'
  | 'quotationRejected'
  | 'receiptUploaded'
  | 'agreementSigned'
  | 'informationResponded'
  | 'auditPlanAcknowledged'
  | 'auditPlanObjected'
  | 'nonconformityResponded'
  | 'decisionReadyToReopen'
  // a step a colleague left for this team member
  | MemberTask['kind']
  // both
  | 'feedbackMessage'
  | 'quotationComment'

export interface NotificationDto {
  id: string
  kind: NotificationKind
  /** The thing it is about: quotation id, agreement number, application or request id. */
  entityId: string
  applicationId?: string
  reference: string
  occurredAt: string
  /** Still waits for the reader to act. */
  pending: boolean
}

export interface AppNotification {
  id: string
  kind: NotificationKind
  /** Offer, agreement or request number shown in the sentence. */
  reference: string
  occurredAt: string
  pending: boolean
  targetPath: string
  /** ISO timestamp of when the reader saw it; null while unread. */
  readAt: string | null
}

/** Where each step of a team member is taken. */
export const TASK_PATHS: Record<MemberTask['kind'], (id: string) => string> = {
  recordDecision: cabDecisionPath,
  continueAudit: cabAuditExecutionPath,
  reviewReport: cabStageReportPath,
  issueReport: cabStageReportPath,
  fixReport: cabStageReportPath,
  approveDays: cabApplicationQuotationPath,
  fixDays: cabApplicationQuotationPath,
  sendQuotation: cabApplicationQuotationPath,
  approveAgreement: cabCertificationAgreementDetailsPath,
  fixAgreement: cabCertificationAgreementDetailsPath,
  sendAgreement: cabCertificationAgreementDetailsPath,
  approveTeam: cabBuildAuditPlanPath,
  fixTeam: cabBuildAuditPlanPath,
  answerAssignment: cabBuildAuditPlanPath,
  planAudit: () => ROUTES.cabAuditPlanNew,
  planStage2: () => ROUTES.cabAuditPlanNew,
  prepareAgreement: () => ROUTES.cabCertificationAgreements,
}

/** Where tapping a notification goes. */
export function notificationPath(n: Pick<NotificationDto, 'kind' | 'entityId' | 'applicationId'>, isClient: boolean): string {
  if (isClient) {
    if (
      n.kind === 'quotationIssued' ||
      n.kind === 'quotationComment' ||
      n.kind === 'receiptApproved' ||
      n.kind === 'receiptRejected'
    ) {
      return clientQuotationPath(n.entityId)
    }
    if (n.kind === 'feedbackMessage' && n.applicationId) return certificationRequestFormPath(n.applicationId, 'feedback')
    if (n.kind === 'agreementSent' || n.kind === 'agreementActive') return clientAgreementDetailsPath(n.entityId)
    if (n.kind === 'invoiceIssued') return ROUTES.invoices
    if (n.kind === 'auditPlanSent') return clientAuditPlanPath(n.entityId)
    if (n.kind === 'nonconformityRaised' || n.kind === 'nonconformityReturned' || n.kind === 'nonconformityClosed') return clientFindingPath(n.entityId)
    if (n.kind === 'stageReportIssued') return clientAuditReportPath(n.entityId)
    if (n.kind === 'certificateIssued' || n.kind === 'certificateReissued') return clientCertificatePath(n.entityId)
    return ROUTES.certificationRequests
  }
  if (n.kind in TASK_PATHS) return TASK_PATHS[n.kind as MemberTask['kind']](n.entityId)
  switch (n.kind) {
    case 'applicationSubmitted':
      return cabApplicationReviewPath(n.entityId)
    case 'feedbackMessage':
      return cabApplicationReviewPath(n.applicationId ?? n.entityId)
    case 'agreementSigned':
      return cabCertificationAgreementDetailsPath(n.entityId)
    case 'informationResponded':
      return cabApplicationInformationRequiredPath(n.applicationId)
    case 'nonconformityResponded':
      return ROUTES.cabNonconformities
    case 'decisionReadyToReopen':
      return cabDecisionPath(n.entityId)
    case 'auditPlanAcknowledged':
    case 'auditPlanObjected':
      return cabBuildAuditPlanPath(n.entityId)
    default:
      return cabApplicationQuotationPath(n.applicationId)
  }
}

const readKey = () => `icasco_notifications_read_v2:${getAuthSession()?.user?.id ?? 'anonymous'}`

function loadRead(): Record<string, string> {
  try {
    const parsed = JSON.parse(localStorage.getItem(readKey()) ?? '{}')
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {}
  } catch {
    return {}
  }
}

function saveRead(state: Record<string, string>): void {
  try {
    localStorage.setItem(readKey(), JSON.stringify(state))
  } catch {
    // Storage can be blocked; the notification then simply stays unread.
  }
}

/** Every notification for the signed-in user, newest first. */
export async function listNotifications(): Promise<AppNotification[]> {
  const isClient = isAuditClientSession()
  const [rows, plans] = await Promise.all([
    authorizedRequest<NotificationDto[]>('/notifications'),
    isClient ? listClientPlanNotifications().catch(() => []) : Promise.resolve([]),
  ])
  const read = loadRead()
  const fromApi: AppNotification[] = rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    reference: row.reference,
    occurredAt: row.occurredAt,
    pending: row.pending,
    targetPath: notificationPath(row, isClient),
    readAt: read[row.id] ?? null,
  }))
  // The service reports sent plans itself (auditPlanSent); only reschedules come from the plan history.
  const fromPlans: AppNotification[] = plans.filter((plan) => plan.kind === 'planRescheduled').map((plan) => ({
    id: plan.id,
    kind: plan.kind as NotificationKind,
    reference: plan.reference,
    occurredAt: plan.occurredAt,
    pending: plan.kind === 'planSent',
    targetPath: plan.targetPath,
    readAt: read[plan.id] ?? null,
  }))
  // One row per event. The two sources can report the same event under different
  // ids (the service's row and the plan history's row), so identity is the kind,
  // the reference and the moment, not the id alone; the id check stays for a source
  // that repeats itself. The API row comes first, so it is the one kept.
  const eventKey = (n: AppNotification) => `${n.kind}|${n.reference ?? ''}|${n.occurredAt}`
  return [...fromApi, ...fromPlans]
    .filter(
      (notification, index, all) =>
        all.findIndex((other) => other.id === notification.id) === index &&
        all.findIndex((other) => eventKey(other) === eventKey(notification)) === index,
    )
    .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime())
}

export function markNotificationRead(id: string): void {
  const state = loadRead()
  if (state[id]) return
  state[id] = new Date().toISOString()
  saveRead(state)
}

export function markAllNotificationsRead(notifications: AppNotification[]): void {
  const state = loadRead()
  const now = new Date().toISOString()
  for (const n of notifications) if (!state[n.id]) state[n.id] = now
  saveRead(state)
}
