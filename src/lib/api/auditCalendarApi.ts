import { fetchAuditPlans, type AuditPlanStatus } from '@/lib/api/cabAuditPlanningApi'

export type AuditCalendarStatus =
  | 'planned'
  | 'inProgress'
  | 'completed'
  | 'reportFinalization'
  | 'cancelled'
  | 'postponed'

export interface AuditCalendarEntry {
  id: string
  /** ISO date (YYYY-MM-DD). */
  date: string
  clientName: string
  standard: string
  auditType: string
  auditTeam: string[]
  timeRange: string
  status: AuditCalendarStatus
}

const STATUS_BY_PLAN: Record<AuditPlanStatus, AuditCalendarStatus> = {
  Draft: 'planned',
  Planned: 'planned',
  Approved: 'planned',
  'In progress': 'inProgress',
  'Under review': 'reportFinalization',
  Completed: 'completed',
}

const iso = (d: Date) => d.toISOString().slice(0, 10)

/** One calendar entry per audit day, built from the CAB's real audit plans. */
export async function getAuditCalendarEntries(): Promise<AuditCalendarEntry[]> {
  const plans = await fetchAuditPlans()
  return plans.flatMap((plan) => {
    const start = new Date(plan.proposedStartDate)
    const end = new Date(plan.proposedEndDate || plan.proposedStartDate)
    if (Number.isNaN(start.getTime())) return []
    const days: AuditCalendarEntry[] = []
    for (let d = new Date(start), n = 0; d <= end && n < 60; d.setUTCDate(d.getUTCDate() + 1), n++) {
      days.push({
        id: `${plan.id}-${iso(d)}`,
        date: iso(d),
        clientName: plan.clientName,
        standard: plan.standardName,
        auditType: plan.stage,
        auditTeam: plan.teamMembers.map((m) => m.initials),
        timeRange: '',
        status: STATUS_BY_PLAN[plan.status] ?? 'planned',
      })
    }
    return days
  })
}
