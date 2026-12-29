import type { AttendeeRecord, AuditExecutionData, ChecklistItem, ChecklistResultValue, TimeSpentEntry } from './cabAuditPlanningApi'

/**
 * Phase 2: start gate and per-step "To complete this step" blockers for audit
 * execution. Pure functions so the execution page, the six step components and
 * the unit tests all share one source of truth for what blocks what.
 *
 * Frontend-only for now: the same codes are what the API will return later.
 */

export type ExecutionBlockerCode =
  | 'planNotSent'
  | 'clientNotConfirmed'
  | 'teamNotDeclared'
  | 'agreementMissing'
  | 'documentsNotReviewed'
  | 'noChecklists'
  | 'checklistsUnassigned'
  | 'agendaNotConfirmed'
  | 'confidentialityNotConfirmed'
  | 'noClientSignature'
  | 'noTeamAttendee'
  | 'mandatoryItemsOpen'
  | 'conformingWithoutEvidence'
  | 'ncWithoutFinding'
  | 'noWrapUp'
  | 'noConsensus'
  | 'findingsNotPresented'
  | 'noClientPosition'
  | 'noClosingSignature'
  | 'noTimeRecorded'
  | 'timeDifferenceReason'
  | 'reportNotOpen'
  | 'previousStepsIncomplete'

export interface ExecutionBlocker {
  code: ExecutionBlockerCode
  count?: number
}

export function isNonconformingResult(result: ChecklistResultValue): boolean {
  return result === 'Minor NC' || result === 'Major NC'
}

export function isAuditedResultValue(result: ChecklistResultValue): boolean {
  return result !== '' && result !== 'Not audited'
}

export const attendeeKey = (name: string): string => name.trim().replace(/\s+/g, ' ').toLowerCase()

const TYPED = 'typed:'

/** The signature image kept from another meeting. Typed ones stay in their meeting; old uploads only kept the file name. */
export const carriedSignature = (value: string | undefined): string | undefined =>
  value?.startsWith('data:image/') ? value : undefined

/** A typed signature is the attendee's own name; drawn and uploaded ones are not compared. */
export const typedSignatureMatches = (value: string | undefined, name: string): boolean =>
  !value?.startsWith(TYPED) || attendeeKey(value.slice(TYPED.length)) === attendeeKey(name)

/** Adds attendees once per person. Someone recorded without a signature is signed in place when added again. */
export function addAttendees(current: AttendeeRecord[], added: AttendeeRecord[]): AttendeeRecord[] {
  return added.reduce((list, person) => {
    const index = list.findIndex((a) => attendeeKey(a.name) === attendeeKey(person.name))
    if (index === -1) return [...list, person]
    if (list[index].signatureValue || !person.signatureValue) return list
    return list.map((a, i) => (i === index ? { ...person, id: a.id } : a))
  }, current)
}

function allItems(execution: AuditExecutionData): ChecklistItem[] {
  return execution.checklists.flatMap((section) => section.items)
}

export function countMandatoryUnaudited(execution: AuditExecutionData): number {
  return allItems(execution).filter((item) => item.mandatory && !isAuditedResultValue(item.result)).length
}

export function countNonconforming(execution: AuditExecutionData): number {
  return allItems(execution).filter((item) => isNonconformingResult(item.result)).length
}

/** A Conforming result needs at least one piece of evidence: a note, a sampled document, an interview or a photo. */
export function lacksEvidence(item: ChecklistItem): boolean {
  return (
    item.result === 'Conforming' &&
    ![item.evidenceNotes, item.documentsSampled, item.peopleInterviewed, item.photoPath].some((value) => value?.trim())
  )
}

/**
 * "Mark all as conforming": open items become Conforming, and every Conforming item without evidence gets `note`
 * as its evidence note. Results and evidence the auditor already recorded are never changed.
 */
export function markConforming(item: ChecklistItem, note: string): ChecklistItem {
  const next: ChecklistItem = isAuditedResultValue(item.result) ? item : { ...item, result: 'Conforming' }
  return lacksEvidence(next) ? { ...next, evidenceNotes: note } : next
}

/** Nonconforming checklist items that have no finding raised for them yet. */
export function countNcWithoutFinding(execution: AuditExecutionData): number {
  return allItems(execution).filter((item) => isNonconformingResult(item.result) && !item.findingCode).length
}

export function countFindingsRaised(execution: AuditExecutionData): number {
  return allItems(execution).filter((item) => Boolean(item.findingCode)).length
}

