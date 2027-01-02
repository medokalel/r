import type { TeamSelectionState } from '@/lib/api/teamSelectionApi'
import type { Approval } from '@/lib/api/memberApi'
import { inPlan } from '@/lib/subscription/store'
import { authorizedRequest, everyItem } from '@/lib/api/authorizedClient'
import { isAuditClientSession, onAccountChange } from '@/lib/authStorage'
import { fetchExecutionWorkspaces, saveExecutionWorkspace } from '@/lib/api/auditExecutionApi'
import { hydrateAuditStore } from '@/lib/api/auditStore'
import { getCountryOptions } from '@/lib/countries'
import {
  changedFields,
  payloadFromPlan,
  STAGE_1_RECOMMENDATION,
  planFromBackend,
  STAGE_TO_BACKEND,
  type BackendPlan,
  type BackendPlanList,
  type PlanContext,
} from './auditPlanMapping'
import type { StageReportState } from './stageReport'
import { isoToday } from '@/lib/timeZone'

export type AuditStageType =
  | 'Stage 1'
  | 'Stage 2'
  | 'Surveillance 1'
  | 'Surveillance 2'
  | 'Recertification'
  | 'Special Audit'

/**
 * Where the plan is in its life. `Approved` is the service's CLIENT_ACKNOWLEDGED: the client has
 * approved the version that was sent, so the plan is agreed but not started yet.
 */
export type AuditPlanStatus =
  | 'Draft'
  | 'Planned'
  | 'Approved'
  | 'In progress'
  | 'Under review'
  | 'Completed'

export interface AuditTeamMember {
  id: string
  name: string
  initials: string
  role: 'Lead Auditor' | 'Auditor' | 'Technical Expert' | 'Trainee Auditor' | 'Observer'
  passesChecks: boolean
  schemes: string[]
  iafCodes: string[]
  country: string
  reason?: string
}

export interface AgendaActivity {
  id: string
  date: string
  startTime: string
  endTime: string
  activity: string
  auditors: string[]
  durationHours: number
}

export interface SiteAllocation {
  siteCode: string
  siteName: string
  onSitePersonnel: string[]
  siteAddress: string
  /** The application branch this site is, when it was taken from the application. */
  applicationBranchId?: string | null
}

export interface RemoteActivities {
  enabled: boolean
  activities: string[]
  platform: string
  notes: string
}

export interface TravelNotes {
  details: string
}

/** The travel cost estimate saved with a plan: the inputs it was worked out from and the result. */
export interface AuditTravelEstimate {
  mode: 'ON_SITE' | 'HYBRID' | 'REMOTE'
  firstDay: string
  lastDay: string
  sites: { name: string; address: string; cityKey: string; onsite: boolean }[]
  /** `baseKey` is empty when the auditor travels from the CAB's office city. */
  team: { name: string; baseKey: string }[]
  currency: string
  total: number
  lines: { key: string; amount: number }[]
  bySite: { name: string; total: number }[]
  savedAt: string
}

export interface TeamDeclarations {
  availabilityConfirmed: boolean
  noConflictsDeclared: boolean
  conflictNotes?: string
}

export type ChecklistResultValue =
  | 'Conforming'
  | 'Observation'
  | 'OFI'
  | 'Minor NC'
  | 'Major NC'
  | 'Not audited'
  | 'N/A'
  | ''

export interface ChecklistItem {
  id: string
  clauseRef: string
  title: string
  mandatory: boolean
  description: string
  whatToLookFor: string
  evidenceToAskFor: string[]
  result: ChecklistResultValue
  evidenceNotes: string
  documentsSampled: string
  peopleInterviewed: string
  photoName?: string
  /** Stored file of the photo. Items saved before photos were uploaded only have the name. */
  photoPath?: string
  /** Code of the finding raised for this item from the conduct step (FND-01, ...). */
  findingCode?: string
}

export interface AuditChecklistSection {
  id: string
  title: string
  libraryTag: string
  assignedAuditor: string
  items: ChecklistItem[]
}

