/**
 * Audit-plan notices for the audit client (client-side phase 3).
 *
 * Demo wiring only, same bridge as `clientAuditsApi`: the CAB and the audit client run inside the same
 * demo frontend, so these are DERIVED from the plan history events the CAB already records in the
 * shared localStorage plan store (`icasco_cab_audit_plans_v3`). A `plan.sent` event becomes a "plan
 * waiting for your confirmation" notice and a `plan.rescheduled` event (after the plan was sent)
 * becomes a "plan rescheduled" notice. The bell (see `notificationsApi`) shows them next to the real
 * backend notifications and keeps the read state; only the bodies of these functions change when audit
 * plans get a backend.
 */

import {
  fetchAuditPlans,
  type AuditPlan,
  type AuditPlanEvent,
} from '@/lib/api/cabAuditPlanningApi'
import { isPlanForSessionClient, isPlanSentToClient } from '@/lib/api/clientAuditsApi'
import { clientAuditPlanPath } from '@/lib/routes'

export type ClientPlanNotificationKind = 'planSent' | 'planRescheduled'

export interface ClientPlanNotification {
  /** Stable id: the id of the plan event the notice is derived from. */
  id: string
  /** Audit plan number. */
  reference: string
  /** Where tapping the notice goes. */
  targetPath: string
  kind: ClientPlanNotificationKind
  occurredAt: string
}

/**
 * The plan events worth notifying the client about, oldest first. A
 * reschedule only matters once the plan has actually reached the client, so
 * `plan.rescheduled` events before the first `plan.sent` are skipped.
 */
function notifiableEvents(
  plan: AuditPlan,
): { event: AuditPlanEvent; kind: ClientPlanNotificationKind }[] {
  const result: { event: AuditPlanEvent; kind: ClientPlanNotificationKind }[] = []
  let sent = false
  for (const event of plan.events ?? []) {
    if (event.action === 'plan.sent') {
      sent = true
      result.push({ event, kind: 'planSent' })
    } else if (event.action === 'plan.rescheduled' && sent) {
      result.push({ event, kind: 'planRescheduled' })
    }
  }
  return result
}

/** Every audit plan notice addressed to THIS client, newest first. */
export async function listClientPlanNotifications(): Promise<ClientPlanNotification[]> {
  const plans = await fetchAuditPlans()
  const notifications: ClientPlanNotification[] = []
  for (const plan of plans) {
    if (!isPlanSentToClient(plan) || !isPlanForSessionClient(plan)) continue
    for (const { event, kind } of notifiableEvents(plan)) {
      notifications.push({
        id: event.id,
        reference: plan.planNumber,
        targetPath: clientAuditPlanPath(plan.id),
        kind,
        occurredAt: event.at,
      })
    }
  }
  return notifications.sort(
    (a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime(),
  )
}
