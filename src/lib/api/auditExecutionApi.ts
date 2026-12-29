/**
 * Client for the audit execution service (`/cab/audit-plans/:id/execution`, `/cab/audit-executions/...`,
 * `/cab/audit-findings/...`). Findings are rows of the service; the page-level fields it has no column
 * for (finding code, clause, checklist item, evidence links, comments) travel in `additionalComments`
 * after a marker, so a finding reads back exactly as it was saved.
 */

import { inPlan } from '@/lib/subscription/store'
import { authorizedRequest } from '@/lib/api/authorizedClient'
import type { AttendeeRecord, AuditExecutionData } from '@/lib/api/cabAuditPlanningApi'
import type { FindingRecord } from '@/lib/api/cabAuditReportingApi'

export interface BackendExecution {
  id: string
  auditPlanId: string
  status: 'DRAFT' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED'
  auditPlan?: { id: string; planNumber: string }
}

interface BackendFinding {
  id: string
  auditExecutionId: string
  findingNumber: string
  findingType: string
  classification: string
  requirementReference: string
  objectiveEvidence: string | null
  findingStatement: string | null
  processArea: string | null
  dueDate: string | null
  responsibleContact: string | null
  additionalComments: string | null
  status: 'DRAFT' | 'SUBMITTED'
  createdAt: string
}

const MARK = '\n<!--icasco:'
const TYPE_TO_BACKEND: Record<string, string> = {
  Nonconformity: 'NONCONFORMITY',
  Observation: 'OBSERVATION',
  Opportunity: 'OPPORTUNITY_FOR_IMPROVEMENT',
}
const TYPE_FROM_BACKEND = Object.fromEntries(Object.entries(TYPE_TO_BACKEND).map(([k, v]) => [v, k]))

interface Meta {
  code: string | null
  clause: string | null
  item: string | null
  links: string[]
}

const executionByPlan = new Map<string, string>()

/** The audit execution of a plan, created as a draft the first time it is needed. */
export async function ensureExecution(planId: string): Promise<string> {
  const known = executionByPlan.get(planId)
  if (known) return known
  const execution = await authorizedRequest<BackendExecution>(`/cab/audit-plans/${encodeURIComponent(planId)}/execution`, {
    method: 'POST',
    body: '{}',
  })
  executionByPlan.set(planId, execution.id)
  return execution.id
}

export async function listExecutions(): Promise<BackendExecution[]> {
  if (!inPlan('AUDIT_EXECUTION')) return []
  const list = await authorizedRequest<{ items: BackendExecution[] }>('/cab/audit-executions?limit=100')
  for (const execution of list.items) executionByPlan.set(execution.auditPlanId, execution.id)
  return list.items
}

const body = (record: FindingRecord) => ({
  findingType: TYPE_TO_BACKEND[record.findingType] ?? 'NONCONFORMITY',
  classification: (record.classification || 'minor').toUpperCase(),
  checklistItemId: record.checklistItemId,
  requirementReference: record.requirementRef.trim() || '-',
  objectiveEvidence: record.evidenceText,
  findingStatement: record.statement,
  processArea: record.process,
  dueDate: record.dueDate ? new Date(record.dueDate).toISOString() : null,
  responsibleContact: record.contact,
  additionalComments:
    record.comments +
    MARK +
    JSON.stringify({ code: record.findingCode, clause: record.clauseRef, item: record.checklistItemId, links: record.evidenceLinks } satisfies Meta) +
    '-->',
})

function toRecord(row: BackendFinding, plan: { id: string; planNumber: string }, cabId: string | null): FindingRecord {
  const raw = row.additionalComments ?? ''
  const at = raw.indexOf(MARK)
  const meta: Meta = at < 0 ? { code: null, clause: null, item: null, links: [] } : JSON.parse(raw.slice(at + MARK.length, raw.lastIndexOf('-->')))
  return {
    id: row.id,
    cabId,
    findingCode: meta.code,
    status: row.status === 'SUBMITTED' ? 'Submitted' : 'Draft',
    planId: plan.id,
    planNumber: plan.planNumber,
    checklistItemId: meta.item,
    clauseRef: meta.clause,
    findingType: TYPE_FROM_BACKEND[row.findingType] ?? 'Nonconformity',
    classification: row.classification.toLowerCase(),
    requirementRef: row.requirementReference === '-' ? '' : row.requirementReference,
    evidenceText: row.objectiveEvidence ?? '',
    evidenceLinks: meta.links,
    statement: row.findingStatement ?? '',
    dueDate: row.dueDate ? row.dueDate.slice(0, 10) : '',
    process: row.processArea ?? '',
    contact: row.responsibleContact ?? '',
    comments: at < 0 ? raw : raw.slice(0, at),
    createdAt: row.createdAt,
  }
}

