import type { TeamSelectionState } from '@/lib/api/teamSelectionApi'
import type {
  AgendaActivity,
  AuditExecutionData,
  AuditPlan,
  AuditPlanEvent,
  AuditPlanStatus,
  AuditStageType,
  AuditTeamMember,
  AuditTravelEstimate,
  TravelNotes,
} from './cabAuditPlanningApi'
import type { StageReportState } from './stageReport'
import { assignmentToTeamMember, TEAM_ROLE_OF_LABEL } from '@/lib/teamSelection/teamMember'
import type { TeamRole } from '@/lib/teamSelection/catalog'

/**
 * Translation between the audit plan service (`/cab/audit-plans`, `/audit-plans`) and the plan the
 * pages work with. The service stores the planning: client, application, dates, team, agenda,
 * sites, remote work, travel and the send/acknowledge steps. What it has no field for (the audit
 * execution, report, history, notes) stays in the browser as `PlanExtras`.
 */

// ---------------------------------------------------------------- service shapes

export interface BackendTeamMember {
  id: string
  employeeProfileId: string
  role: TeamRole
  fullName: string | null
  professionalRole: string | null
}

export interface BackendPlan {
  id: string
  planNumber: string
  organizationId: string
  applicationId: string | null
  auditStage: string
  status: string
  specialAuditReason: string | null
  auditMode: string
  startDate: string
  endDate: string
  timezone: string
  leadAuditorId: string | null
  reviewedDurationDays: string | null
  auditObjectives: string | null
  scopeSummary: string | null
  includeRemoteActivities: boolean
  remoteActivities: string[]
  remotePlatform: string | null
  remoteNotes: string | null
  travelEstimatedTotal: number | null
  travelCurrency: string | null
  travelEstimateSnapshot: unknown
  teamAvailabilityConfirmed: boolean
  teamImpartialityConfirmed: boolean
  sentToClientAt: string | null
  clientAcknowledged: boolean
  clientAcknowledgedAt: string | null
  clientAcknowledgementNotes: string | null
  clientObjection?: {
    objectionType: 'PLAN' | 'TEAM_MEMBER'
    memberName: string | null
    reason: string
    objectedAt: string
  } | null
  objectionHistory?: {
    objectionType: 'PLAN' | 'TEAM_MEMBER'
    memberName: string | null
    reason: string
    objectedAt: string
  }[]
  executionSharedData?: Partial<PlanExtras> | null
  createdAt: string
  updatedAt: string
  organization?: { id: string; name: string; city?: string | null; address?: string | null } | null
  application?: {
    id: string
    orderNumber: string | null
    country?: string | null
    contact?: { name: string | null; email: string | null; phone: string | null }
    certificates?: {
      certificateCode?: string | null
      certificateName?: string | null
      sectors?: { iafCodes?: { code?: string }[] }[] | null
    }[]
  } | null
  teamMembers?: BackendTeamMember[]
  agendaItems?: {
    id: string
    activityTitle: string
    activityDate: string
    startTime: string
    endTime: string
    durationHours: string | null
    assignedAuditorId: string | null
  }[]
  sites?: {
    applicationBranchId: string | null
    siteName: string
    siteAddress: string | null
    onSiteTeamMemberIds: string[]
  }[]
}

export interface BackendPlanList {
  items: BackendPlan[]
  total: number
  totalPages: number
}

// ---------------------------------------------------------------- local overlay

/** Plan data the service does not store; kept in this browser, per plan. */
export interface PlanExtras {
  execution?: AuditExecutionData
  stageReport?: StageReportState
  events?: AuditPlanEvent[]
  competenceLoggedFor?: string[]
  checklistIds?: string[]
  auditTrailNote?: string
  teamConfirmed?: boolean
  teamSelection?: TeamSelectionState
  travelNotes?: TravelNotes
  siteCode?: string
  /** Every auditor of each agenda item, in agenda order: the service keeps one assigned auditor per item. */
  agendaAuditors?: string[][]
  /** Where the audit is, once it has left "Planned" (the service has no execution steps yet). */
  lifecycle?: Extract<AuditPlanStatus, 'In progress' | 'Under review' | 'Completed'>
}

const EXTRA_KEYS: (keyof PlanExtras)[] = [
  'execution',
  'stageReport',
  'events',
  'competenceLoggedFor',
  'checklistIds',
  'auditTrailNote',
  'teamConfirmed',
  'teamSelection',
  'travelNotes',
  'siteCode',
]

