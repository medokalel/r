import { inPlan } from '@/lib/subscription/store'
import i18n from 'i18next'
import { ApiError } from '@/lib/api/client'
import { authorizedRequest } from '@/lib/api/authorizedClient'
import { localizedCountry } from '@/lib/countries'

export type CertificationLifecycleStatus = 'issued' | 'suspended' | 'withdrawn' | 'scopeChange' | 'siteChange'
export type CertificationStageStatus = 'completed' | 'upcoming' | 'pending' | 'cancelled'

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
  certificateNumber: string
  certificateStandard: string
  certificateStandardLabel: string
  lifecycleStatus: CertificationLifecycleStatus
  lifecycleStatusLabel: string
  cycleStartDate: string
  /** yyyy-mm-dd, for the date-range filter */
  cycleStartIso: string
  cycleEndDate: string
  nextSurveillanceDue: string
  nextSurveillanceDueInDays: number
  /** Registered by hand for a certificate from another system, so it has no application here. */
  migrated: boolean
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
  country?: string
  /** yyyy-mm-dd; compared with the cycle start date */
  dateFrom?: string
  dateTo?: string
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
  initialCertificationDate: string
  cycleEndDate: string
  events: ApiCycleEvent[]
}

const BASE = '/cab/certification-cycles'
/** Labels built here follow the active language (read at call time, so they are right after a switch + reload of the data), or the one picked for a PDF. */
let pdfLang: 'en' | 'ar' | undefined
const lang = () => pdfLang ?? (i18n.language?.startsWith('ar') ? 'ar' : 'en')
/** `build` must not wait for anything: the picked language holds only while it runs. */
function inLanguage<T>(language: 'en' | 'ar' | undefined, build: () => T): T {
  pdfLang = language
  try {
    return build()
  } finally {
    pdfLang = undefined
  }
}
const tr = (key: string, defaultValue: string, options?: Record<string, unknown>) => i18n.t(key, { defaultValue, lng: lang(), ...options }) as string
const fmt = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString(lang() === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })
const LIFECYCLE_DEFAULTS: Record<CertificationLifecycleStatus, string> = { issued: 'Issued', suspended: 'Suspended', withdrawn: 'Withdrawn', scopeChange: 'Change scope', siteChange: 'Change site' }
const lifecycleLabel = (s: CertificationLifecycleStatus) => tr(`cab.certification.status.${s}`, LIFECYCLE_DEFAULTS[s])
const STANDARD_LABELS: Record<string, string> = {
  ISO9001: 'Quality Management Systems',
  ISO14001: 'Environmental Management Systems',
  ISO22000: 'Food Safety Management Systems',
  ISO45001: 'Occupational Health and Safety Management Systems',
  ISO13485: 'Medical Devices Quality Management Systems',
}
const standardLabel = (key?: string) => (key && STANDARD_LABELS[`ISO${key}`] ? tr(`cab.certification.standardLabels.ISO${key}`, STANDARD_LABELS[`ISO${key}`]) : '')
const EVENT_DEFAULTS = { initial: 'Initial Certification', surveillance: 'Surveillance', recertification: 'Recertification' }
const eventLabel = (type: keyof typeof EVENT_DEFAULTS) => tr(`cab.certification.eventTypes.${type}`, EVENT_DEFAULTS[type])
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
    country: api.country ? localizedCountry(api.country, lang()) : '',
    certificateNumber: api.certificateNumber,
    certificateStandard: api.standard,
    certificateStandardLabel: standardLabel(standardKey),
    lifecycleStatus: api.lifecycleStatus,
    lifecycleStatusLabel: lifecycleLabel(api.lifecycleStatus),
    cycleStartDate: fmt(api.cycleStartDate),
    cycleStartIso: api.cycleStartDate,
    cycleEndDate: fmt(api.cycleEndDate),
    nextSurveillanceDue: fmt(dueEvent.windowEnd),
    nextSurveillanceDueInDays: dueEvent.dueInDays,
    migrated: api.applicationId === 'Migrated',
    stages: api.events.map((e) => ({
      id: e.id,
      label: e.type === 'surveillance' && e.status === 'next' && e.id !== 'surveillance-1' ? tr('cab.certification.eventTypes.nextSurveillance', 'Next Surveillance') : eventLabel(e.type),
      date: fmt(e.windowEnd),
      // a withdrawn certificate has no future stages: what was not done is cancelled
      status: api.lifecycleStatus === 'withdrawn' && e.status !== 'completed' ? 'cancelled' : STAGE_STATUS[e.status],
    })),
    upcomingActivities: api.lifecycleStatus === 'withdrawn' ? [] : api.events
      .filter((e) => e.type !== 'initial' && e.status !== 'completed')
      .slice(0, 3)
      .map((e) => ({
        id: e.id,
        date: fmt(e.windowEnd),
        activity: tr('cab.certification.activityAudit', '{{event}} Audit', { event: eventLabel(e.type) }),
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
    typeLabel: eventLabel(e.type),
    windowStart: fmt(e.windowStart),
    windowEnd: fmt(e.windowEnd),
    status: e.status === 'completed' ? 'completed' : e.status,
    statusLabel:
      e.status === 'completed'
        ? tr('cab.manageCycle.eventStatus.completed', 'Completed')
        : e.scheduled
          ? e.status === 'next' ? tr('cab.manageCycle.eventStatus.nextPlanned', 'Next · Planned') : tr('cab.manageCycle.eventStatus.planned', 'Planned')
          : e.status === 'next' ? tr('cab.manageCycle.eventStatus.nextNotPlanned', 'Next · Not planned') : tr('cab.manageCycle.eventStatus.notPlanned', 'Not planned'),
  })
  const standardKey = /ISO\s?(\d+)/i.exec(api.standard)?.[1]
  return {
    ...toCycle(api),
    cycleRangeLabel: `${api.cycleStartDate.slice(0, 4)} – ${api.cycleEndDate.slice(0, 4)}`,
    cycleStatusLabel: api.lifecycleStatus === 'withdrawn' ? tr('cab.manageCycle.cycleEnded', 'Ended (withdrawn)') : api.lifecycleStatus === 'suspended' ? tr('cab.manageCycle.cycleSuspended', 'Suspended') : tr('cab.manageCycle.cycleInProgress', 'In progress'),
    initialCertificationDate: fmt(api.initialCertificationDate),
    certificationExpiryDate: fmt(api.cycleEndDate),
    primaryContactPhone: api.primaryContactPhone,
    certificate: {
      certificateNumber: api.certificateNumber,
      standard: api.standard,
      standardLabel: standardLabel(standardKey),
      status: api.lifecycleStatus,
      statusLabel: lifecycleLabel(api.lifecycleStatus),
      validFrom: fmt(api.cycleStartDate),
      validUntil: fmt(api.cycleEndDate),
    },
    // a withdrawn certificate has no future events
    nextEvent: next && api.lifecycleStatus !== 'withdrawn'
      ? {
          ...event(next),
          dueInDays: next.dueInDays,
          responsibleCoordinator: next.plan?.leadAuditor ?? '',
          scheduled: next.scheduled,
          schedulingStatusLabel: next.plan
            ? tr('cab.manageCycle.plannedLabel', 'Planned {{plan}}', { plan: next.plan.planNumber }) + (next.plan.startDate ? ` · ${fmt(next.plan.startDate)}` : '')
            : tr('cab.manageCycle.nothingPlanned', 'Nothing planned yet'),
          planId: next.plan?.id ?? null,
        }
      : null,
    upcomingEvents: api.lifecycleStatus === 'withdrawn' ? [] : api.events.filter((e) => e.type !== 'initial' && e.status !== 'completed').map(event),
    // ponytail: scope/site changes, transfers and suspensions have no backend records yet
    recordGroups: ['scopeChanges', 'siteChanges', 'transfers', 'suspensions'].map((id) => ({ id, count: 0, records: [] })),
  }
}