export interface TimeSpentEntry {
  id: string
  auditor: string
  date: string
  hours: number
  activity: string
  remote: boolean
}

export interface AttendeeRecord {
  id: string
  name: string
  position: string
  organization: 'Client' | 'Audit team' | 'Observer'
  attendedRemotely: boolean
  signatureMode?: 'draw' | 'type' | 'upload'
  signatureValue?: string
}

export interface DailyWrapUp {
  id: string
  date: string
  notes: string
}

export interface AuditExecutionData {
  /** False until the team presses "Start execution" on the start screen. */
  started: boolean
  activeStep: 1 | 2 | 3 | 4 | 5 | 6 | 7
  completedSteps: number[]
  preparation: {
    agreementId: string
    agreementActive: boolean
    planSentToClient: boolean
    planConfirmedByClient: boolean
    /** The client's latest decision on the sent plan (client-side phase 2).
     *  Null until the client confirms or objects. The demo shortcuts that set
     *  planConfirmedByClient directly leave this null. */
    clientResponse: ClientPlanResponse | null
    declarationsCompleted: boolean
    clientDocumentsReviewed: boolean
    preparationNotes: string
  }
  openingMeeting: {
    agendaConfirmed: boolean
    confidentialityGiven: boolean
    meetingNotes: string
    attendees: AttendeeRecord[]
  }
  checklists: AuditChecklistSection[]
  timeSpent: TimeSpentEntry[]
  /** Why the recorded days differ from the planned ones; required to complete the step when they do. */
  timeDifferenceReason?: string
  /** Why the audit started before its planned first day; required then. */
  earlyStartReason?: string
  teamReview: {
    dailyWrapUps: DailyWrapUp[]
    gradingConsensus: boolean
    internalTeamNotes: string
  }
  closingMeeting: {
    findingsPresented: boolean
    clientPosition: 'Agrees' | 'Partly agrees' | 'Disagrees' | ''
    clientComments: string
    ncResponseDueBy: string
    closingNotes: string
    attendees: AttendeeRecord[]
  }
  report: {
    executiveSummary: string
    recommendation: string
    reportFinalized: boolean
    /** Phase 2: the report step prepared its hand-off to the stage report workspace. */
    handoffReady: boolean
  }
}

export interface ClientPlanResponse {
  decision: 'confirmed' | 'objection'
  /** Whether the client objected to the plan/dates as a whole or to a specific team member. */
  objectionType?: 'PLAN' | 'TEAM_MEMBER'
  /** Name of the team member the client objected to (TEAM_MEMBER objection only). */
  memberName?: string
  /** The client's stated reason (objection only). */
  reason?: string
  at: string
}

export interface AuditPlanEvent {
  id: string
  at: string
  /** Machine-readable action, e.g. `lifecycle.start`, `team.confirmed`, `team.exception`. */
  action: string
  detail?: string
}

export interface AuditPlan {
  id: string
  planNumber: string
  /** The audit client (organization) the plan is for. */
  organizationId?: string
  applicationId?: string | null
  clientName: string
  clientCode: string
  country: string
  stage: AuditStageType
  applicationNumber: string
  standardName: string
  standards: string[]
  /** IAF codes of the sectors the client declared for the audit; empty when unknown. */
  iafCodes?: string[]
  reviewedDurationCode: string
  reviewedDurationDays: number
  totalEffortHours: number
  siteCode: string
  siteName: string
  siteAddress: string
  primaryContactName: string
  primaryContactEmail: string
  primaryContactPhone: string
  proposedStartDate: string
  proposedEndDate: string
  durationDays: number
  timezone: string
  leadAuditor: string
  auditTeam: string[]
  teamMembers: AuditTeamMember[]
  auditTrailNote?: string
  teamConfirmed?: boolean
  /** Exceptions, confirmation and history of the team, the same for everyone who opens the plan. */
  teamSelection?: TeamSelectionState
  auditObjectives: string
  scopeSummary: string
  status: AuditPlanStatus
  agendaActivities: AgendaActivity[]
  siteAllocation: SiteAllocation
  remoteActivities: RemoteActivities
  travelNotes: TravelNotes
  travelEstimate?: AuditTravelEstimate
  teamDeclarations: TeamDeclarations
  /** Plan history: lifecycle steps, team confirmation, exception requests. */
  events?: AuditPlanEvent[]
  /** Names of the team members whose competence log received this audit on completion. */
  competenceLoggedFor?: string[]
  /** Audit checklists attached to this plan (library or custom checklist ids). */
  checklistIds?: string[]
  execution: AuditExecutionData
  /** Phase 3: the stage report drafted, reviewed and issued from the stage report page. */
  stageReport?: StageReportState
  version: number
  createdAt: string
  updatedAt: string
}

