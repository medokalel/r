/**
 * Client for the audit execution service (`/cab/audit-plans/:id/execution`, `/cab/audit-executions/...`,
 * `/cab/audit-findings/...`). Findings are rows of the service; the page-level fields it has no column
 * for (finding code, clause, checklist item, evidence links, comments) travel in `additionalComments`
 * after a marker, so a finding reads back exactly as it was saved.
 */

import { authorizedRequest } from '@/lib/api/authorizedClient'
import type { AuditExecutionData } from '@/lib/api/cabAuditPlanningApi'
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
  const lists = await Promise.all(
    executions.map(async (execution) => {
      const rows = await authorizedRequest<BackendFinding[]>(`/cab/audit-executions/${execution.id}/findings`)
      const plan = execution.auditPlan ?? { id: execution.auditPlanId, planNumber: execution.auditPlanId }
      return rows.map((row) => toRecord(row, plan, cabId))
    }),
  )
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

const ORGANIZATION = { Client: 'CLIENT', 'Audit team': 'AUDIT_TEAM', Observer: 'OBSERVER' } as const
const SIGNATURE = { draw: 'DRAW', type: 'TYPE', upload: 'UPLOAD' } as const
const POSITION = { Agrees: 'AGREES', 'Partly agrees': 'PARTIALLY_AGREES', Disagrees: 'DISAGREES' } as const

const attendees = (list: AuditExecutionData['openingMeeting']['attendees']) =>
  list.map((a) => ({
    name: a.name,
    position: a.position,
    attendeeOrganization: ORGANIZATION[a.organization],
    attendedRemotely: a.attendedRemotely,
    signatureMethod: a.signatureMode ? SIGNATURE[a.signatureMode] : 'TYPE',
    signatureValue: a.signatureValue ?? '',
  }))

/** The execution page's state in the shape the service stores (see `replaceExecutionWorkspace`). */
export function workspaceBody(execution: AuditExecutionData) {
  return {
    clientDocumentsReviewed: execution.preparation.clientDocumentsReviewed,
    preparationNotes: execution.preparation.preparationNotes,
    gradingConsensusConfirmed: execution.teamReview.gradingConsensus,
    teamReviewNotes: execution.teamReview.internalTeamNotes,
    executiveSummary: execution.report.executiveSummary,
    leadAuditorRecommendation: execution.report.recommendation,
    openingMeeting: {
      agendaConfirmed: execution.openingMeeting.agendaConfirmed,
      confidentialityStatementGiven: execution.openingMeeting.confidentialityGiven,
      meetingNotes: execution.openingMeeting.meetingNotes,
      attendees: attendees(execution.openingMeeting.attendees),
    },
    closingMeeting: {
      findingsPresentedToClient: execution.closingMeeting.findingsPresented,
      clientPositionOnFindings: execution.closingMeeting.clientPosition ? POSITION[execution.closingMeeting.clientPosition] : null,
      clientComments: execution.closingMeeting.clientComments,
      nonconformityResponseDueDate: execution.closingMeeting.ncResponseDueBy || null,
      meetingNotes: execution.closingMeeting.closingNotes,
      attendees: attendees(execution.closingMeeting.attendees),
    },
    checklists: execution.checklists.map((section) => ({
      id: section.id,
      assignedAuditor: section.assignedAuditor,
      items: section.items.map(({ id, result, evidenceNotes, peopleInterviewed, documentsSampled }) => ({
        id,
        result,
        evidenceNotes,
        peopleInterviewed,
        documentsSampled,
      })),
    })),
    timeSpent: execution.timeSpent.map(({ auditor, date, hours, activity, remote }) => ({ auditor, date, hours, activity, remote })),
    dailyWrapUps: execution.teamReview.dailyWrapUps.map(({ date, notes }) => ({ date, notes })),
  }
}

/**
 * Saves the execution page's whole state on the service and, once the report step is completed, closes the
 * draft there: the service then checks the attendees and that every Minor/Major NC item has a finding.
 * A draft that was already closed is left alone (409).
 */
export async function mirrorExecution(planId: string, execution: AuditExecutionData, closing: boolean): Promise<void> {
  const executionId = await ensureExecution(planId)
  try {
    await authorizedRequest(`/cab/audit-executions/${executionId}/workspace`, { method: 'PUT', body: JSON.stringify(workspaceBody(execution)) })
    if (closing) await authorizedRequest(`/cab/audit-executions/${executionId}/start`, { method: 'POST', body: '{}' })
  } catch (error) {
    if ((error as { status?: number }).status === 409) return
    throw error
  }
}