/** Registers a cycle by hand for a certificate migrated from another system. */
export async function createCertificationCycle(body: {
  type: 'initial' | 'recertification'
  initialCertificationDate?: string
  notes?: string
  certificate: { organizationId: string; standard: string; certificateNumber: string; scope: string; issueDate: string; expiryDate: string }
}): Promise<CertificationCycle> {
  return toCycle(await authorizedRequest<ApiCycle>(BASE, { method: 'POST', body: JSON.stringify(body) }))
}

export async function getCertificationCycles(
  filters: CertificationCycleFilterParams = {},
  language?: 'en' | 'ar',
): Promise<CertificationCycle[]> {
  const query = filters.searchQuery?.trim().toLowerCase()
  if (!inPlan('CERTIFICATION_CYCLES')) return []
  // the filters hold texts of the page's language
  const matches = (cycle: CertificationCycle) => {
    if (query) {
      const haystack = `${cycle.clientName} ${cycle.clientId} ${cycle.certificateStandard}`.toLowerCase()
      if (!haystack.includes(query)) return false
    }
    if (filters.country && filters.country !== 'all' && cycle.country !== filters.country) return false
    if (filters.dateFrom && cycle.cycleStartIso < filters.dateFrom) return false
    if (filters.dateTo && cycle.cycleStartIso > filters.dateTo) return false
    return true
  }
  const found = (await authorizedRequest<ApiCycle[]>(BASE)).filter((api) => matches(toCycle(api)))
  return inLanguage(language, () => found.map(toCycle))
}