const LIFECYCLE: AuditPlanStatus[] = ['In progress', 'Under review', 'Completed']

/** What a save changes locally: the overlay fields in the patch, and a lifecycle status. */
export function extrasOfPatch(patch: Partial<AuditPlan>): Partial<PlanExtras> {
  const extras: Partial<PlanExtras> = {}
  for (const key of EXTRA_KEYS) {
    if (patch[key as keyof AuditPlan] !== undefined) (extras as Record<string, unknown>)[key] = patch[key as keyof AuditPlan]
  }
  if (patch.agendaActivities) extras.agendaAuditors = patch.agendaActivities.map((item) => item.auditors)
  if (patch.status && LIFECYCLE.includes(patch.status)) extras.lifecycle = patch.status as PlanExtras['lifecycle']
  return extras
}

// ---------------------------------------------------------------- vocabularies

export const STAGE_TO_BACKEND: Record<AuditStageType, string> = {
  'Stage 1': 'STAGE_1',
  'Stage 2': 'STAGE_2',
  'Surveillance 1': 'SURVEILLANCE_1',
  'Surveillance 2': 'SURVEILLANCE_2',
  Recertification: 'RECERTIFICATION',
  'Special Audit': 'SPECIAL',
}
const STAGE_FROM_BACKEND = Object.fromEntries(Object.entries(STAGE_TO_BACKEND).map(([label, code]) => [code, label])) as Record<string, AuditStageType>

const PLATFORM_TO_BACKEND: Record<string, string> = { 'Microsoft Teams': 'MICROSOFT_TEAMS', Zoom: 'ZOOM', 'Google Meet': 'GOOGLE_MEET' }
const PLATFORM_FROM_BACKEND = Object.fromEntries(Object.entries(PLATFORM_TO_BACKEND).map(([label, code]) => [code, label])) as Record<string, string>

function withAcknowledger(report: StageReportState | undefined): StageReportState | undefined {
  const ack = report?.acknowledgement as (StageReportState['acknowledgement'] & { name?: string }) | undefined
  if (!report || !ack || ack.by || !ack.name) return report
  return { ...report, acknowledgement: { ...ack, by: ack.name } }
}

function statusOf(plan: BackendPlan, extras: PlanExtras): AuditPlanStatus {
  const started = ['PLANNED', 'CLIENT_ACKNOWLEDGED', 'CLIENT_OBJECTED', 'IN_PROGRESS', 'COMPLETED'].includes(plan.status)
  // Issuing the stage report ends the execution, whatever step was saved last.
  if (started && extras.stageReport?.status === 'issued') return 'Completed'
  if (started && extras.lifecycle) return extras.lifecycle
  switch (plan.status) {
    case 'CLIENT_ACKNOWLEDGED':
      // The client approved the sent version: it gets its own status, not another "Planned".
      return 'Approved'
    case 'PLANNED':
    case 'CLIENT_OBJECTED':
      return 'Planned'
    case 'IN_PROGRESS':
      return 'In progress'
    case 'COMPLETED':
    case 'CANCELLED':
      return 'Completed'
    default:
      return 'Draft'
  }
}

const day = (value: string | null | undefined): string => (value ? value.slice(0, 10) : '')
const shortCode = (id: string): string => id.replace(/-/g, '').slice(0, 8).toUpperCase()
const daysBetween = (start: string, end: string): number => {
  const span = Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) + 1
  return Number.isFinite(span) ? Math.max(1, span) : 1
}

// ---------------------------------------------------------------- service -> page

export interface PlanContext {
  /** The page's default execution record for a plan that has none saved here. */
  buildExecution: (leadAuditor: string) => AuditExecutionData
  /** Name of a country code, for the audit client's country. */
  countryName: (code: string | null | undefined) => string
}

/** What the lead auditor's recommendation starts as, in a Stage 1 audit only. */
export const STAGE_1_RECOMMENDATION =
  'Proceed to Stage 2 audit as scheduled subject to resolution of any Stage 1 areas of concern.'

