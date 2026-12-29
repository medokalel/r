import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

const source = readFileSync(new URL('../src/lib/api/auditExecutionGates.ts', import.meta.url), 'utf8')
const exports = {}
runInNewContext(
  ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText,
  { exports, Date }
)
const gates = exports

// Results come from another realm; normalise before deep comparisons.
const plain = (value) => JSON.parse(JSON.stringify(value))

const item = (id, extra = {}) => ({
  id,
  clause: '8.5',
  title: `Item ${id}`,
  requirement: `Requirement ${id}`,
  mandatory: true,
  result: '',
  note: '',
  ...extra,
})

const execution = (extra = {}) => ({
  started: false,
  completedSteps: [],
  preparation: {
    planSentToClient: false,
    planConfirmedByClient: false,
    declarationsCompleted: false,
    agreementActive: false,
    clientDocumentsReviewed: false,
  },
  checklists: [
    { id: 'cl1', title: 'Section 1', assignedAuditor: '', items: [item('i1'), item('i2')] },
  ],
  openingMeeting: {
    agendaConfirmed: false,
    confidentialityGiven: false,
    attendees: [],
  },
  teamReview: { dailyWrapUps: [], gradingConsensus: false },
  closingMeeting: {
    findingsPresented: false,
    clientPosition: '',
    attendees: [],
  },
  timeSpent: [],
  report: { executiveSummary: '', recommendation: '' },
  ...extra,
})

test('start blockers list every missing readiness prerequisite', () => {
  const codes = plain(gates.getStartBlockers(execution())).map((b) => b.code)
  assert.deepEqual(codes, ['planNotSent', 'clientNotConfirmed', 'teamNotDeclared', 'agreementMissing'])
})

test('start blockers empty once readiness is complete', () => {
  const exec = execution({
    preparation: {
      planSentToClient: true,
      planConfirmedByClient: true,
      declarationsCompleted: true,
      agreementActive: true,
      clientDocumentsReviewed: false,
    },
  })
  assert.deepEqual(plain(gates.getStartBlockers(exec)), [])
})

test('document review is a step 1 blocker, not a start blocker', () => {
  const exec = execution({
    preparation: {
      planSentToClient: true,
      planConfirmedByClient: true,
      declarationsCompleted: true,
      agreementActive: true,
      clientDocumentsReviewed: false,
    },
  })
  assert.equal(gates.getStartBlockers(exec).length, 0)
  const codes = plain(gates.getStepBlockers(exec, 1)).map((b) => b.code)
  assert.deepEqual(codes, ['documentsNotReviewed', 'checklistsUnassigned'])
})

test('step 1 blocks when no checklist is assigned and when an auditor is missing', () => {
  const noCl = execution({ checklists: [] })
  assert.ok(plain(gates.getStepBlockers(noCl, 1)).some((b) => b.code === 'noChecklists'))

  const unassigned = execution()
  assert.ok(plain(gates.getStepBlockers(unassigned, 1)).some((b) => b.code === 'checklistsUnassigned'))

  const assigned = execution({
    checklists: [{ id: 'cl1', title: 'Section 1', assignedAuditor: 'Lead', items: [item('i1')] }],
  })
  assert.ok(!plain(gates.getStepBlockers(assigned, 1)).some((b) => b.code === 'checklistsUnassigned'))
})

test('step 3 counts mandatory unaudited items; Not audited counts as open', () => {
  const exec = execution({
    completedSteps: [1, 2],
    checklists: [
      {
        id: 'cl1',
        title: 'S1',
        assignedAuditor: 'Lead',
        items: [item('i1', { result: 'Conforming', evidenceNotes: 'Seen' }), item('i2'), item('i3', { result: 'Not audited' })],
      },
    ],
  })
  const blockers = plain(gates.getStepBlockers(exec, 3))
  assert.deepEqual(blockers, [{ code: 'mandatoryItemsOpen', count: 2 }])
})

test('step 3 blocks Conforming items without any evidence; any one kind is enough', () => {
  const withItems = (...items) =>
    execution({ completedSteps: [1, 2], checklists: [{ id: 'cl1', title: 'S1', assignedAuditor: 'Lead', items }] })
  const ok = { result: 'Conforming' }
  const bare = withItems(item('i1', ok), item('i2', { ...ok, evidenceNotes: '  ', mandatory: false }), item('i3', { result: 'N/A' }))
  assert.deepEqual(plain(gates.getStepBlockers(bare, 3)), [{ code: 'conformingWithoutEvidence', count: 2 }])
  for (const field of ['evidenceNotes', 'documentsSampled', 'peopleInterviewed', 'photoPath']) {
    assert.deepEqual(plain(gates.getStepBlockers(withItems(item('i1', { ...ok, [field]: 'x' })), 3)), [])
  }
})