export interface ClientApplicationOption {
  id: string
  /** The certification application this audit belongs to. */
  applicationId: string | null
  /** The accountant confirmed the payment of its quotation; the audit is planned after that. */
  paid: boolean
  /** The next audit of the application. */
  due?: boolean
  /** An audit before it is not finished, so it cannot be planned yet. */
  waits?: boolean
  /** The application branch that is the audit site. */
  branchId: string | null
  type: 'application' | 'cycle' | 'special'
  label: string
  stage: AuditStageType
  applicationNumber: string
  standardName: string
  standards: string[]
  reviewedDurationDays: number
  siteCode: string
  siteName: string
  siteAddress: string
  /** The certification scope of the application: the one scope used in the plan, report, decision and certificate. */
  scope: string
}

export interface AuditPlanningClient {
  organizationId: string
  code: string
  name: string
  country: string
  primaryContactName: string
  primaryContactEmail: string
  primaryContactPhone: string
  options: ClientApplicationOption[]
}

export function buildDefaultExecution(agreementId = '', agreementActive = false): AuditExecutionData {
  return {
    started: false,
    activeStep: 1,
    completedSteps: [],
    preparation: {
      agreementId,
      agreementActive,
      planSentToClient: false,
      planConfirmedByClient: false,
      clientResponse: null,
      declarationsCompleted: true,
      clientDocumentsReviewed: false,
      preparationNotes: '',
    },
    openingMeeting: {
      agendaConfirmed: false,
      confidentialityGiven: false,
      meetingNotes: '',
      attendees: [],
    },
    checklists: [],
    timeSpent: [],
    teamReview: {
      dailyWrapUps: [],
      gradingConsensus: false,
      internalTeamNotes: '',
    },
    closingMeeting: {
      findingsPresented: false,
      clientPosition: '',
      clientComments: '',
      ncResponseDueBy: '',
      closingNotes: '',
      attendees: [],
    },
    report: {
      executiveSummary: '',
      recommendation: STAGE_1_RECOMMENDATION, // blank outside Stage 1, see planFromBackend
      reportFinalized: false,
      handoffReady: false,
    },
  }
}

// ---------------------------------------------------------------- audit plan service

/**
 * Audit plans come from the audit plan service: the CAB's own plans for a CAB user, the plans
 * sent to the organization for an audit client. What the service has no field for (the audit
 * execution, report, history, notes) is kept with the plan on the server: see `PlanExtras`.
 */

const CACHE_MS = 30_000

let countryNames: Map<string, string> | null = null
const planContext: PlanContext = {
  buildExecution: () => buildDefaultExecution('', false),
  countryName: (code) => {
    if (!code) return ''
    countryNames ??= new Map(getCountryOptions('en').map((option) => [option.code, option.name]))
    return countryNames.get(code.toUpperCase()) ?? code
  },
}

const servicePath = () => (isAuditClientSession() ? '/audit-plans' : '/cab/audit-plans')

let cache: { path: string; at: number; plans: AuditPlan[] } | null = null
let loading: Promise<AuditPlan[]> | null = null
const forgetCache = () => {
  cache = null
}
onAccountChange(() => {
  cache = null
  loading = null
})

