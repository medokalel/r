import type { AgendaActivity, AuditStageType } from '@/lib/api/cabAuditPlanningApi'

export interface AgendaTemplateItem {
  /** Locale key under `cab.buildAuditPlan.template`. */
  key: string
  date: string
  startTime: string
  endTime: string
  durationHours: number
  /** Who takes it: the lead auditor alone, or the whole team. */
  who: 'lead' | 'team'
}

/** What each kind of audit covers between its opening and closing meetings (ISO/IEC 17021-1, 9.3 and 9.6). */
const CONTENT: Record<'stage1' | 'stage2' | 'surveillance' | 'recertification' | 'special', { morning: string[]; afternoon: string; closing: string }> = {
  stage1: { morning: ['documents'], afternoon: 'siteTour', closing: 'closing' },
  stage2: { morning: ['leadership', 'evaluation'], afternoon: 'processes', closing: 'closingStage2' },
  surveillance: { morning: ['followUp', 'progress'], afternoon: 'processesMarks', closing: 'closingSurveillance' },
  recertification: { morning: ['cyclePerformance', 'wholeSystem'], afternoon: 'processes', closing: 'closingRecertification' },
  special: { morning: ['specialReason'], afternoon: 'specialVerification', closing: 'closingSpecial' },
}

const KIND: Record<AuditStageType, keyof typeof CONTENT> = {
  'Stage 1': 'stage1',
  'Stage 2': 'stage2',
  'Surveillance 1': 'surveillance',
  'Surveillance 2': 'surveillance',
  Recertification: 'recertification',
  'Special Audit': 'special',
}

type Slot = Pick<AgendaActivity, 'id' | 'date' | 'startTime' | 'endTime' | 'auditors'>

export const slotsOverlap = (a: Omit<Slot, 'id'>, b: Omit<Slot, 'id'>) =>
  a.date.slice(0, 10) === b.date.slice(0, 10) && a.startTime < b.endTime && b.startTime < a.endTime

/**
 * Why an activity cannot be at its time, and the activity it clashes with. The team can be in as many
 * activities at once as it has members, and nobody can be in two. The service has the same rule (agendaClashes).
 */
export function agendaClash<T extends Slot>(slot: Slot, agenda: T[], teamSize: number): { reason: 'team' | 'auditor'; other: T } | null {
  const others = agenda.filter((item) => item.id !== slot.id && slotsOverlap(item, slot))
  const full = others.find((item) => {
    const at = item.startTime > slot.startTime ? item.startTime : slot.startTime
    return others.filter((other) => other.startTime <= at && at < other.endTime).length >= teamSize
  })
  if (full) return { reason: 'team', other: full }
  const same = others.find((item) => item.auditors.some((name) => name && slot.auditors.includes(name)))
  return same ? { reason: 'auditor', other: same } : null
}

/** The standard agenda (8 hours) of an audit stage, from the plan's first day to its last. */
export function agendaTemplate(stage: AuditStageType, startDate: string, endDate: string): AgendaTemplateItem[] {
  const { morning, afternoon, closing } = CONTENT[KIND[stage]]
  const first = { date: startDate }
  return [
    { ...first, key: 'opening', startTime: '09:00', endTime: '09:30', durationHours: 0.5, who: 'lead' },
    ...(morning.length === 1
      ? [{ ...first, key: morning[0], startTime: '09:30', endTime: '13:00', durationHours: 3.5, who: 'lead' as const }]
      : [
          { ...first, key: morning[0], startTime: '09:30', endTime: '11:30', durationHours: 2, who: 'lead' as const },
          { ...first, key: morning[1], startTime: '11:30', endTime: '13:00', durationHours: 1.5, who: 'lead' as const },
        ]),
    { ...first, key: afternoon, startTime: '14:00', endTime: '17:00', durationHours: 3, who: 'team' },
    // The closing meeting ends the audit: after everything else when it is a one-day audit.
    startDate === endDate
      ? { ...first, key: closing, startTime: '17:00', endTime: '18:00', durationHours: 1, who: 'lead' }
      : { date: endDate, key: closing, startTime: '09:00', endTime: '10:00', durationHours: 1, who: 'lead' },
  ]
}