test('mark all as conforming fills open items with a note and keeps what the auditor recorded', () => {
  const mark = (x) => { const r = plain(gates.markConforming(item('i', x), 'Conforming')); return [r.result, r.evidenceNotes ?? ''] }
  assert.deepEqual(mark({}), ['Conforming', 'Conforming'])
  assert.deepEqual(mark({ result: 'Not audited', evidenceNotes: 'Seen' }), ['Conforming', 'Seen'])
  assert.deepEqual(mark({ result: 'Conforming' }), ['Conforming', 'Conforming'])
  assert.deepEqual(mark({ result: 'Major NC' }), ['Major NC', ''])
  assert.deepEqual(mark({ result: 'N/A' }), ['N/A', ''])
})

test('an attendee is recorded once; adding an unsigned one again signs the same entry', () => {
  const a = (id, name, signatureValue) => ({ id, name, organization: 'Client', signatureValue })
  const add = (list, ...more) => plain(gates.addAttendees(list, more)).map((x) => [x.id, x.signatureValue ?? ''])
  assert.deepEqual(add([a('1', 'Sara Ali', 's1')], a('2', ' sara  ali ', 's2')), [['1', 's1']])
  assert.deepEqual(add([a('1', 'Sara Ali')], a('2', 'Sara Ali', 's2')), [['1', 's2']])
  assert.deepEqual(add([], a('1', 'Sara', 'x'), a('2', 'Sara', 'y'), a('3', 'Omar')), [['1', 'x'], ['3', '']])
})

test('a typed signature stays with its meeting and must be the attendee name; drawn ones are unaffected', () => {
  assert.equal(gates.carriedSignature('typed:Sara Ali'), undefined)
  assert.equal(gates.carriedSignature('file:sara.png'), undefined)
  assert.equal(gates.carriedSignature('data:image/png;base64,x'), 'data:image/png;base64,x')
  assert.equal(gates.typedSignatureMatches('typed: sara  ali', 'Sara Ali'), true)
  assert.equal(gates.typedSignatureMatches('typed:Omar', 'Sara Ali'), false)
  assert.equal(gates.typedSignatureMatches('data:image/png;base64,x', 'Sara Ali'), true)
  assert.equal(gates.typedSignatureMatches(undefined, 'Sara Ali'), true)
})

test('every step screen asks for the blockers of its own step number', () => {
  const dir = '../src/components/cab/auditPlanning/'
  const steps = (file) =>
    [...readFileSync(new URL(dir + file, import.meta.url), 'utf8').matchAll(/getStepBlockers\(execution, (\d)[,)]/g)].map((m) => Number(m[1]))
  assert.deepEqual(steps('ExecutionTimeSpentStep.tsx'), [4])
  assert.deepEqual(steps('ExecutionMeetingReportSteps.tsx'), [2, 5, 6, 7]) // opening, team review, closing, report
})

test('non-mandatory items do not block step 3', () => {
  const exec = execution({
    completedSteps: [1, 2, 3],
    checklists: [
      { id: 'cl1', title: 'S1', assignedAuditor: 'Lead', items: [item('i1', { mandatory: false })] },
    ],
  })
  assert.deepEqual(plain(gates.getStepBlockers(exec, 5)).filter((b) => b.code === 'ncWithoutFinding'), [])
  assert.deepEqual(plain(gates.getStepBlockers(exec, 3)), [])
})

test('step 5 blocks NC items without a finding, and counts them', () => {
  const exec = execution({
    completedSteps: [1, 2, 3, 4],
    checklists: [
      {
        id: 'cl1',
        title: 'S1',
        assignedAuditor: 'Lead',
        items: [
          item('i1', { result: 'Minor NC' }),
          item('i2', { result: 'Major NC', findingCode: 'FND-01' }),
        ],
      },
    ],
    teamReview: { dailyWrapUps: [{ day: 1 }], gradingConsensus: true },
  })
  const blockers = plain(gates.getStepBlockers(exec, 5))
  assert.deepEqual(blockers, [{ code: 'ncWithoutFinding', count: 1 }])
})