/**
 * Readiness items that gate the "Start execution" button on the start screen:
 * the prerequisites owned by planning (plan sent, client confirmation, team
 * declarations, active agreement). Reviewing the client documents is recorded
 * during the preparation step itself, so it blocks completing step 1 instead.
 */
export function getStartBlockers(execution: AuditExecutionData): ExecutionBlocker[] {
  const blockers: ExecutionBlocker[] = []
  const p = execution.preparation
  if (!p.planSentToClient) blockers.push({ code: 'planNotSent' })
  if (!p.planConfirmedByClient) blockers.push({ code: 'clientNotConfirmed' })
  if (!p.declarationsCompleted) blockers.push({ code: 'teamNotDeclared' })
  if (!p.agreementActive) blockers.push({ code: 'agreementMissing' })
  return blockers
}

const HOURS_A_DAY = 8

/**
 * Why one time entry cannot be saved, or null: at most 8 hours a day per auditor, and never more than the planned
 * audit days. An entry recorded before this rule may still be lowered. The service applies the same rule.
 */
export function timeEntryProblem(entries: TimeSpentEntry[], entry: TimeSpentEntry, plannedDays = 0): 'hours' | 'day' | 'total' | null {
  if (!(entry.hours > 0)) return 'hours'
  const sum = (list: TimeSpentEntry[]) => list.reduce((total, e) => total + e.hours, 0)
  const ofDay = (list: TimeSpentEntry[]) => sum(list.filter((e) => e.auditor === entry.auditor && e.date.slice(0, 10) === entry.date.slice(0, 10)))
  const next = [...entries.filter((e) => e.id !== entry.id), entry]
  if (ofDay(next) > HOURS_A_DAY && ofDay(next) > ofDay(entries)) return 'day'
  if (plannedDays && sum(next) > plannedDays * HOURS_A_DAY && sum(next) > sum(entries)) return 'total'
  return null
}

/** Days recorded so far (8 h = 1 day) minus the planned days: 0 when they match or nothing is recorded yet. */
export function timeDifference(execution: AuditExecutionData, plannedDays = 0): number {
  const recorded = Number((execution.timeSpent.reduce((sum, entry) => sum + entry.hours, 0) / 8).toFixed(2))
  return recorded && plannedDays ? Number((recorded - plannedDays).toFixed(2)) : 0
}

/** The service applies the same rule when the step is saved as complete. */
export const hasDifferenceReason = (execution: AuditExecutionData): boolean =>
  (execution.timeDifferenceReason ?? '').trim().length >= 3

/** Blockers shown in the "To complete this step" footer of each of the seven steps. */
export function getStepBlockers(execution: AuditExecutionData, step: number, plannedDays?: number): ExecutionBlocker[] {
  const blockers: ExecutionBlocker[] = []

  if (step > 1) {
    let missing = 0
    for (let prev = 1; prev < step; prev++) {
      if (!execution.completedSteps.includes(prev)) missing += 1
    }
    if (missing > 0) blockers.push({ code: 'previousStepsIncomplete', count: missing })
  }

  if (step === 1) {
    const p = execution.preparation
    if (!p.planSentToClient) blockers.push({ code: 'planNotSent' })
    if (!p.declarationsCompleted) blockers.push({ code: 'teamNotDeclared' })
    if (!p.clientDocumentsReviewed) blockers.push({ code: 'documentsNotReviewed' })
    if (execution.checklists.length === 0) blockers.push({ code: 'noChecklists' })
    else if (execution.checklists.some((c) => !c.assignedAuditor)) {
      blockers.push({ code: 'checklistsUnassigned' })
    }
  }

  if (step === 2) {
    const om = execution.openingMeeting
    if (!om.agendaConfirmed) blockers.push({ code: 'agendaNotConfirmed' })
    if (!om.confidentialityGiven) blockers.push({ code: 'confidentialityNotConfirmed' })
    if (!om.attendees.some((a) => a.organization === 'Client' && Boolean(a.signatureValue))) {
      blockers.push({ code: 'noClientSignature' })
    }
    if (!om.attendees.some((a) => a.organization === 'Audit team')) {
      blockers.push({ code: 'noTeamAttendee' })
    }
  }

  if (step === 3) {
    const open = countMandatoryUnaudited(execution)
    if (open > 0) blockers.push({ code: 'mandatoryItemsOpen', count: open })
    const bare = allItems(execution).filter(lacksEvidence).length
    if (bare > 0) blockers.push({ code: 'conformingWithoutEvidence', count: bare })
  }

  if (step === 4) {
    // Time spent is its own step now: it is recorded here, so it is required here.
    if (execution.timeSpent.length === 0) blockers.push({ code: 'noTimeRecorded' })
    // Any difference from the planned days, over or under, needs a reason.
    if (timeDifference(execution, plannedDays) !== 0 && !hasDifferenceReason(execution)) {
      blockers.push({ code: 'timeDifferenceReason' })
    }
  }

  if (step === 5) {
    const tr = execution.teamReview
    if (tr.dailyWrapUps.length === 0) blockers.push({ code: 'noWrapUp' })
    if (!tr.gradingConsensus) blockers.push({ code: 'noConsensus' })
    const ncOpen = countNcWithoutFinding(execution)
    if (ncOpen > 0) blockers.push({ code: 'ncWithoutFinding', count: ncOpen })
  }

  if (step === 6) {
    const cm = execution.closingMeeting
    if (!cm.findingsPresented) blockers.push({ code: 'findingsNotPresented' })
    if (!cm.clientPosition) blockers.push({ code: 'noClientPosition' })
    if (!cm.attendees.some((a) => a.organization === 'Client' && Boolean(a.signatureValue))) {
      blockers.push({ code: 'noClosingSignature' })
    }
    // The service refuses to close an execution whose closing meeting has nobody from the audit team.
    if (!cm.attendees.some((a) => a.organization === 'Audit team')) blockers.push({ code: 'noTeamAttendee' })
  }

  if (step === 7) {
    if (!execution.completedSteps.includes(2)) blockers.push({ code: 'reportNotOpen' })
  }

  return blockers
}


