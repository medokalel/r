import { ApiError } from '@/lib/api/client'
import { authorizedRequest } from '@/lib/api/authorizedClient'
import { countryName } from '@/lib/countries'

export type CertificationLifecycleStatus = 'active' | 'upcoming' | 'suspended' | 'expired'
export type CertificationStageStatus = 'completed' | 'upcoming' | 'pending'

export interface CertificationCycleStage {
  id: string
  label: string
  date: string
  status: CertificationStageStatus
}

export interface CertificationUpcomingActivity {
  id: string
  date: string
  activity: string
  type: 'Audit' | 'Task'
  status: 'Planned' | 'Open' | 'Done'
}

export interface CertificationCycle {
  id: string
  cycleId: string
  applicationId: string
  clientId: string
  clientName: string
  primaryContactName: string
  primaryContactEmail: string
  country: string
  certificateStandard: string
  certificateStandardLabel: string
  lifecycleStatus: CertificationLifecycleStatus
  lifecycleStatusLabel: string
  cycleStartDate: string
  cycleEndDate: string
  nextSurveillanceDue: string
  nextSurveillanceDueInDays: number
  stages: CertificationCycleStage[]
  upcomingActivities: CertificationUpcomingActivity[]
}

/** Cycle event lifecycle — drives the dot/badge styling on the manage page. */
export type CycleEventStatus = 'next' | 'planned' | 'completed'

export interface CertificationCycleEvent {
  id: string
  /** i18n key suffix under `cab.manageCycle.eventTypes.*` (e.g. `surveillance`). */
  type: string
  typeLabel: string
  windowStart: string
  windowEnd: string
  status: CycleEventStatus
  statusLabel: string
}

export interface CertificationCycleNextEvent extends CertificationCycleEvent {
  /** Negative when the target window has already passed. */
  dueInDays: number
  responsibleCoordinator: string
  scheduled: boolean
  /** The open audit plan for this event, if one exists. */
  planId: string | null
  schedulingStatusLabel: string
}

export interface CertificationActiveCertificate {
  certificateNumber: string
  standard: string
  standardLabel: string
  status: CertificationLifecycleStatus
  statusLabel: string
  validFrom: string
  validUntil: string
}

export interface CertificationCycleRecord {
  id: string
  title: string
  date: string
  status: string
}

/** One collapsible row in the "More details" section. */
export interface CertificationCycleRecordGroup {
  /** i18n key suffix under `cab.manageCycle.records.*`. */
  id: string
  count: number
  /** Shown as the trailing pill; falls back to a "no records" pill when 0. */
  highlightCount?: number
  records: CertificationCycleRecord[]
}

export interface CertificationCycleDetail extends CertificationCycle {
  cycleRangeLabel: string
  cycleStatusLabel: string
  initialCertificationDate: string
  certificationExpiryDate: string
  primaryContactPhone: string
  certificate: CertificationActiveCertificate
  nextEvent: CertificationCycleNextEvent | null
  upcomingEvents: CertificationCycleEvent[]
  recordGroups: CertificationCycleRecordGroup[]
}

export interface CertificationCycleFilterParams {
  searchQuery?: string
  dueWithinDays?: number
  country?: string
  lifecycleStatus?: string
}

/** What `GET /cab/certification-cycles` returns: dates are ISO (yyyy-mm-dd), statuses are codes. */
interface ApiCycleEvent {
  id: string
  type: 'initial' | 'surveillance' | 'recertification'
  windowStart: string
  windowEnd: string
  status: 'completed' | 'next' | 'planned'
  scheduled: boolean
  plan: { id: string; planNumber: string; startDate: string | null; endDate: string | null; leadAuditor: string | null } | null
  dueInDays: number
}
interface ApiCycle {
  id: string
  cycleId: string
  applicationId: string
  clientId: string
  clientName: string
  primaryContactName: string
  primaryContactEmail: string
  primaryContactPhone: string
  country: string
  certificateNumber: string
  standard: string
  lifecycleStatus: CertificationLifecycleStatus
  cycleStartDate: string
  cycleEndDate: string
  events: ApiCycleEvent[]
}

const BASE = '/cab/certification-cycles'
const fmt = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })
const LIFECYCLE_LABELS: Record<CertificationLifecycleStatus, string> = {
  active: 'Active',
  upcoming: 'Upcoming',
  suspended: 'Suspended',
  expired: 'Expired',
}
const STANDARD_LABELS: Record<string, string> = {
  ISO9001: 'Quality Management Systems',
  ISO14001: 'Environmental Management Systems',
  ISO22000: 'Food Safety Management Systems',
  ISO45001: 'Occupational Health and Safety Management Systems',
  ISO13485: 'Medical Devices Quality Management Systems',
}
const EVENT_LABELS = { initial: 'Initial Certification', surveillance: 'Surveillance', recertification: 'Recertification' }
const STAGE_STATUS: Record<ApiCycleEvent['status'], CertificationStageStatus> = {
  completed: 'completed',
  next: 'upcoming',
  planned: 'pending',
}