test('nextFindingCode numbers findings in order', () => {
  assert.equal(gates.nextFindingCode(execution()), 'FND-01')
  const withOne = execution({
    checklists: [
      {
        id: 'cl1',
        title: 'S1',
        assignedAuditor: 'Lead',
        items: [item('i1', { findingCode: 'FND-01' }), item('i2')],
      },
    ],
  })
  assert.equal(gates.nextFindingCode(withOne), 'FND-02')
})

test('attachFindingToItem records the code on the item without mutating the input', () => {
  const exec = execution()
  const next = plain(gates.attachFindingToItem(exec, 'i2', 'FND-01'))
  assert.equal(plain(exec).checklists[0].items[1].findingCode, undefined)
  assert.equal(next.checklists[0].items[1].findingCode, 'FND-01')
  const found = plain(gates.findChecklistItem(next, 'i2'))
  assert.equal(found.sectionTitle, 'Section 1')
  assert.equal(found.item.findingCode, 'FND-01')
})

test('step 7, the report, blocks until the opening and closing meetings are complete', () => {
  assert.deepEqual(plain(gates.getStepBlockers(execution({ completedSteps: [1, 3, 4, 5] }), 7)), [
    { code: 'previousStepsIncomplete', count: 2 },
    { code: 'reportNotOpen' },
  ])
  assert.deepEqual(plain(gates.getStepBlockers(execution({ completedSteps: [1, 2, 3, 4, 5, 6] }), 7)), [])
})

test('step 6 requires findings presented, client position, a client signature and the audit team; time is required at step 4', () => {
  const closing = plain(gates.getStepBlockers(execution({ completedSteps: [1, 2, 3, 4, 5] }), 6)).map((b) => b.code)
  assert.deepEqual(closing, ['findingsNotPresented', 'noClientPosition', 'noClosingSignature', 'noTeamAttendee'])
  const time = plain(gates.getStepBlockers(execution({ completedSteps: [1, 2, 3] }), 4)).map((b) => b.code)
  assert.deepEqual(time, ['noTimeRecorded'])
})

test('result classification helpers', () => {
  assert.equal(gates.isNonconformingResult('Minor NC'), true)
  assert.equal(gates.isNonconformingResult('Major NC'), true)
  assert.equal(gates.isNonconformingResult('Conforming'), false)
  assert.equal(gates.isAuditedResultValue(''), false)
  assert.equal(gates.isAuditedResultValue('Not audited'), false)
  assert.equal(gates.isAuditedResultValue('Observation'), true)
})

test('applyStepCompletion refuses a blocked step without mutating state', () => {
  const exec = execution()
  const result = gates.applyStepCompletion(exec, 1)
  assert.equal(result.ok, false)
  assert.ok(result.blockers.length > 0)
  assert.equal(result.next, undefined)
  assert.deepEqual(plain(exec.completedSteps), [])
})

test('applyStepCompletion completes a ready step and moves to the next one', () => {
  const exec = execution({
    preparation: {
      planSentToClient: true,
      planConfirmedByClient: true,
      declarationsCompleted: true,
      agreementActive: true,
      clientDocumentsReviewed: true,
    },
    checklists: [
      { id: 'cl1', title: 'Section 1', assignedAuditor: 'Sara', items: [item('i1')] },
    ],
  })
  const result = gates.applyStepCompletion(exec, 1, 2)
  assert.equal(result.ok, true)
  assert.deepEqual(plain(result.next.completedSteps), [1])
  assert.equal(result.next.activeStep, 2)
  assert.deepEqual(plain(exec.completedSteps), [])
})

test('applyStepCompletion on step 7 prepares the hand-off without finalizing the report', () => {
  const exec = execution({ completedSteps: [1, 2, 3, 4, 5, 6] })
  const result = gates.applyStepCompletion(exec, 7)
  assert.equal(result.ok, true)
  assert.deepEqual(plain(result.next.completedSteps), [1, 2, 3, 4, 5, 6, 7])
  assert.equal(result.next.report.handoffReady, true)
  assert.equal(Boolean(result.next.report.reportFinalized), false)
})

