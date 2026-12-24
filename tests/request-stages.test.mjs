// Run: node --test tests/request-stages.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

function transpile(path) {
  return ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
}

function run(path, requires = {}) {
  const exports = {}
  runInNewContext(transpile(path), {
    exports, Date, JSON, Promise, Number, String, Math, RegExp, Set, Map, Array, Object, Boolean,
    require: (name) => requires[name] ?? {},
  })
  return exports
}

const stages = run('../src/lib/clientStages.ts')
const workflow = run('../src/lib/workflowSteps.ts')
const en = JSON.parse(readFileSync(new URL('../src/i18n/locales/en.json', import.meta.url), 'utf8'))
const ar = JSON.parse(readFileSync(new URL('../src/i18n/locales/ar.json', import.meta.url), 'utf8'))

test('the request bar carries the ten request stages in the order the process runs them', () => {
  // Same ten keys as the request ladder, except that payment comes before the
  // agreement: the client pays the fee and signs afterwards, which is the order the
  // request page and the CAB workflow both follow. The ladder keeps its own order.
  assert.equal(
    stages.REQUEST_STAGE_KEYS.join(','),
    'application,applicationReview,quotation,financial,contracting,auditPlanning,auditExecution,auditReporting,certificationDecision,surveillanceProgramme',
  )
  assert.deepEqual([...stages.REQUEST_STAGE_KEYS].sort(), [...workflow.CLIENT_WORKFLOW_STEP_KEYS].sort())
})

test('every stage has its own copy for the text under the bar, in both languages', () => {
  const seen = new Set()
  for (const key of stages.REQUEST_STAGE_KEYS) {
    for (const [name, locale] of [['en', en], ['ar', ar]]) {
      const copy = locale.accreditation?.requestStageCopy?.[key]
      assert.ok(copy?.title, `missing title copy for ${key} in ${name}`)
      assert.ok(copy?.subtitle, `missing subtitle copy for ${key} in ${name}`)
      assert.ok(!seen.has(`${name}:${copy.title}`), `duplicate copy for ${key}`)
      seen.add(`${name}:${copy.title}`)
    }
  }
  assert.equal(Object.keys(en.accreditation.requestStageCopy).length, stages.REQUEST_STAGE_KEYS.length)
  assert.equal(Object.keys(ar.accreditation.requestStageCopy).length, stages.REQUEST_STAGE_KEYS.length)
})

test('every stage has a client label in both languages', () => {
  for (const key of stages.REQUEST_STAGE_KEYS) {
    assert.ok(en.clientRequestStages[key], `missing en label for ${key}`)
    assert.ok(ar.clientRequestStages[key], `missing ar label for ${key}`)
  }
})

test('the client-facing status puts the bar on the right stage', () => {
  const index = (status) => stages.requestStageIndex(status)
  assert.equal(index('underConstruction'), 0)
  assert.equal(index('submitted'), 1)
  assert.equal(index('underReview'), 1)
  assert.equal(index('approved'), 2)
  assert.equal(index('quotationIssued'), 2)
  assert.equal(index('quotationAccepted'), 3)
})

test('an accepted offer puts the bar on payment, not on the agreement', () => {
  const records = stages.requestStageRecordsFor({
    applicationId: 'app-1',
    orderNumber: 'CASCO-N-QMS-038-26',
    status: 'APPROVED',
    quotations: [{ applicationId: 'app-1', accepted: true }],
    auditPlans: [],
    certificates: [],
  })
  assert.equal(records.agreementActive, false)
  assert.equal(stages.requestStageIndex('approved', records), 3)
})

test('a verified payment receipt moves the bar from payment to the agreement', () => {
  // What the client actually gets: the CAB approves the receipt on the offer, and the
  // offer record carries receiptStatus/paymentReceipt.status = APPROVED. That is the
  // only client-side evidence that payment settled, so the bar has to read it.
  const base = {
    applicationId: 'app-1',
    orderNumber: 'CASCO-N-QMS-053-26',
    status: 'APPROVED',
    auditPlans: [],
    certificates: [],
  }
  const pending = stages.requestStageRecordsFor({
    ...base,
    quotations: [{ applicationId: 'app-1', accepted: true, receiptStatus: 'PENDING_REVIEW' }],
  })
  assert.equal(pending.financialSettled, false)
  assert.equal(stages.requestStageIndex('approved', pending), 3)

  const verified = stages.requestStageRecordsFor({
    ...base,
    quotations: [{ applicationId: 'app-1', accepted: true, receiptStatus: 'APPROVED' }],
  })
  assert.equal(verified.financialSettled, true)
  assert.equal(stages.requestStageIndex('approved', verified), 4)

  const nested = stages.requestStageRecordsFor({
    ...base,
    quotations: [{ applicationId: 'app-1', accepted: true, paymentReceipt: { status: 'APPROVED' } }],
  })
  assert.equal(nested.financialSettled, true)

  const rejected = stages.requestStageRecordsFor({
    ...base,
    quotations: [{ applicationId: 'app-1', accepted: true, receiptStatus: 'REJECTED' }],
  })
  assert.equal(rejected.financialSettled, false)
})

test('the order\'s plan carries planning, execution and reporting', () => {
  const plan = {
    applicationNumber: 'CASCO-N-QMS-038-26',
    agreementActive: true,
    executionStarted: true,
    stageReport: true,
  }
  const records = stages.requestStageRecordsFor({
    applicationId: 'app-1',
    orderNumber: 'CASCO-N-QMS-038-26',
    status: 'QUOTATION_ACCEPTED',
    quotations: [{ applicationId: 'app-1', accepted: true }],
    auditPlans: [plan],
    certificates: [],
  })
  assert.equal(stages.requestStageIndex('quotationAccepted', records), 7)
})

test('a missing source never drops the stages the other records support', () => {
  // The certificates read failed, so only the plan is there: the bar must still
  // reach audit planning rather than fall back to the status stage.
  const records = stages.requestStageRecordsFor({
    applicationId: 'app-1',
    orderNumber: 'CASCO-N-QMS-038-26',
    status: 'QUOTATION_ACCEPTED',
    quotations: [],
    auditPlans: [{ applicationNumber: 'CASCO-N-QMS-038-26' }],
    certificates: [],
  })
  assert.equal(stages.requestStageIndex('quotationAccepted', records), 5)
})

test('a rejected request stays where its status puts it', () => {
  const records = stages.requestStageRecordsFor({
    applicationId: 'app-1',
    orderNumber: 'CASCO-N-QMS-038-26',
    status: 'REJECTED',
    auditPlans: [{ applicationNumber: 'CASCO-N-QMS-038-26' }],
    certificates: [],
  })
  assert.equal(stages.requestStageIndex('rejected', records), 1)
})

test('the bar fills behind the active stage and leaves the rest ahead', () => {
  const states = stages.requestStageStates(4)
  assert.equal(states.length, 10)
  assert.equal(states[3].state, 'done')
  assert.equal(states[4].state, 'active')
  assert.equal(states[5].state, 'upcoming')
})
