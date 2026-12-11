/**
 * Audit-client side of Audit Planning.
 *
 * The plans come from the audit plan service, scoped to the client's organization: a plan is
 * visible once the CAB sends it, and the client confirms it with the service's acknowledge call.
 * An objection to a team member has no service call yet: it is kept in this browser.
 */

import {
  acknowledgeAuditPlan,
  confirmAuditReportReceipt,
  fetchAuditPlanById,
  fetchAuditPlans,
  objectAuditPlan,
  type AuditPlan,
} from '@/lib/api/cabAuditPlanningApi'
import { getAuthSession } from '@/lib/authStorage'
import { acknowledgeReport, type StageReportResult } from '@/lib/api/stageReport'
import { getClientReportStatus } from '@/lib/clientAuditResults'

export type ClientPlanConfirmation = 'pending' | 'confirmed' | 'objected'
export type ClientObjectionTarget = 'PLAN' | 'TEAM_MEMBER'

/** A plan is visible to the audit client only after the CAB sends it. */
export function isPlanSentToClient(plan: AuditPlan): boolean {
  return Boolean(plan.execution?.preparation?.planSentToClient)
}

function normalizeName(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase()
}

/** Whether the plan is for the signed-in client's organization (the service already scopes the list). */
export function isPlanForSessionClient(plan: AuditPlan): boolean {
  const organization = getAuthSession()?.organization
  if (!organization) return false
  if (plan.organizationId) return plan.organizationId === organization.id
  return normalizeName(plan.clientName) === normalizeName(organization.name)
}

/** The client's current decision state on a sent plan. An explicit objection
 *  wins over the confirmed flag; the flag alone (set by the CAB demo shortcut)
 *  still reads as confirmed. */
export function getPlanConfirmation(plan: AuditPlan): ClientPlanConfirmation {
  const response = plan.execution?.preparation?.clientResponse
  if (response?.decision === 'objection') return 'objected'
  if (response?.decision === 'confirmed' || plan.execution?.preparation?.planConfirmedByClient) {
    return 'confirmed'
  }
  return 'pending'
}

/** The recorded objection, when the client's latest decision objected to the plan or a team member. */
export function getClientPlanObjection(
  plan: AuditPlan,
): { objectionType?: ClientObjectionTarget; memberName?: string; reason?: string; at?: string } | null {
  const response = plan.execution?.preparation?.clientResponse
  return response?.decision === 'objection' ? response : null
}

/** Minimum reason length for an objection, mirroring the CAB team-exception rule. */
export const OBJECTION_REASON_MIN_LENGTH = 10

/** The client approves the plan as scheduled: the service records the acknowledgement for the CAB. */
export async function confirmClientAuditPlan(idOrNumber: string, notes?: string): Promise<AuditPlan | null> {
  const plan = await getClientAuditPlan(idOrNumber)
  if (!plan) return null
  return acknowledgeAuditPlan(plan.id, notes)
}

/**
 * The client objects either to the overall plan/dates (`PLAN`) or to a specific
 * team member (`TEAM_MEMBER`) with a reason, persisted on the backend so the CAB sees it immediately.
 */
export async function objectToClientAuditPlan(
  idOrNumber: string,
  targetOrMemberName:
    | { objectionType: ClientObjectionTarget; memberName?: string; reason: string }
    | string,
  legacyReason?: string,
): Promise<AuditPlan | null> {
  const plan = await getClientAuditPlan(idOrNumber)
  if (!plan) return null

  const payload =
    typeof targetOrMemberName === 'string'
      ? {
          objectionType: (targetOrMemberName.trim() ? 'TEAM_MEMBER' : 'PLAN') as ClientObjectionTarget,
          ...(targetOrMemberName.trim() ? { memberName: targetOrMemberName.trim() } : {}),
          reason: (legacyReason ?? '').trim(),
        }
      : {
          objectionType: targetOrMemberName.objectionType,
          ...(targetOrMemberName.objectionType === 'TEAM_MEMBER' && targetOrMemberName.memberName
            ? { memberName: targetOrMemberName.memberName.trim() }
            : {}),
          reason: targetOrMemberName.reason.trim(),
        }

  return objectAuditPlan(plan.id, payload)
}

function byStartDateAsc(a: AuditPlan, b: AuditPlan): number {
  return new Date(a.proposedStartDate).getTime() - new Date(b.proposedStartDate).getTime()
}

/** Every plan the CAB has sent to THIS client, nearest audit first. */
export async function listClientAudits(): Promise<AuditPlan[]> {
  const plans = await fetchAuditPlans()
  return plans
    .filter((plan) => isPlanSentToClient(plan) && isPlanForSessionClient(plan))
    .sort(byStartDateAsc)
}

/** One sent plan for the read-only client view; null when not sent, missing,
 *  or addressed to a different client. */
export async function getClientAuditPlan(idOrNumber: string): Promise<AuditPlan | null> {
  const plan = await fetchAuditPlanById(idOrNumber)
  if (!plan || !isPlanSentToClient(plan) || !isPlanForSessionClient(plan)) return null
  return plan
}

/**
 * The next audit the client should prepare for: a sent plan whose audit window
 * has not ended yet, nearest start date first. Null when nothing is upcoming.
 */
export async function getUpcomingClientAudit(): Promise<AuditPlan | null> {
  const plans = await listClientAudits()
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const upcoming = plans.filter((plan) => {
    const end = new Date(plan.proposedEndDate)
    return !Number.isNaN(end.getTime()) && end >= today
  })
  return upcoming[0] ?? null
}

/**
 * One audit with an ISSUED report for the signed-in client, or null. Same
 * scoping as the plan view (sent to this client), plus the report must be
 * issued with its frozen snapshot: drafts and reports in review never reach
 * the client.
 */
export async function getClientAuditReport(idOrNumber: string): Promise<AuditPlan | null> {
  const plan = await getClientAuditPlan(idOrNumber)
  if (!plan || getClientReportStatus(plan) === 'notIssued') return null
  return plan
}

export type ClientAcknowledgeResult =
  | { ok: true; plan: AuditPlan }
  | { ok: false; error: NonNullable<StageReportResult['error']> | 'notFound' }

/**
 * The client acknowledges the issued report (once, with a name). Demo wiring
 * only, same shared plan store as confirm/object: the CAB reads the same
 * `stageReport.acknowledgement`.
 */
export async function acknowledgeClientAuditReport(
  idOrNumber: string,
  input: { name: string; note?: string },
): Promise<ClientAcknowledgeResult> {
  const plan = await getClientAuditReport(idOrNumber)
  if (!plan || !plan.stageReport) return { ok: false, error: 'notFound' }
  const result = acknowledgeReport(plan.stageReport, input, new Date().toISOString())
  if (!result.ok || !result.next) return { ok: false, error: result.error ?? 'wrongState' }
  const saved = await confirmAuditReportReceipt(plan.id, input)
  return { ok: true, plan: saved }
}