function toCycle(api: ApiCycle): CertificationCycle {
  const next = api.events.find((e) => e.status === 'next')
  const dueEvent = api.events.find((e) => e.status === 'next' && e.type === 'surveillance') ?? next ?? api.events[api.events.length - 1]
  const standardKey = /ISO\s?(\d+)/i.exec(api.standard)?.[1]
  return {
    id: api.id,
    cycleId: api.cycleId,
    applicationId: api.applicationId,
    clientId: api.clientId,
    clientName: api.clientName,
    primaryContactName: api.primaryContactName,
    primaryContactEmail: api.primaryContactEmail,
    country: api.country ? countryName(api.country) : '',
    certificateStandard: api.standard,
    certificateStandardLabel: (standardKey && STANDARD_LABELS[`ISO${standardKey}`]) || '',
    lifecycleStatus: api.lifecycleStatus,
    lifecycleStatusLabel: LIFECYCLE_LABELS[api.lifecycleStatus],
    cycleStartDate: fmt(api.cycleStartDate),
    cycleEndDate: fmt(api.cycleEndDate),
    nextSurveillanceDue: fmt(dueEvent.windowEnd),
    nextSurveillanceDueInDays: dueEvent.dueInDays,
    stages: api.events.map((e) => ({
      id: e.id,
      label: e.type === 'surveillance' && e.status === 'next' && e.id !== 'surveillance-1' ? 'Next Surveillance' : EVENT_LABELS[e.type],
      date: fmt(e.windowEnd),
      status: STAGE_STATUS[e.status],
    })),
    upcomingActivities: api.events
      .filter((e) => e.type !== 'initial' && e.status !== 'completed')
      .slice(0, 3)
      .map((e) => ({
        id: e.id,
        date: fmt(e.windowEnd),
        activity: `${EVENT_LABELS[e.type]} Audit`,
        type: 'Audit' as const,
        status: e.scheduled ? ('Planned' as const) : ('Open' as const),
      })),
  }
}

function toDetail(api: ApiCycle): CertificationCycleDetail {
  const next = api.events.find((e) => e.status === 'next')
  const event = (e: ApiCycleEvent): CertificationCycleEvent => ({
    id: e.id,
    type: e.type,
    typeLabel: EVENT_LABELS[e.type],
    windowStart: fmt(e.windowStart),
    windowEnd: fmt(e.windowEnd),
    status: e.status === 'completed' ? 'completed' : e.status,
    statusLabel: e.status === 'completed' ? 'Completed' : e.scheduled ? (e.status === 'next' ? 'Next · Planned' : 'Planned') : e.status === 'next' ? 'Next · Not planned' : 'Not planned',
  })
  const standardKey = /ISO\s?(\d+)/i.exec(api.standard)?.[1]
  const lifecycleLabel = LIFECYCLE_LABELS[api.lifecycleStatus]
  return {
    ...toCycle(api),
    cycleRangeLabel: `${api.cycleStartDate.slice(0, 4)} – ${api.cycleEndDate.slice(0, 4)}`,
    cycleStatusLabel: api.lifecycleStatus === 'upcoming' ? 'Upcoming' : api.lifecycleStatus === 'expired' ? 'Completed' : 'In progress',
    initialCertificationDate: fmt(api.cycleStartDate),
    certificationExpiryDate: fmt(api.cycleEndDate),
    primaryContactPhone: api.primaryContactPhone,
    certificate: {
      certificateNumber: api.certificateNumber,
      standard: api.standard,
      standardLabel: (standardKey && STANDARD_LABELS[`ISO${standardKey}`]) || '',
      status: api.lifecycleStatus,
      statusLabel: lifecycleLabel,
      validFrom: fmt(api.cycleStartDate),
      validUntil: fmt(api.cycleEndDate),
    },
    nextEvent: next
      ? {
          ...event(next),
          dueInDays: next.dueInDays,
          responsibleCoordinator: next.plan?.leadAuditor ?? '',
          scheduled: next.scheduled,
          schedulingStatusLabel: next.plan
            ? `Planned ${next.plan.planNumber}${next.plan.startDate ? ` · ${fmt(next.plan.startDate)}` : ''}`
            : 'Nothing planned yet',
          planId: next.plan?.id ?? null,
        }
      : null,
    upcomingEvents: api.events.filter((e) => e.type !== 'initial' && e.status !== 'completed').map(event),
    // ponytail: scope/site changes, transfers and suspensions have no backend records yet
    recordGroups: ['scopeChanges', 'siteChanges', 'transfers', 'suspensions'].map((id) => ({ id, count: 0, records: [] })),
  }
}