/**
 * The single enforcement point for completing a step: every path that marks a
 * step complete goes through here (footer buttons and any direct caller), so
 * the step blockers cannot be bypassed by stale UI. Returns the blockers when
 * the step is not ready, otherwise the next execution state.
 *
 * Because getStepBlockers requires every previous step in completedSteps, a
 * direct call cannot complete a step out of order (e.g. step 7 when only the
 * opening meeting is done): the ordering is enforced here, not only in the UI.
 *
 * Step 7 never marks the report finalized or the plan completed: phase 2 only
 * prepares the hand-off to the stage report workspace; the issued state
 * arrives with phase 3.
 */
export interface StepCompletionResult {
  ok: boolean
  blockers: ExecutionBlocker[]
  next?: AuditExecutionData
}

export function applyStepCompletion(
  execution: AuditExecutionData,
  step: number,
  nextStep?: number,
  plannedDays?: number,
): StepCompletionResult {
  const blockers = getStepBlockers(execution, step, plannedDays)
  if (blockers.length > 0) return { ok: false, blockers }
  const completedSteps = execution.completedSteps.includes(step)
    ? execution.completedSteps
    : ([...execution.completedSteps, step] as AuditExecutionData['completedSteps'])
  const next: AuditExecutionData = { ...execution, completedSteps, activeStep: (nextStep ?? step) as AuditExecutionData['activeStep'] }
  if (step === 7) {
    next.report = { ...execution.report, handoffReady: true }
  }
  return { ok: true, blockers: [], next }
}

/** Next finding code for an execution: FND-01, FND-02, ... in the order raised. */
export function nextFindingCode(execution: AuditExecutionData): string {
  const next = countFindingsRaised(execution) + 1
  return `FND-${String(next).padStart(2, '0')}`
}

/** Returns a new execution with the finding code recorded on the checklist item. */
export function attachFindingToItem(
  execution: AuditExecutionData,
  checklistItemId: string,
  findingCode: string,
): AuditExecutionData {
  return {
    ...execution,
    checklists: execution.checklists.map((section) => ({
      ...section,
      items: section.items.map((item) =>
        item.id === checklistItemId ? { ...item, findingCode } : item,
      ),
    })),
  }
}

/** Finds a checklist item and its section title across all assigned checklists. */
export function findChecklistItem(
  execution: AuditExecutionData,
  checklistItemId: string,
): { item: ChecklistItem; sectionTitle: string } | null {
  for (const section of execution.checklists) {
    const item = section.items.find((candidate) => candidate.id === checklistItemId)
    if (item) return { item, sectionTitle: section.title }
  }
  return null
}