/** Every finding of the CAB's audit executions, one request for the executions and one per execution. */
export async function loadFindings(cabId: string | null): Promise<FindingRecord[]> {
  const executions = await listExecutions()
  const lists: FindingRecord[][] = []
  // ponytail: 6 at a time, a request per audit all at once is refused by the server (HTTP/2 stream limit).
  for (let i = 0; i < executions.length; i += 6) {
    lists.push(
      ...(await Promise.all(
        executions.slice(i, i + 6).map(async (execution) => {
          const rows = await authorizedRequest<BackendFinding[]>(`/cab/audit-executions/${execution.id}/findings`)
          const plan = execution.auditPlan ?? { id: execution.auditPlanId, planNumber: execution.auditPlanId }
          return rows.map((row) => toRecord(row, plan, cabId))
        }),
      )),
    )
  }
  return lists.flat()
}

/**
 * Saves a finding of an audit plan: a new one is created, a draft is updated, and a submitted record is
 * submitted (the service then locks it). The returned record carries the id the service gave it.
 */
export async function saveFindingOnServer(record: FindingRecord, isNew: boolean): Promise<FindingRecord> {
  if (!record.planId) throw new Error('A finding belongs to an audit plan: choose the audit first.')
  const executionId = await ensureExecution(record.planId)
  const plan = { id: record.planId, planNumber: record.planNumber ?? record.planId }
  let row = isNew
    ? await authorizedRequest<BackendFinding>(`/cab/audit-executions/${executionId}/findings`, { method: 'POST', body: JSON.stringify(body(record)) })
    : await authorizedRequest<BackendFinding>(`/cab/audit-findings/${record.id}`, { method: 'PATCH', body: JSON.stringify(body(record)) })
  if (record.status === 'Submitted' && row.status !== 'SUBMITTED') {
    row = await authorizedRequest<BackendFinding>(`/cab/audit-findings/${row.id}/submit`, { method: 'POST', body: '{}' })
  }
  return toRecord(row, plan, record.cabId)
}

// ---------------------------------------------------------------- stage report

/** Report sections of the page → the service's text fields. */
const SECTION_FIELDS = {
  scopeObjectives: 'scopeAndObjectives',
  teamDates: 'auditTeamAndDates',
  checklistCoverage: 'checklistCoverage',
  findings: 'findingsSummary',
  closingMeeting: 'closingMeetingSummary',
} as const

export interface ReportDraft {
  /** The service's report, once one was made. */
  serverReportId?: string
  sections: Record<keyof typeof SECTION_FIELDS, string>
  executiveSummary: string
  recommendation: string
}

const report = (id: string, action: string, payload: unknown = {}) =>
  authorizedRequest<{ id: string }>(`/cab/audit-stage-reports/${id}${action}`, { method: action ? 'POST' : 'PATCH', body: JSON.stringify(payload) })

/** Makes the service's report for the plan (once) and writes the page's text into it. The service keeps it editable while draft or returned. */
export async function saveReportOnServer(planId: string, draft: ReportDraft, technicalReviewerId?: string): Promise<string> {
  let id = draft.serverReportId
  if (!id) {
    const executionId = await ensureExecution(planId)
    id = (await authorizedRequest<{ id: string }>(`/cab/audit-executions/${executionId}/stage-reports`, { method: 'POST', body: '{}' })).id
  }
  await report(id, '', {
    executiveSummary: draft.executiveSummary,
    auditTeamRecommendation: draft.recommendation,
    ...Object.fromEntries(Object.entries(SECTION_FIELDS).map(([key, field]) => [field, draft.sections[key as keyof typeof SECTION_FIELDS]])),
    ...(technicalReviewerId ? { technicalReviewerId } : {}),
  })
  return id
}

export const sendReportToReview = (id: string) => report(id, '/send-to-review')

export const reviewReportOnServer = (id: string, approve: boolean, notes: string) =>
  report(id, '/technical-review', { decision: approve ? 'APPROVE' : 'REQUEST_CHANGES', reviewNotes: notes })

export const issueReportOnServer = (id: string) => report(id, '/issue')

// ---------------------------------------------------------------- execution workspace

/**
 * The execution page's whole state, in the per-plan workspace the service declares
 * (`PUT /cab/audit-execution/workspaces/{planId}`, body `{ data }`).
 *
 * It is stored here rather than through the plan update because the plan has no field for the page
 * state (the step the user is on, the steps they finished, the time entries) and because the plan
 * update is refused once the client has approved it. A failed save throws, so the caller can say so.
 */
export function saveExecutionWorkspace(planId: string, execution: AuditExecutionData): Promise<void> {
  // One at a time, so an older save never lands after a newer one; a save already replaced by a newer one is skipped.
  const turn = (latestSave.get(planId) ?? 0) + 1
  latestSave.set(planId, turn)
  const save = saveQueue.then(() => (latestSave.get(planId) === turn ? putExecutionWorkspace(planId, execution) : undefined))
  saveQueue = save.catch(() => undefined)
  return save
}

/** Resolves once everything sent so far is saved (or refused). */
export const executionSaved = () => saveQueue

const latestSave = new Map<string, number>()
let saveQueue: Promise<void> = Promise.resolve()

/** The execution as the open page last got it from the server or saved it. Pages set it when they load; a background read never does. */
const lastKnown = new Map<string, AuditExecutionData>()
export const rememberExecution = (planId: string, execution: AuditExecutionData) => void lastKnown.set(planId, execution)