export function planFromBackend(plan: BackendPlan, extras: PlanExtras, context: PlanContext): AuditPlan {
  const members = (plan.teamMembers ?? []).map((member) =>
    assignmentToTeamMember({ personId: member.employeeProfileId, name: member.fullName ?? '', role: member.role }),
  )
  const nameOfMemberRow = (rowId: string | null | undefined): string | undefined => {
    const row = plan.teamMembers?.find((member) => member.id === rowId)
    return row ? members.find((member) => member.id === row.employeeProfileId)?.name : undefined
  }
  const lead = members.find((member) => member.role === 'Lead Auditor')
  const leadAuditor = lead?.name ?? ''
  const application = plan.application
  const certificates = (application?.certificates ?? []).map((c) => c.certificateName || c.certificateCode || '').filter(Boolean)
  const iafCodes = [
    ...new Set(
      (application?.certificates ?? []).flatMap((c) =>
        (c.sectors ?? []).flatMap((sector) => (sector.iafCodes ?? []).map((entry) => entry.code ?? '').filter(Boolean)),
      ),
    ),
  ].sort()
  const site = plan.sites?.[0]
  // "No Branch" and "N/A" are placeholders of an application without branches, not a site.
  const placeholder = (value?: string | null) => !value || /^(no branch|n\/a)$/i.test(value.trim())
  const siteName = (placeholder(site?.siteName) ? '' : site?.siteName) || plan.organization?.name || ''
  const siteAddress = (placeholder(site?.siteAddress) ? '' : site?.siteAddress) || plan.organization?.address || plan.organization?.city || ''
  // The execution passed in here is the saved workspace, which is newer than anything the plan still
  // carries in executionSharedData, so it wins.
  const mergedExtras: PlanExtras = {
    ...(plan.executionSharedData ?? {}),
    ...extras,
  }
  const agenda: AgendaActivity[] = (plan.agendaItems ?? []).map((item, index) => {
    const assigned = nameOfMemberRow(item.assignedAuditorId)
    const all = mergedExtras.agendaAuditors?.[index]
    return {
      id: item.id,
      date: day(item.activityDate),
      startTime: item.startTime,
      endTime: item.endTime,
      activity: item.activityTitle,
      auditors: all && all[0] === assigned ? all : assigned ? [assigned] : [],
      durationHours: Number(item.durationHours ?? 0),
    }
  })
  const totalEffortHours = agenda.reduce((total, item) => total + item.durationHours, 0)
  const start = day(plan.startDate)
  const end = day(plan.endDate)
  const sent = Boolean(plan.sentToClientAt)
  const defaultExec = context.buildExecution(leadAuditor)
  const savedExec = mergedExtras.execution
  const base: AuditExecutionData = savedExec
    ? {
        ...defaultExec,
        ...savedExec,
        preparation: { ...defaultExec.preparation, ...savedExec.preparation },
        openingMeeting: { ...defaultExec.openingMeeting, ...savedExec.openingMeeting },
        checklists: savedExec.checklists ?? defaultExec.checklists,
        timeSpent: savedExec.timeSpent ?? defaultExec.timeSpent,
        teamReview: { ...defaultExec.teamReview, ...savedExec.teamReview },
        closingMeeting: { ...defaultExec.closingMeeting, ...savedExec.closingMeeting },
        report: { ...defaultExec.report, ...savedExec.report },
      }
    : defaultExec
  // Every audit used to start with the Stage 1 sentence: other stages write their own, while the report is still open.
  const reportOpen = ['draft', 'returned'].includes(mergedExtras.stageReport?.status ?? 'draft')
  if (plan.auditStage !== 'STAGE_1' && reportOpen && base.report.recommendation === STAGE_1_RECOMMENDATION) {
    base.report = { ...base.report, recommendation: '' }
  }
  const serverObjection =
    plan.status === 'CLIENT_OBJECTED' && plan.clientObjection
      ? {
          decision: 'objection' as const,
          objectionType: plan.clientObjection.objectionType,
          ...(plan.clientObjection.memberName ? { memberName: plan.clientObjection.memberName } : {}),
          reason: plan.clientObjection.reason,
          at: plan.clientObjection.objectedAt,
        }
      : null
  const execution: AuditExecutionData = {
    ...base,
    preparation: {
      ...base.preparation,
      planSentToClient: sent,
      planConfirmedByClient: plan.clientAcknowledged,
      clientResponse: serverObjection
        ? serverObjection
        : plan.clientAcknowledged
          ? { decision: 'confirmed', at: plan.clientAcknowledgedAt ?? plan.updatedAt }
          : plan.status === 'PLANNED'
            ? null
            : sent
              ? base.preparation.clientResponse
              : null,
    },
  }
  const objectionEvents: AuditPlanEvent[] = (plan.objectionHistory ?? []).map((entry, idx) => ({
    id: `client-objection-${plan.id}-${idx}`,
    at: entry.objectedAt,
    action: 'client.objection',
    detail:
      entry.objectionType === 'TEAM_MEMBER' && entry.memberName
        ? `${entry.memberName}: ${entry.reason}`
        : entry.reason,
  }))
  const derivedEvents: AuditPlanEvent[] = [
    ...(sent ? [{ id: `plan-sent-${plan.id}`, at: plan.sentToClientAt!, action: 'plan.sent' }] : []),
    ...(plan.clientAcknowledged
      ? [{ id: `client-confirmed-${plan.id}`, at: plan.clientAcknowledgedAt ?? plan.updatedAt, action: 'client.confirmed', ...(plan.clientAcknowledgementNotes ? { detail: plan.clientAcknowledgementNotes } : {}) }]
      : []),
    ...objectionEvents,
  ]
  const saved = mergedExtras.events ?? []
  const events = [...saved, ...derivedEvents.filter((event) => !saved.some((own) => own.id === event.id || (own.action === event.action && Math.abs(Date.parse(own.at) - Date.parse(event.at)) < 60_000)))].sort((a, b) => a.at.localeCompare(b.at))
  const snapshot = plan.travelEstimateSnapshot as Partial<AuditTravelEstimate> | null
  const special = plan.auditStage === 'SPECIAL'

  return {
    id: plan.id,
    planNumber: plan.planNumber,
    organizationId: plan.organizationId,
    clientName: plan.organization?.name ?? '',
    clientCode: shortCode(plan.organizationId),
    country: context.countryName(application?.country),
    stage: STAGE_FROM_BACKEND[plan.auditStage] ?? 'Special Audit',
    applicationId: plan.applicationId,
    applicationNumber: application?.orderNumber ?? '',
    standardName: special && !certificates.length ? 'Special Audit' : certificates.join(', '),
    standards: certificates,
    iafCodes,
    reviewedDurationCode: special ? '' : `DUR-${plan.planNumber.replace(/\D/g, '')}`,
    // The service carries each stage's days from the accepted quotation. Without one, use the plan's own agenda
    // (8 h = 1 day, as for the time spent), or its dates while the agenda is empty.
    reviewedDurationDays:
      Number(plan.reviewedDurationDays) || Number((totalEffortHours / 8).toFixed(2)) || daysBetween(start, end),
    totalEffortHours,
    siteCode: mergedExtras.siteCode ?? `SITE-${site?.applicationBranchId ? shortCode(site.applicationBranchId).slice(0, 4) : '001'}`,
    siteName,
    siteAddress,
    primaryContactName: application?.contact?.name ?? '',
    primaryContactEmail: application?.contact?.email ?? '',
    primaryContactPhone: application?.contact?.phone ?? '',
    proposedStartDate: start,
    proposedEndDate: end,
    durationDays: daysBetween(start, end),
    timezone: plan.timezone,
    leadAuditor,
    auditTeam: members.filter((member) => member.role !== 'Observer').map((member) => member.name),
    teamMembers: members,
    auditTrailNote: mergedExtras.auditTrailNote ?? '',
    teamConfirmed: mergedExtras.teamConfirmed ?? plan.status !== 'DRAFT',
    teamSelection: mergedExtras.teamSelection,
    auditObjectives: plan.auditObjectives ?? '',
    scopeSummary: plan.scopeSummary ?? '',
    status: statusOf(plan, mergedExtras),
    agendaActivities: agenda,
    siteAllocation: {
      siteCode: mergedExtras.siteCode ?? `SITE-${site?.applicationBranchId ? shortCode(site.applicationBranchId).slice(0, 4) : '001'}`,
      siteName,
      onSitePersonnel: (site?.onSiteTeamMemberIds ?? []).map(nameOfMemberRow).filter((name): name is string => Boolean(name)),
      siteAddress,
      applicationBranchId: site?.applicationBranchId ?? null,
    },
    remoteActivities: {
      enabled: plan.includeRemoteActivities,
      activities: plan.remoteActivities ?? [],
      platform: PLATFORM_FROM_BACKEND[plan.remotePlatform ?? ''] ?? 'Microsoft Teams',
      notes: plan.remoteNotes ?? '',
    },
    travelNotes: mergedExtras.travelNotes ?? { details: '' },
    ...(snapshot && snapshot.mode && snapshot.lines ? { travelEstimate: snapshot as AuditTravelEstimate } : {}),
    teamDeclarations: {
      availabilityConfirmed: plan.teamAvailabilityConfirmed,
      noConflictsDeclared: plan.teamImpartialityConfirmed,
    },
    events,
    competenceLoggedFor: mergedExtras.competenceLoggedFor,
    checklistIds: mergedExtras.checklistIds,
    execution,
    // The service records the acknowledging person as `name`; the pages read `by`.
    stageReport: withAcknowledger(mergedExtras.stageReport),
    version: 1,
    createdAt: plan.createdAt,
    updatedAt: plan.updatedAt,
  }
}