/** Every plan of the signed-in CAB (or sent to the signed-in client), newest first. */
async function loadPlans(): Promise<AuditPlan[]> {
  if (!inPlan('AUDIT_PLANNING')) return []
  const path = servicePath()
  if (cache && cache.path === path && Date.now() - cache.at < CACHE_MS) return cache.plans
  loading ??= (async () => {
    const [list, , workspaces] = await Promise.all([
      everyItem<BackendPlanList['items'][number]>(`${path}?details=true`),
      hydrateAuditStore(),
      // the audit client reads its progress from the plan itself; the workspaces are the CAB's
      isAuditClientSession() ? {} : fetchExecutionWorkspaces(),
    ])
    const plans = list.map((plan) => {
      const workspaceExecution = executionFromWorkspace((workspaces as Record<string, unknown>)[plan.id])
      return planFromBackend(plan, workspaceExecution ? { execution: workspaceExecution } : {}, planContext)
    })
    cache = { path, at: Date.now(), plans }
    return plans
  })().finally(() => {
    loading = null
  })
  return loading
}

export interface AuditPlanFilters {
  search?: string
  plannedPeriod?: string
  country?: string
  status?: string
}

export async function fetchAuditPlans(filters?: AuditPlanFilters): Promise<AuditPlan[]> {
  let plans = await loadPlans()

  if (filters) {
    if (filters.search && filters.search.trim()) {
      const q = filters.search.trim().toLowerCase()
      plans = plans.filter(
        (p) =>
          p.planNumber.toLowerCase().includes(q) ||
          p.clientName.toLowerCase().includes(q) ||
          p.clientCode.toLowerCase().includes(q) ||
          p.leadAuditor.toLowerCase().includes(q) ||
          p.standardName.toLowerCase().includes(q) ||
          p.standards.some((s) => s.toLowerCase().includes(q)),
      )
    }

    if (filters.country && filters.country !== 'All') {
      plans = plans.filter((p) => p.country.toLowerCase() === filters.country!.toLowerCase())
    }

    if (filters.status && filters.status !== 'All') {
      plans = plans.filter((p) => p.status.toLowerCase() === filters.status!.toLowerCase())
    }
  }

  return plans
}

/** `fresh` asks the service again, for what a colleague may have changed a moment ago. */
export async function fetchAuditPlanById(idOrNumber: string, fresh = false): Promise<AuditPlan | null> {
  if (fresh) forgetCache()
  const found = (await loadPlans()).find((p) => p.id === idOrNumber || p.planNumber === idOrNumber)
  return found ? { ...found, execution: normalizeExecution(found.execution) } : null
}

/** Older stored executions predate the start screen: treat them as started. */
function normalizeExecution(execution: AuditExecutionData): AuditExecutionData {
  if (typeof execution.started === 'boolean') return execution
  return { ...execution, started: execution.completedSteps.length > 0 }
}

/**
 * A saved execution workspace as a full execution: every section is filled out against a fresh one, so
 * a workspace written by an older build (or a partial one) still loads instead of breaking the page.
 * The plan's own server fields (sent, acknowledged) still win over what the workspace remembers.
 */
function executionFromWorkspace(raw: unknown): AuditExecutionData | null {
  if (!raw || typeof raw !== 'object') return null
  const stored = ((raw as { data?: unknown }).data ?? raw) as Partial<AuditExecutionData>
  const base = buildDefaultExecution()
  return {
    ...base,
    ...stored,
    started: typeof stored.started === 'boolean' ? stored.started : (stored.completedSteps?.length ?? 0) > 0,
    activeStep: stored.activeStep ?? base.activeStep,
    completedSteps: stored.completedSteps ?? base.completedSteps,
    preparation: { ...base.preparation, ...stored.preparation },
    openingMeeting: { ...base.openingMeeting, ...stored.openingMeeting },
    checklists: stored.checklists ?? base.checklists,
    timeSpent: stored.timeSpent ?? base.timeSpent,
    teamReview: { ...base.teamReview, ...stored.teamReview },
    closingMeeting: { ...base.closingMeeting, ...stored.closingMeeting },
    report: { ...base.report, ...stored.report },
  }
}

