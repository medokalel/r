import { ApiError } from '@/lib/api/client'
import { authorizedRequest } from '@/lib/api/authorizedClient'
import { isSignedInEmployee } from '@/lib/signedInEmployee'

export type DecisionReviewStatus = 'awaiting_technical_review' | 'ready_for_decision' | 'decided_granted' | 'decided_deferred' | 'decided_refused'
export type DecisionOutcome = 'grant' | 'defer' | 'refuse'
export interface DecisionQueueItem {
  id: string; decisionId: string; applicationId: string
  /** Set when this is the decision of a special audit (its audit plan number). */
  auditPlanNumber: string | null
  clientName: string; clientId: string; scheme: string
  country: string; receivedDate: string; receivedDateRaw: string
  dueDate: string; dueDateRaw: string
  reviewStatus: DecisionReviewStatus; reviewStatusLabel: string
  decisionMakerName: string; decisionMakerId: string
}
export interface EvidenceDoc {
  id: string; name: string
  /** The audit plan the report belongs to (opens the report). */
  planId?: string
  docType: 'audit_report' | 'technical_review' | 'audit_findings' | 'client_submission' | 'other'
  docTypeLabel: string; version: string; date: string
  status: 'Final' | 'Open' | 'Partial'
}
export interface DecisionFinding {
  id: string; requirement: string; description: string
  severity: 'Critical' | 'Major' | 'Minor'; status: 'Open' | 'Closed' | 'Accepted'
}
export interface DecisionMakerOption {
  id: string; name: string; authorized: boolean
  independentFromAudit: boolean; roles: string[]
}
/** Why a decision may be deferred; the chosen ones are named in the email to the client. */
export const DEFER_REASON_OPTIONS = [
  { value: 'open_nonconformities', label: 'Open nonconformities must be closed' },
  { value: 'corrective_action_plan', label: 'A corrective action plan is missing or has not been accepted' },
  { value: 'missing_evidence', label: 'Additional evidence or records are required' },
  { value: 'report_clarification', label: 'The audit report needs clarification or correction' },
  { value: 'scope_clarification', label: 'The certification scope needs clarification' },
  { value: 'client_information', label: 'Client information or documents are missing or out of date' },
  { value: 'other', label: 'Other (see the details)' },
] as const
export interface DecisionRecord {
  outcome: DecisionOutcome | null; rationale: string
  decisionMakerId: string; decisionDate: string; confirmedScope: string
  /** Findings a deferral waits on. */
  deferralFindingIds: string[]
  deferralReasons: string[]
  version: number; recordedAt: string | null
  recordedBy: string | null; immutable: boolean
}
/** Manual technical-review checklist: every item is marked by the reviewer, never auto-verified. */
export type ReviewItemStatus = 'pending' | 'ok' | 'needs_correction'
export type ReviewItemCategory = 'evidence' | 'findings' | 'audit' | 'scope' | 'recommendation'
export interface ReviewChecklistItem {
  id: string; category: ReviewItemCategory
  title: string; guidance: string
  refLabel?: string
  status: ReviewItemStatus; comment: string
}
export interface TechnicalReviewState {
  reviewerId: string; items: ReviewChecklistItem[]
  completedAt: string | null; completedBy: string | null
  returnedForCorrection: boolean
}
export interface DecisionDetail extends DecisionQueueItem {
  clientCountry: string; primaryContactName: string
  primaryContactEmail: string; primaryContactPhone: string
  applicationScheme: string; currentStage: string; currentStageDetail: string
  proposedScope: string; evidence: EvidenceDoc[]; findings: DecisionFinding[]
  auditPlans: Array<{ id: string; planNumber: string; stage: string }>
  recommendationBy: string; recommendationDate: string; recommendationText: string
  technicalReviewCompleted: boolean; record: DecisionRecord
  technicalReview: TechnicalReviewState
  decisionMakers: DecisionMakerOption[]
  activity: Array<{ id: string; text: string; by: string; at: string }>
}
/** Stable field keys shared by CAB + portal. Do not rename without migration. */
export const DECISION_FIELD_KEYS = {
  outcome: 'decision.outcome',
  rationale: 'decision.rationale',
  decisionMaker: 'decision.decisionMaker',
  decisionDate: 'decision.decisionDate',
  confirmedScope: 'decision.confirmedScope',
} as const
export const DECISION_OUTCOME_OPTIONS: Array<{ value: DecisionOutcome; label: string }> = [
  { value: 'grant', label: 'Grant' },
  { value: 'defer', label: 'Defer' },
  { value: 'refuse', label: 'Refuse' },
]
export interface DecisionFilterParams {
  searchQuery?: string; startDate?: string; endDate?: string
  country?: string; status?: string
}