// ---------------------------------------------------------------- page -> service

/** The service-side value of every field the service stores, worked out from a whole page plan. */
export function payloadFromPlan(plan: AuditPlan): Record<string, unknown> {
  const team: AuditTeamMember[] = plan.teamMembers ?? []
  const idOfName = (name: string | undefined): string | undefined => team.find((member) => member.name === name)?.id
  const lead = team.find((member) => member.role === 'Lead Auditor')
  const site = plan.siteAllocation
  const estimate = plan.travelEstimate
  const payload: Record<string, unknown> = {
    auditStage: STAGE_TO_BACKEND[plan.stage],
    startDate: plan.proposedStartDate,
    endDate: plan.proposedEndDate,
    timezone: plan.timezone,
    leadAuditorId: lead?.id ?? null,
    auditObjectives: plan.auditObjectives || null,
    scopeSummary: plan.scopeSummary || null,
    includeRemoteActivities: plan.remoteActivities.enabled,
    remoteActivities: plan.remoteActivities.activities,
    remotePlatform: PLATFORM_TO_BACKEND[plan.remoteActivities.platform] ?? null,
    remoteNotes: plan.remoteActivities.notes || null,
    teamAvailabilityConfirmed: plan.teamDeclarations.availabilityConfirmed,
    teamImpartialityConfirmed: plan.teamDeclarations.noConflictsDeclared,
    executionSharedData: {
      execution: plan.execution,
      stageReport: plan.stageReport,
      travelNotes: plan.travelNotes,
      events: plan.events,
      competenceLoggedFor: plan.competenceLoggedFor,
      checklistIds: plan.checklistIds,
      auditTrailNote: plan.auditTrailNote,
      teamConfirmed: plan.teamConfirmed,
      teamSelection: plan.teamSelection,
      siteCode: plan.siteCode,
      agendaAuditors: plan.agendaActivities.map((item) => item.auditors),
      ...(plan.status === 'In progress' || plan.status === 'Under review' || plan.status === 'Completed'
        ? { lifecycle: plan.status }
        : {}),
    },
    teamMembers: team.map((member) => ({ employeeProfileId: member.id, role: TEAM_ROLE_OF_LABEL[member.role] ?? 'AUDITOR' })),
    agendaItems: plan.agendaActivities.map((item, index) => ({
      sequenceOrder: index + 1,
      activityTitle: item.activity,
      activityDate: item.date,
      startTime: item.startTime,
      endTime: item.endTime,
      durationHours: item.durationHours,
      employeeProfileId: idOfName(item.auditors[0]) ?? null,
    })),
    sites: [
      {
        applicationBranchId: site.applicationBranchId ?? null,
        siteName: site.siteName,
        siteAddress: site.siteAddress || null,
        isHeadOffice: true,
        onSiteEmployeeProfileIds: site.onSitePersonnel.map(idOfName).filter((id): id is string => Boolean(id)),
      },
    ],
  }
  if (estimate) {
    payload.travelEstimatedTotal = estimate.total
    payload.travelCurrency = estimate.currency
    payload.travelEstimateSnapshot = estimate
    payload.travelSites = estimate.sites.filter((row) => row.name).map((row) => ({ siteName: row.name, city: row.cityKey || row.address || row.name }))
    payload.travelAuditors = estimate.team
      .map((row) => ({ employeeProfileId: idOfName(row.name), travelsFrom: row.baseKey || 'CAB office' }))
      .filter((row) => row.employeeProfileId)
  }
  return payload
}

/** The fields of `next` that differ from `previous`. */
export function changedFields(next: Record<string, unknown>, previous: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(next).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(previous[key])))
}