/** Saves the audit execution, and makes the next read of the plans see it. */
export async function saveExecution(planId: string, execution: AuditExecutionData): Promise<void> {
  forgetCache()
  try {
    await saveExecutionWorkspace(planId, execution)
  } finally {
    forgetCache()
  }
}

/**
 * Saves changes to a plan. The fields the service stores are sent in one update (only the ones
 * that changed); setting the status to "Planned" sends the plan to the client; everything else
 * is kept in this browser. Rejects with the service's message when it refuses a change.
 */
export async function saveAuditPlan(patch: Partial<AuditPlan> & { id?: string }): Promise<AuditPlan> {
  const key = patch.id ?? patch.planNumber
  const existing = key ? await fetchAuditPlanById(key, true) : null
  if (!existing) throw new Error('Audit plan not found.')

  if (!isAuditClientSession()) {
    // The workspace is what is read back as the execution, so a changed execution belongs there.
    if (patch.execution) await saveExecution(existing.id, patch.execution)
    const changes = changedFields(payloadFromPlan({ ...existing, ...patch } as AuditPlan), payloadFromPlan(existing))
    if (Object.keys(changes).length) {
      await authorizedRequest(`/cab/audit-plans/${existing.id}`, { method: 'PATCH', body: JSON.stringify(changes) })
    }
    // Also a plan that was sent before: after an objection or a change the client answers the new version.
    if (patch.status === 'Planned' && (existing.status === 'Draft' || existing.status === 'Planned')) {
      await authorizedRequest(`/cab/audit-plans/${existing.id}/send`, { method: 'POST', body: '{}' })
    }
  }
  forgetCache()
  return (await fetchAuditPlanById(existing.id))!
}

export interface TeamAssignment {
  employeeId: string
  name: string
  answer: 'WAITING' | 'ACCEPTED' | 'DECLINED'
  reason?: string | null
}
/** What has to happen inside the CAB before the plan is sent; only people who sign in are in `assignments`. */
export interface TeamSteps {
  teamApproval: Approval | null
  assignments: TeamAssignment[]
  updatedAt?: string
}
export const getTeamSteps = (planId: string) => authorizedRequest<TeamSteps>(`/cab/audit-plans/${planId}`)
export const answerPlanTeam = (planId: string, approved: boolean, note: string) =>
  authorizedRequest<TeamSteps>(`/cab/audit-plans/${planId}/team-approval`, { method: 'POST', body: JSON.stringify({ approved, note: note.trim() || null }) })
export const answerAssignment = (planId: string, answer: 'ACCEPTED' | 'DECLINED', reason: string) =>
  authorizedRequest<TeamSteps>(`/cab/audit-plans/${planId}/assignment`, { method: 'POST', body: JSON.stringify({ answer, reason: reason.trim() || null }) })

export interface NewAuditPlan {
  organizationId: string
  applicationId: string | null
  stage: AuditStageType
  startDate: string
  endDate: string
  /** CabEmployeeProfile.id of the lead auditor. */
  leadAuditorId: string
  specialAuditReason?: string
  reviewedDurationDays?: number
  auditObjectives: string
  scopeSummary: string
  site?: { applicationBranchId: string | null; siteName: string; siteAddress: string; siteCode?: string }
  agreement: { id: string; active: boolean }
}