// ── Backend DTO → page models ────────────────────────────────────────────────

type OutcomeDto = 'GRANT' | 'DEFER' | 'REFUSE'
interface DecisionDto {
  id: string
  applicationId: string
  decisionNumber: string
  auditPlanNumber?: string | null
  status: 'DRAFT' | 'RECORDED'
  decisionMakerId: string | null
  decisionMaker: { fullName: string | null } | null
  readinessIndicators: { technicalReviewCompleted: boolean }
  outcome: OutcomeDto | null
  decisionDate: string | null
  confirmedScope?: string | null
  rationale?: string | null
  deferralFindingIds?: string[]
  deferralReasons?: string[]
  updatedAt: string
  application: {
    orderNumber: string | null; clientId: string | null; clientName: string; country: string; scheme: string
    receivedAt: string | null; dueAt: string | null
    contactName: string; contactEmail: string; contactPhone: string
  }
  proposedScope?: string
  recommendation?: { by: string; date: string | null; text: string }
  evidence?: EvidenceDoc[]
  auditPlans?: Array<{ id: string; planNumber: string; stage: string }>
  findings?: DecisionFinding[]
  decisionMakers?: DecisionMakerOption[]
  activity?: DecisionDetail['activity']
  technicalReview?: TechnicalReviewState
}

const OUTCOME_FROM_DTO: Record<OutcomeDto, DecisionOutcome> = { GRANT: 'grant', DEFER: 'defer', REFUSE: 'refuse' }
const OUTCOME_TO_DTO: Record<DecisionOutcome, OutcomeDto> = { grant: 'GRANT', defer: 'DEFER', refuse: 'REFUSE' }
const OUTCOME_STATUS = {
  grant: { status: 'decided_granted', label: 'Granted' },
  defer: { status: 'decided_deferred', label: 'Deferred' },
  refuse: { status: 'decided_refused', label: 'Refused' },
} as const
const longDate = (iso: string | null | undefined) =>
  iso ? new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : ''

function toQueueItem(d: DecisionDto): DecisionQueueItem {
  const outcome = d.status === 'RECORDED' && d.outcome ? OUTCOME_FROM_DTO[d.outcome] : null
  const meta = outcome
    ? OUTCOME_STATUS[outcome]
    : d.readinessIndicators.technicalReviewCompleted
      ? ({ status: 'ready_for_decision', label: 'Ready for decision' } as const)
      : ({ status: 'awaiting_technical_review', label: 'Awaiting technical review' } as const)
  const a = d.application
  return {
    id: d.id,
    decisionId: d.decisionNumber,
    applicationId: a.orderNumber ?? d.applicationId,
    auditPlanNumber: d.auditPlanNumber ?? null,
    clientName: a.clientName,
    clientId: (a.clientId ?? '').slice(0, 8).toUpperCase(),
    scheme: a.scheme,
    country: a.country,
    receivedDate: longDate(a.receivedAt),
    receivedDateRaw: a.receivedAt ?? '',
    dueDate: longDate(a.dueAt),
    dueDateRaw: a.dueAt ?? '',
    reviewStatus: meta.status,
    reviewStatusLabel: meta.label,
    decisionMakerName: d.decisionMaker?.fullName ?? '—',
    decisionMakerId: d.decisionMakerId ?? '',
  }
}