export async function getCertificationCycles(
  filters: CertificationCycleFilterParams = {},
): Promise<CertificationCycle[]> {
  const query = filters.searchQuery?.trim().toLowerCase()
  const cycles = (await authorizedRequest<ApiCycle[]>(BASE)).map(toCycle)

  return cycles.filter((cycle) => {
    if (query) {
      const haystack = `${cycle.clientName} ${cycle.clientId} ${cycle.certificateStandard}`.toLowerCase()
      if (!haystack.includes(query)) return false
    }
    if (filters.country && filters.country !== 'all' && cycle.country !== filters.country) return false
    if (filters.lifecycleStatus && filters.lifecycleStatus !== 'all' && cycle.lifecycleStatus !== filters.lifecycleStatus) {
      return false
    }
    if (filters.dueWithinDays !== undefined && cycle.nextSurveillanceDueInDays > filters.dueWithinDays) return false
    return true
  })
}

/** Loads one cycle for the manage page by certificate id or cycle id (CYC-0007); null when it does not exist. */
export async function getCertificationCycleDetail(cycleId: string): Promise<CertificationCycleDetail | null> {
  try {
    return toDetail(await authorizedRequest<ApiCycle>(`${BASE}/${encodeURIComponent(cycleId.trim())}`))
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null
    throw error
  }
}

export function certificationCyclesToCsv(cycles: CertificationCycle[]): string {
  const header = ['Cycle ID', 'Client', 'Standard', 'Country', 'Status', 'Next surveillance due']
  const rows = cycles.map((cycle) => [
    cycle.cycleId,
    cycle.clientName,
    cycle.certificateStandard,
    cycle.country,
    cycle.lifecycleStatusLabel,
    cycle.nextSurveillanceDue,
  ])
  return [header, ...rows].map((row) => row.map((cell) => `"${cell}"`).join(',')).join('\n')
}

export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
/** What `GET /cab/certification-cycles/:id/details` returns for the manage page's read-only tabs. */
export interface CertificationCycleExtras {
  certificate: {
    certificateNumber: string
    standard: string
    status: string
    issueDate: string | null
    effectiveDate: string | null
    expiryDate: string | null
    decisionNumber: string
    decisionDate: string | null
  }
  auditHistory: {
    id: string
    planNumber: string
    stage: string
    planStatus: string
    startDate: string
    endDate: string
    executionStatus: string | null
    completedAt: string | null
    reportStatus: string | null
  }[]
  sites: { id: string; name: string; address: string | null; employees: number; employeesInScope: number; activities: string | null }[]
  scope: { certificateScope: string; confirmedScope: string | null; standards: { code: string; name: string }[] }
  documents: { id: string; source: 'application' | 'organization'; type: string | null; name: string; url: string; uploadedAt: string }[]
  relatedApplications: { id: string; applicationNumber: string; status: string; standards: string; createdAt: string }[]
  lifecycle: { id: string; type: string; fromStatus: string | null; toStatus: string; reason: string; by: string; at: string }[]
  transfers: { id: string; title: string; direction: 'TRANSFER_IN' | 'TRANSFER_OUT'; otherCertificationBody: string | null; details: string | null; status: string; by: string; at: string }[]
}

const post = (path: string, body: unknown) => authorizedRequest<unknown>(path, { method: 'POST', body: JSON.stringify(body) })
/** Suspend an ISSUED certificate, or reinstate a SUSPENDED one. */
export const changeCertificateSuspension = (certificateId: string, action: 'suspend' | 'reinstate', reason: string) =>
  post(`/cab/certificates/${encodeURIComponent(certificateId)}/${action}`, { reason })
export const createCertificateTransfer = (
  certificateId: string,
  body: { title: string; direction: 'TRANSFER_IN' | 'TRANSFER_OUT'; otherCertificationBody?: string; details?: string }
) => post(`/cab/certificates/${encodeURIComponent(certificateId)}/transfers`, body)

export function getCertificationCycleExtras(cycleId: string): Promise<CertificationCycleExtras> {
  return authorizedRequest<CertificationCycleExtras>(`/cab/certification-cycles/${encodeURIComponent(cycleId)}/details`)
}