/** Creates a draft plan with its lead auditor as the first team member. */
export async function createAuditPlan(input: NewAuditPlan): Promise<AuditPlan> {
  const created = await authorizedRequest<BackendPlan>('/cab/audit-plans', {
    method: 'POST',
    body: JSON.stringify({
      organizationId: input.organizationId,
      applicationId: input.applicationId,
      auditStage: STAGE_TO_BACKEND[input.stage],
      startDate: input.startDate,
      endDate: input.endDate,
      leadAuditorId: input.leadAuditorId,
      ...(input.specialAuditReason ? { specialAuditReason: input.specialAuditReason } : {}),
      ...(input.reviewedDurationDays ? { reviewedDurationDays: input.reviewedDurationDays } : {}),
      auditObjectives: input.auditObjectives,
      scopeSummary: input.scopeSummary,
      executionSharedData: {
        execution: buildDefaultExecution(input.agreement.id, input.agreement.active),
        ...(input.site?.siteCode ? { siteCode: input.site.siteCode } : {}),
      },
      teamMembers: [{ employeeProfileId: input.leadAuditorId, role: 'TEAM_LEADER' }],
      ...(input.site
        ? {
            sites: [
              {
                applicationBranchId: input.site.applicationBranchId,
                siteName: input.site.siteName,
                siteAddress: input.site.siteAddress || null,
                isHeadOffice: true,
                onSiteEmployeeProfileIds: [input.leadAuditorId],
              },
            ],
          }
        : {}),
    }),
  })
  forgetCache()
  return (await fetchAuditPlanById(created.id))!
}

/** The audit client confirms a plan the CAB sent. */
export async function acknowledgeAuditPlan(planId: string, notes?: string): Promise<AuditPlan> {
  await authorizedRequest(`/audit-plans/${planId}/acknowledge`, {
    method: 'POST',
    body: JSON.stringify(notes?.trim() ? { clientAcknowledgementNotes: notes.trim() } : {}),
  })
  forgetCache()
  return (await fetchAuditPlanById(planId))!
}

/** The audit client submits an objection to the plan/dates or to a specific team member. */
export async function objectAuditPlan(
  planId: string,
  payload: { objectionType: 'PLAN' | 'TEAM_MEMBER'; memberName?: string; reason: string },
): Promise<AuditPlan> {
  await authorizedRequest(`/audit-plans/${planId}/object`, {
    method: 'POST',
    body: JSON.stringify({
      objectionType: payload.objectionType,
      ...(payload.objectionType === 'TEAM_MEMBER' && payload.memberName
        ? { memberName: payload.memberName.trim() }
        : {}),
      reason: payload.reason.trim(),
    }),
  })
  forgetCache()
  return (await fetchAuditPlanById(planId))!
}

/** The audit client confirms receipt of an issued stage report on the server. */
export async function confirmAuditReportReceipt(
  planId: string,
  payload: { name: string; note?: string; signature: string },
): Promise<AuditPlan> {
  await authorizedRequest(`/audit-plans/${planId}/confirm-report`, {
    method: 'POST',
    body: JSON.stringify({
      name: payload.name.trim(),
      signature: payload.signature,
      ...(payload.note?.trim() ? { note: payload.note.trim() } : {}),
    }),
  })
  forgetCache()
  return (await fetchAuditPlanById(planId))!
}

export function exportAuditPlansToFormat(plans: AuditPlan[], format: 'csv' | 'json' | 'excel'): void {
  if (format === 'json') {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(plans, null, 2))
    const dlAnchorElem = document.createElement('a')
    dlAnchorElem.setAttribute('href', dataStr)
    dlAnchorElem.setAttribute('download', `audit_plans_${isoToday()}.json`)
    dlAnchorElem.click()
    return
  }

  const headers = [
    'Audit Plan',
    'Client Name',
    'Client Code',
    'Country',
    'Stage',
    'Standards',
    'Sites',
    'Start Date',
    'End Date',
    'Duration Days',
    'Lead Auditor',
    'Status',
  ]
  const rows = plans.map((p) => [
    p.planNumber,
    `"${p.clientName}"`,
    p.clientCode,
    p.country,
    p.stage,
    `"${p.standards.join(' | ')}"`,
    `"${p.siteName}"`,
    p.proposedStartDate,
    p.proposedEndDate,
    p.durationDays,
    `"${p.leadAuditor}"`,
    p.status,
  ])

  const csvContent =
    'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n')
  const encodedUri = encodeURI(csvContent)
  const link = document.createElement('a')
  link.setAttribute('href', encodedUri)
  link.setAttribute('download', `audit_plans_${isoToday()}.csv`)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}