function toDetail(d: DecisionDto): DecisionDetail {
  const q = toQueueItem(d)
  const recorded = d.status === 'RECORDED'
  return {
    ...q,
    clientCountry: q.country,
    primaryContactName: d.application.contactName,
    primaryContactEmail: d.application.contactEmail,
    primaryContactPhone: d.application.contactPhone,
    applicationScheme: q.scheme,
    currentStage: 'Certification decision',
    currentStageDetail: recorded ? 'Decision recorded' : 'Audit completed',
    proposedScope: d.proposedScope ?? '',
    evidence: d.evidence ?? [],
    auditPlans: d.auditPlans ?? [],
    findings: d.findings ?? [],
    recommendationBy: d.recommendation?.by ?? '',
    recommendationDate: d.recommendation?.date ?? '',
    recommendationText: d.recommendation?.text ?? '',
    technicalReviewCompleted: d.readinessIndicators.technicalReviewCompleted,
    record: {
      outcome: d.outcome ? OUTCOME_FROM_DTO[d.outcome] : null,
      rationale: d.rationale ?? '',
      decisionMakerId: d.decisionMakerId ?? '',
      decisionDate: d.decisionDate ?? '',
      confirmedScope: d.confirmedScope ?? '',
      deferralFindingIds: d.deferralFindingIds ?? [],
      deferralReasons: d.deferralReasons ?? [],
      version: 1,
      recordedAt: recorded ? longDate(d.updatedAt) : null,
      recordedBy: recorded ? (d.decisionMaker?.fullName ?? null) : null,
      immutable: recorded,
    },
    decisionMakers: d.decisionMakers ?? [],
    activity: d.activity ?? [],
    technicalReview: d.technicalReview ?? { reviewerId: '', items: [], completedAt: null, completedBy: null, returnedForCorrection: false },
  }
}

export type GateBlockerKey =
  | 'technicalReview'
  | 'findings'
  | 'selectMaker'
  | 'makerNotAuthorized'
  | 'makerNotIndependent'
  | 'makerNotCurrentUser'
  | 'rationale'
  | 'scope'
  | 'date'
  | 'dateInFuture'
  | 'outcome'
export interface GateResult {
  technicalReviewCompleted: boolean; findingsClosed: boolean
  makerAuthorized: boolean; makerIndependent: boolean
  scopeOk: boolean; rationaleOk: boolean; dateOk: boolean
  canRecord: boolean; canGrant: boolean; blockers: string[]; blockerKeys: GateBlockerKey[]
}
export interface DraftInput {
  outcome: DecisionOutcome | null; rationale: string
  decisionMakerId: string; decisionDate: string; confirmedScope: string
  deferralFindingIds: string[]
  deferralReasons: string[]
}
/**
 * Findings that block a decision. Only a grant requires resolved findings:
 * Critical/Major must be Closed (verified); a Minor needs an accepted corrective-action plan or closure.
 */