/** Loads one cycle for the manage page by certificate id or cycle id (CYC-0007); null when it does not exist. */
export async function getCertificationCycleDetail(cycleId: string, language?: 'en' | 'ar'): Promise<CertificationCycleDetail | null> {
  try {
    const api = await authorizedRequest<ApiCycle>(`${BASE}/${encodeURIComponent(cycleId.trim())}`)
    return inLanguage(language, () => toDetail(api))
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
    revisionNumber?: number
    certificateNumber: string
    standard: string
    status: string
    issueDate: string | null
    effectiveDate: string | null
    /** Only of a migrated certificate. */
    initialCertificationDate?: string
    expiryDate: string | null
    decisionNumber: string
    decisionDate: string | null
  }
  versions?: { id: string; revision: number; status: string; from: string | null; to: string | null }[]
  findings: { id: string; number: string; planNumber: string; type: string; classification: string; requirement: string; statement: string | null; status: string; dueDate: string | null }[]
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
    leadAuditor?: string | null
  }[]
  sites: { id: string; name: string; address: string | null; employees: number; employeesInScope: number; activities: string | null }[]
  scope: { certificateScope: string; confirmedScope: string | null; standards: { code: string; name: string }[] }
  documents: { id: string; source: 'application' | 'organization'; type: string | null; name: string; url: string; uploadedAt: string }[]
  relatedApplications: { id: string; applicationNumber: string; status: string; standards: string; createdAt: string }[]
  /** A certificate migrated from another system: no application, audits or lifecycle actions here. */
  manual?: boolean
  lifecycle: { id: string; type: string; fromStatus: string | null; toStatus: string; reason: string; by: string; at: string }[]
  siteChanges: { id: string; title: string; changeType: string; siteName: string | null; status: string; by: string; at: string }[]
  scopeChanges: { id: string; title: string; proposedScope: string | null; details: string | null; status: string; by: string; at: string }[]
  transfers: { id: string; title: string; direction: 'TRANSFER_IN' | 'TRANSFER_OUT'; otherCertificationBody: string | null; details: string | null; status: string; by: string; at: string }[]
}

const post = (path: string, body: unknown) => authorizedRequest<unknown>(path, { method: 'POST', body: JSON.stringify(body) })
export const withdrawCertificate = (certificateId: string, reason: string) => post(`/cab/certificates/${encodeURIComponent(certificateId)}/withdraw`, { reason })
export const extendCertificateValidity = (certificateId: string, newExpiryDate: string, reason: string) =>
  post(`/cab/certificates/${encodeURIComponent(certificateId)}/extend-validity`, { newExpiryDate, reason })
export const reissueCertificate = (certificateId: string, reason: string, newScope?: string) =>
  post(`/cab/certificates/${encodeURIComponent(certificateId)}/reissue`, { reason, ...(newScope ? { newScope } : {}) })
/** Suspend an ISSUED certificate, or reinstate a SUSPENDED one. */
export const changeCertificateSuspension = (certificateId: string, action: 'suspend' | 'reinstate', reason: string) =>
  post(`/cab/certificates/${encodeURIComponent(certificateId)}/${action}`, { reason })
export const createCertificateScopeChange = (certificateId: string, body: { title: string; proposedScope?: string; details?: string }) =>
  post(`/cab/certificates/${encodeURIComponent(certificateId)}/scope-changes`, body)
export const createCertificateSiteChange = (
  certificateId: string,
  body: { title: string; changeType: 'ADD_SITE' | 'REMOVE_SITE' | 'CHANGE_SITE'; siteName?: string; siteAddress?: string; details?: string }
) => post(`/cab/certificates/${encodeURIComponent(certificateId)}/site-changes`, body)
export const createCertificateTransfer = (
  certificateId: string,
  body: { title: string; direction: 'TRANSFER_IN' | 'TRANSFER_OUT'; otherCertificationBody?: string; details?: string }
) => post(`/cab/certificates/${encodeURIComponent(certificateId)}/transfers`, body)

export function getCertificationCycleExtras(cycleId: string): Promise<CertificationCycleExtras> {
  return authorizedRequest<CertificationCycleExtras>(`/cab/certification-cycles/${encodeURIComponent(cycleId)}/details`)
}