/** The parts this page changed, as they were before, so the server keeps what someone else saved meanwhile. */
function changedFrom(planId: string, execution: AuditExecutionData) {
  const known = lastKnown.get(planId) as Record<string, unknown> | undefined
  if (!known) return undefined
  return Object.fromEntries(
    Object.entries(execution)
      .filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(known[key]))
      .map(([key]) => [key, known[key] ?? null]),
  )
}

async function putExecutionWorkspace(planId: string, execution: AuditExecutionData): Promise<void> {
  try {
    await authorizedRequest(`/cab/audit-execution/workspaces/${encodeURIComponent(planId)}`, {
      method: 'PUT',
      body: JSON.stringify({ data: execution, base: changedFrom(planId, execution) }),
    })
    if (lastKnown.has(planId)) lastKnown.set(planId, execution)
  } catch (error) {
    if ((error as { status?: number }).status === 404) {
      await authorizedRequest(`/cab/audit-plans/${encodeURIComponent(planId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ executionSharedData: { execution } }),
      })
      return
    }
    throw error
  }
}

/**
 * Every execution workspace the CAB has saved, keyed by plan id (`GET /cab/audit-execution/workspaces`).
 * A failure returns an empty map: the pages then start from a fresh execution instead of breaking.
 */
export async function fetchExecutionWorkspaces(): Promise<Record<string, unknown>> {
  if (!inPlan('AUDIT_EXECUTION')) return {}
  await saveQueue // never read back a workspace older than what was just saved
  try {
    const workspaces = await authorizedRequest<Record<string, unknown>>('/cab/audit-execution/workspaces')
    return workspaces ?? {}
  } catch {
    return {}
  }
}

const ORGANIZATION = { Client: 'CLIENT', 'Audit team': 'AUDIT_TEAM', Observer: 'OBSERVER' } as const
const CLIENT_POSITION = { Agrees: 'AGREES', 'Partly agrees': 'PARTIALLY_AGREES', Disagrees: 'DISAGREES' } as const

const attendeesOf = (list: AttendeeRecord[]) =>
  list
    .filter((a) => a.name.trim())
    .map((a) => ({
      name: a.name.trim(),
      position: a.position,
      attendeeOrganization: ORGANIZATION[a.organization],
      attendedRemotely: a.attendedRemotely,
      ...(a.signatureMode ? { signatureMethod: a.signatureMode.toUpperCase() } : {}),
      ...(a.signatureValue ? { signatureValue: a.signatureValue } : {}),
    }))

/** The page's notes and both meetings, in the shape of the service's workspace. Checklists and time stay on the page. */
function workspacePayload(data: AuditExecutionData) {
  const due = data.closingMeeting.ncResponseDueBy
  return {
    clientDocumentsReviewed: data.preparation.clientDocumentsReviewed,
    preparationNotes: data.preparation.preparationNotes,
    gradingConsensusConfirmed: data.teamReview.gradingConsensus,
    teamReviewNotes: data.teamReview.internalTeamNotes,
    executiveSummary: data.report.executiveSummary,
    leadAuditorRecommendation: data.report.recommendation,
    openingMeeting: {
      agendaConfirmed: data.openingMeeting.agendaConfirmed,
      confidentialityStatementGiven: data.openingMeeting.confidentialityGiven,
      meetingNotes: data.openingMeeting.meetingNotes,
      attendees: attendeesOf(data.openingMeeting.attendees),
    },
    closingMeeting: {
      findingsPresentedToClient: data.closingMeeting.findingsPresented,
      clientPositionOnFindings: data.closingMeeting.clientPosition ? CLIENT_POSITION[data.closingMeeting.clientPosition] : null,
      clientComments: data.closingMeeting.clientComments,
      nonconformityResponseDueDate: /^\d{4}-\d{2}-\d{2}/.test(due) ? due : null,
      meetingNotes: data.closingMeeting.closingNotes,
      attendees: attendeesOf(data.closingMeeting.attendees),
    },
  }
}

/**
 * Closes the execution draft once the report step is completed: the service then checks the attendees
 * and that every Minor/Major NC item has a finding. A draft that was already closed is left alone.
 */
export async function closeExecution(planId: string, data: AuditExecutionData): Promise<void> {
  const executionId = await ensureExecution(planId)
  try {
    // The service completes an execution from its own records, so the page's meetings go there first.
    await authorizedRequest(`/cab/audit-executions/${executionId}/workspace`, { method: 'PUT', body: JSON.stringify(workspacePayload(data)) })
  } catch (error) {
    // Already closed: nothing left to write.
    if ((error as { status?: number }).status === 409) return
    throw error
  }
  try {
    await authorizedRequest(`/cab/audit-executions/${executionId}/start`, { method: 'POST', body: '{}' })
  } catch (error) {
    // Already closed: the service refuses the second close, which is the state we wanted anyway.
    if ((error as { status?: number }).status === 409) return
    throw error
  }
}