export function blockingFindings(d: DecisionDetail, outcome: DecisionOutcome | null): DecisionFinding[] {
  if (outcome && outcome !== 'grant') return []
  return d.findings.filter((f) => (f.severity === 'Minor' ? f.status === 'Open' : f.status !== 'Closed'))
}
export function localTodayIso(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

/** Certification-decision gates — mirrors the server check, which stays the authority on record. */
export function evaluateGates(d: DecisionDetail, draft: DraftInput, todayIso = localTodayIso()): GateResult {
  const open = blockingFindings(d, draft.outcome)
  const maker = d.decisionMakers.find((m) => m.id === draft.decisionMakerId) ?? null
  const makerIsCurrentUser = maker ? isSignedInEmployee({ personId: maker.id, personName: maker.name }) : false
  const normalizedDate = draft.decisionDate.trim().slice(0, 10)
  const dateInFuture = Boolean(normalizedDate && normalizedDate > todayIso)
  const blockers: string[] = []
  const blockerKeys: GateBlockerKey[] = []
  const pushBlocker = (key: GateBlockerKey, text: string) => {
    blockerKeys.push(key)
    blockers.push(text)
  }
  if (!d.technicalReviewCompleted) pushBlocker('technicalReview', 'Technical review is not complete.')
  if (open.length > 0) pushBlocker('findings', 'Unresolved findings: Critical and Major findings must be closed, and each Minor finding needs an accepted corrective-action plan before a grant can be recorded.')
  if (!maker) pushBlocker('selectMaker', 'Select an authorized decision-maker.')
  else {
    if (draft.outcome === 'grant') {
      if (!maker.authorized) pushBlocker('makerNotAuthorized', 'Selected user is not authorized as decision-maker.')
      if (!maker.independentFromAudit) pushBlocker('makerNotIndependent', 'Decision-maker must be independent from the audit team.')
    }
    if (!makerIsCurrentUser) {
      pushBlocker('makerNotCurrentUser', 'Only the assigned decision-maker can sign in to record this decision; you cannot record a decision in another person\'s name.')
    }
  }
  if (!hasReason(draft)) pushBlocker('rationale', draft.outcome === 'defer' ? 'Choose why it is deferred, pick the nonconformities it waits on, or write the reason.' : 'Rationale is required.')
  if (!draft.confirmedScope.trim()) pushBlocker('scope', 'Confirmed scope is required.')
  if (!normalizedDate) pushBlocker('date', 'Decision date is required.')
  else if (dateInFuture) pushBlocker('dateInFuture', 'Decision date cannot be in the future.')
  if (!draft.outcome) pushBlocker('outcome', 'Outcome is required.')
  return {
    technicalReviewCompleted: d.technicalReviewCompleted,
    findingsClosed: open.length === 0,
    makerAuthorized: Boolean(maker?.authorized),
    makerIndependent: Boolean(maker?.independentFromAudit),
    scopeOk: draft.confirmedScope.trim().length > 0,
    rationaleOk: hasReason(draft),
    dateOk: normalizedDate.length > 0 && !dateInFuture,
    canRecord: blockers.length === 0,
    canGrant: blockers.length === 0 && draft.outcome === 'grant',
    blockers,
    blockerKeys,
  }
}

// ── API ──────────────────────────────────────────────────────────────────────

const BASE = '/cab/certification-decisions'

/** The server lists only applications whose Stage 1 and Stage 2 audits are completed and reports issued. */
export async function getDecisionQueue(p?: DecisionFilterParams): Promise<DecisionQueueItem[]> {
  const res = await authorizedRequest<{ items: DecisionDto[] }>(`${BASE}?limit=100`)
  let list = res.items.map(toQueueItem)
  if (p?.searchQuery) {
    const q = p.searchQuery.toLowerCase().trim()
    list = list.filter((d) => d.decisionId.toLowerCase().includes(q) || d.applicationId.toLowerCase().includes(q) || d.clientName.toLowerCase().includes(q) || d.clientId.toLowerCase().includes(q))
  }
  if (p?.country && p.country !== 'all') list = list.filter((d) => d.country === p.country)
  if (p?.status && p.status !== 'all') list = list.filter((d) => d.reviewStatus === p.status)
  if (p?.startDate) list = list.filter((d) => d.receivedDateRaw.slice(0, 10) >= p.startDate!)
  if (p?.endDate) list = list.filter((d) => d.receivedDateRaw.slice(0, 10) <= p.endDate!)
  return list
}

export async function getDecisionById(id: string): Promise<DecisionDetail | null> {
  try {
    return toDetail(await authorizedRequest<DecisionDto>(`${BASE}/${encodeURIComponent(id)}`))
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) return null
    throw e
  }
}

const draftBody = (d: Partial<DraftInput>) => ({
  ...(d.outcome !== undefined && { outcome: d.outcome ? OUTCOME_TO_DTO[d.outcome] : null }),
  ...(d.decisionMakerId !== undefined && { decisionMakerId: d.decisionMakerId || null }),
  ...(d.decisionDate !== undefined && { decisionDate: d.decisionDate || null }),
  ...(d.confirmedScope !== undefined && { confirmedScope: d.confirmedScope }),
  ...(d.rationale !== undefined && { rationale: d.rationale }),
  ...(d.deferralFindingIds !== undefined && { deferralFindingIds: d.deferralFindingIds }),
  ...(d.deferralReasons !== undefined && { deferralReasons: d.deferralReasons }),
})
/** A deferral needs a reason: findings picked from the list, or a written one. */
const hasReason = (d: DraftInput) => (d.outcome === 'defer' && (d.deferralFindingIds.length > 0 || d.deferralReasons.length > 0)) || d.rationale.trim().length > 0
/** Findings the deferral waits on that are still unresolved (same rule as blockingFindings). */
export const waitingFindings = (d: DecisionDetail, ids: string[]) =>
  d.findings.filter((f) => ids.includes(f.id) && (f.severity === 'Minor' ? f.status === 'Open' : f.status !== 'Closed'))