test('applyStepCompletion on step 7 stays blocked while the opening meeting is incomplete', () => {
  const exec = execution()
  const result = gates.applyStepCompletion(exec, 7)
  assert.equal(result.ok, false)
  assert.deepEqual(plain(result.blockers).map((b) => b.code), ['previousStepsIncomplete', 'reportNotOpen'])
  assert.equal(result.next, undefined)
})

test('applyStepCompletion is idempotent for an already completed step', () => {
  const exec = execution({ completedSteps: [1, 2, 3, 4, 5, 6, 7], report: { handoffReady: true } })
  const result = gates.applyStepCompletion(exec, 7)
  assert.equal(result.ok, true)
  assert.deepEqual(plain(result.next.completedSteps), [1, 2, 3, 4, 5, 6, 7])
})

test('getStepBlockers requires previous steps completed, in addition to the step gates', () => {
  const codes = plain(gates.getStepBlockers(execution(), 3)).map((b) => b.code)
  assert.deepEqual(codes, ['previousStepsIncomplete', 'mandatoryItemsOpen'])
  assert.deepEqual(plain(gates.getStepBlockers(execution(), 3))[0], { code: 'previousStepsIncomplete', count: 2 })
  assert.deepEqual(plain(gates.getStepBlockers(execution({ completedSteps: [2] }), 7)), [
    { code: 'previousStepsIncomplete', count: 5 },
  ])
})

test('applyStepCompletion refuses step 7 when only the opening meeting is complete (out-of-order direct call)', () => {
  const exec = execution({ completedSteps: [2] })
  const result = gates.applyStepCompletion(exec, 7)
  assert.equal(result.ok, false)
  assert.equal(result.blockers[0].code, 'previousStepsIncomplete')
  assert.equal(result.next, undefined)
  assert.deepEqual(plain(exec.completedSteps), [2])
  assert.equal(Boolean(exec.report.handoffReady), false)
})

test('applyStepCompletion refuses an out-of-order middle step even when its own gates are met', () => {
  const exec = execution({ completedSteps: [1, 2, 4, 5] })
  const result = gates.applyStepCompletion(exec, 7)
  assert.equal(result.ok, false)
  assert.deepEqual(plain(result.blockers), [{ code: 'previousStepsIncomplete', count: 2 }])
})

test('step 4: any difference from the planned days needs a reason, over or under', () => {
  const exec = (hours, reason) =>
    execution({ completedSteps: [1, 2, 3], timeSpent: hours ? [{ id: 't', hours }] : [], timeDifferenceReason: reason })
  const codes = (e, planned) => plain(gates.getStepBlockers(e, 4, planned)).map((b) => b.code)
  assert.deepEqual(codes(exec(8), 1), []) // as planned
  assert.deepEqual(codes(exec(0), 1), ['noTimeRecorded']) // nothing recorded: one message, not two
  for (const hours of [16, 4]) {
    assert.deepEqual(codes(exec(hours), 1), ['timeDifferenceReason'])
    assert.deepEqual(codes(exec(hours, ' x '), 1), ['timeDifferenceReason'])
    assert.deepEqual(codes(exec(hours, 'Extra process'), 1), [])
  }
  assert.equal(gates.applyStepCompletion(exec(16), 4, 5, 1).ok, false)
  assert.equal(gates.applyStepCompletion(exec(16, 'Extra process'), 4, 5, 1).ok, true)
})

test('at most 8 hours a day per auditor and never more than the planned days; an old mistake may only shrink', () => {
  const e = (id, hours, date = '2027-01-03', auditor = 'A') => ({ id, auditor, date, hours, activity: '', remote: false })
  assert.equal(gates.timeEntryProblem([], e('1', 0), 3), 'hours')
  assert.equal(gates.timeEntryProblem([], e('1', 8), 3), null)
  assert.equal(gates.timeEntryProblem([], e('1', 9), 3), 'day')
  assert.equal(gates.timeEntryProblem([e('1', 5)], e('2', 4), 3), 'day')
  assert.equal(gates.timeEntryProblem([e('1', 5)], e('2', 4, '2027-01-03', 'B'), 3), null)
  assert.equal(gates.timeEntryProblem([e('1', 8), e('2', 8, '2027-01-04')], e('3', 1, '2027-01-05'), 2), 'total')
  assert.equal(gates.timeEntryProblem([e('1', 88)], e('1', 20), 1), null)
  assert.equal(gates.timeEntryProblem([e('1', 20)], e('1', 21), 1), 'day')
})