/** Draft save permits incomplete data; the server never checks the gates here. */
export async function saveDecisionDraft(id: string, draft: Partial<DraftInput>): Promise<DecisionDetail> {
  const body = draftBody(draft)
  const dto = await authorizedRequest<DecisionDto>(`${BASE}/${id}`, { method: 'PATCH', body: JSON.stringify(body) })
  return toDetail(dto)
}

/** Saves the form, then records. The server re-checks every gate and rejects with 422 if any fails. */
export async function recordDecision(id: string, draft: DraftInput & { outcome: DecisionOutcome }): Promise<DecisionDetail> {
  await saveDecisionDraft(id, draft)
  return toDetail(await authorizedRequest<DecisionDto>(`${BASE}/${id}/record`, { method: 'POST', body: '{}' }))
}

/** A refused decision goes back to draft for another technical review. */
export async function reopenDecision(id: string): Promise<DecisionDetail> {
  return toDetail(await authorizedRequest<DecisionDto>(`${BASE}/${encodeURIComponent(id)}/reopen`, { method: 'POST', body: '{}' }))
}

/** Exports apply current filters to ALL authorized matching records (not just page). */
/** Every active Technical Manager; the page blocks one who is not independent. A completed review keeps its reviewer. */
export function technicalReviewerOptions(d: DecisionDetail): DecisionMakerOption[] {
  return d.decisionMakers.filter(
    (m) =>
      (m.authorized && m.roles.includes('TECHNICAL_MANAGER')) ||
      (d.technicalReviewCompleted && m.id === d.technicalReview.reviewerId),
  )
}
export interface ReviewSummary { total: number; ok: number; needsCorrection: number; pending: number; missingComments: number }
export function summarizeReview(items: ReviewChecklistItem[]): ReviewSummary {
  return {
    total: items.length,
    ok: items.filter((i) => i.status === 'ok').length,
    needsCorrection: items.filter((i) => i.status === 'needs_correction').length,
    pending: items.filter((i) => i.status === 'pending').length,
    missingComments: items.filter((i) => i.status === 'needs_correction' && !i.comment.trim()).length,
  }
}
const reviewCall = async (id: string, path: string, method: 'PATCH' | 'POST', reviewerId: string, items: ReviewChecklistItem[]) =>
  toDetail(
    await authorizedRequest<DecisionDto>(`${BASE}/${encodeURIComponent(id)}/technical-review${path}`, {
      method,
      body: JSON.stringify({ reviewerId, items: items.map((i) => ({ id: i.id, status: i.status, comment: i.comment })) }),
    }),
  )
/** Saves reviewer marks without completing the review. */
export const saveTechnicalReview = (id: string, reviewerId: string, items: ReviewChecklistItem[]) => reviewCall(id, '', 'PATCH', reviewerId, items)
/** The server re-validates: every item OK and the reviewer independent. */
export const completeTechnicalReview = (id: string, reviewerId: string, items: ReviewChecklistItem[]) => reviewCall(id, '/complete', 'POST', reviewerId, items)
/** Sends the file back to the audit team; items marked "needs correction" need a comment. */
export const returnForCorrection = (id: string, reviewerId: string, items: ReviewChecklistItem[]) => reviewCall(id, '/return', 'POST', reviewerId, items)

export function decisionsToCsv(rows: DecisionQueueItem[]): string {
  const h = 'Decision ID,Application ID,Client,Client ID,Scheme,Country,Review status,Decision maker,Due date'
  const lines = rows.map((r) => [r.decisionId, r.applicationId, '"' + r.clientName + '"', r.clientId, r.scheme, r.country, '"' + r.reviewStatusLabel + '"', '"' + r.decisionMakerName + '"', r.dueDate].join(','))
  return [h, ...lines].join('\n')
}
export function downloadCsv(filename: string, csv: string) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
