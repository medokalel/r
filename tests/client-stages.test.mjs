// Run: node --test tests/client-stages.test.mjs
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

function run(path, requires = {}, extra = {}) {
  const exports = {}
  runInNewContext(transpile(path), {
    exports, Date, JSON, Promise, Number, String, Math, RegExp, Set, Map, Array, Object, Boolean,
    ...extra,
    require: (name) => requires[name] ?? {},
  })
  return exports
}

const stages = run('../src/lib/clientStages.ts')
const en = JSON.parse(readFileSync(new URL('../src/i18n/locales/en.json', import.meta.url), 'utf8'))
const ar = JSON.parse(readFileSync(new URL('../src/i18n/locales/ar.json', import.meta.url), 'utf8'))

test('the bar carries all seven stages he asked for, in that order', () => {
  assert.equal(stages.CLIENT_STAGE_KEYS.join(','), 'request,review,offer,agreement,audit,decision,certificate')
})

test('the last three stay on the bar and empty until the plan and certificate decide them', () => {
  // The request record stops at QUOTATION_ACCEPTED, so Audit, Decision and
  // Certificate cannot fill from it. They are still shown, present and empty; the
  // follow-up is to derive them from the audit plan and the certificate of the order.
  const states = stages.clientStageStates(stages.clientStageIndex('QUOTATION_ACCEPTED'))
  assert.equal(states.length, 7)
  assert.equal(
    states.slice(4).map((stage) => `${stage.key}:${stage.state}`).join(','),
    'audit:upcoming,decision:upcoming,certificate:upcoming',
  )
})

test('the labels are the client\'s words, in both languages', () => {
  const enLabels = stages.CLIENT_STAGE_KEYS.map((key) => en.clientStages[key])
  const arLabels = stages.CLIENT_STAGE_KEYS.map((key) => ar.clientStages[key])
  assert.equal(enLabels.join('|'), 'Request|Review|Offer|Agreement|Audit|Decision|Certificate')
  assert.equal(arLabels.join('|'), 'الطلب|المراجعة|العرض|الاتفاقية|التدقيق|القرار|الشهادة')
})

test('no accreditation-body wording is left in the client labels', () => {
  const joined = stages.CLIENT_STAGE_KEYS.map((key) => en.clientStages[key]).join(' ').toLowerCase()
  for (const word of ['accreditation field', 'file review', 'document review', 'assessment visit', 'corrective action', 'final report']) {
    assert.equal(joined.includes(word), false, word)
  }
})

test('the step bar highlights the stage the request has reached', () => {
  const index = (status) => stages.clientStageIndex(status)
  assert.equal(index('DRAFT'), 0)
  assert.equal(index('SUBMITTED'), 1)
  assert.equal(index('UNDER_REVIEW'), 1)
  assert.equal(index('REJECTED'), 1)
  assert.equal(index('APPROVED'), 2)
  assert.equal(index('QUOTATION_ISSUED'), 2)
  assert.equal(index('QUOTATION_REJECTED'), 2)
  assert.equal(index('QUOTATION_ACCEPTED'), 3)
})

test('an unknown or missing status starts at the first stage', () => {
  assert.equal(stages.clientStageIndex(undefined), 0)
  assert.equal(stages.clientStageIndex(''), 0)
  assert.equal(stages.clientStageIndex('SOMETHING_NEW'), 0)
})

test('the stepper renders the ten request stages and still eight CAB steps', () => {
  const source = readFileSync(new URL('../src/components/dashboard/ProcessStepper.tsx', import.meta.url), 'utf8')
  const block = (name) => {
    const start = source.indexOf(`const ${name}`)
    const end = source.indexOf('\n]', start)
    return source.slice(start, end)
  }
  const clientKeys = [...block('CLIENT_STEPS').matchAll(/key: '([a-zA-Z]+)'/g)].map((m) => m[1])
  const cabKeys = [...block('CAB_STEPS').matchAll(/key: '([a-zA-Z]+)'/g)].map((m) => m[1])
  // The bar follows the request's own ten stages (see tests/request-stages.test.mjs).
  assert.equal(clientKeys.join(','), stages.REQUEST_STAGE_KEYS.join(','))
  assert.equal(cabKeys.length, 8)
  // The client labels are their own keys, so the CAB pages keep their wording.
  assert.equal(source.includes('clientRequestStages'), true)
  assert.equal(source.includes('accreditation.steps'), true)
})

test('the bar always shows all seven stages, in order', () => {
  for (const active of [0, 1, 3, 6, -3, 99]) {
    assert.equal(stages.clientStageStates(active).length, 7)
    assert.equal(
      stages.clientStageStates(active).map((stage) => stage.key).join(','),
      stages.CLIENT_STAGE_KEYS.join(','),
    )
  }
})

test('the stages up to and including the current one are filled', () => {
  const states = (status) =>
    stages.clientStageStates(stages.clientStageIndex(status)).map((stage) => stage.state)
  assert.equal(states('DRAFT').join(','), 'active,upcoming,upcoming,upcoming,upcoming,upcoming,upcoming')
  assert.equal(states('UNDER_REVIEW').join(','), 'done,active,upcoming,upcoming,upcoming,upcoming,upcoming')
  assert.equal(states('QUOTATION_ISSUED').join(','), 'done,done,active,upcoming,upcoming,upcoming,upcoming')
  assert.equal(states('QUOTATION_ACCEPTED').join(','), 'done,done,done,active,upcoming,upcoming,upcoming')
})

test('a stage the request has not reached is still on the bar, unfilled', () => {
  const atOffer = stages.clientStageStates(stages.clientStageIndex('QUOTATION_ISSUED'))
  const byKey = Object.fromEntries(atOffer.map((stage) => [stage.key, stage.state]))
  assert.equal(byKey.offer, 'active')
  assert.equal(byKey.agreement, 'upcoming')
  assert.equal(byKey.audit, 'upcoming')
  assert.equal(byKey.decision, 'upcoming')
  assert.equal(byKey.certificate, 'upcoming')
})

test('the last stage is active at the end of the journey, never beyond it', () => {
  assert.equal(stages.clientStageStates(6).at(-1).state, 'active')
  assert.equal(stages.clientStageStates(99).at(-1).state, 'active')
  assert.equal(stages.clientStageStates(99).filter((stage) => stage.state === 'upcoming').length, 0)
})

test('the client bar is built from all ten request stages, the CAB bar from its own eight', () => {
  const source = readFileSync(new URL('../src/components/dashboard/ProcessStepper.tsx', import.meta.url), 'utf8')
  assert.equal(source.includes('requestStageStates(activeStep)'), true)
  assert.equal(source.includes('visibleClientStages'), false)
  assert.equal(source.includes(': CAB_STEPS'), true)
  // The counter belongs to the CAB bar; the client bar has no fixed total to count against.
  assert.equal(source.includes('{!isClient && ('), true)
})

// ------------------------------------------- the last three come from the records

const APP = 'app-123'

test('a request with no records stops at its status', () => {
  assert.equal(stages.clientStageIndex('QUOTATION_ACCEPTED', {}), 3)
  assert.equal(stages.clientStageIndex('DRAFT', {}), 0)
})

test('an audit plan for the order fills the audit stage', () => {
  const records = stages.clientStageRecordsFor({
    applicationId: APP,
    orderNumber: 'CASCO-N-QMS-050-26',
    auditPlans: [{ applicationNumber: 'CASCO-N-QMS-050-26' }, { applicationNumber: 'OTHER-1' }],
  })
  assert.equal(records.auditPlan, true)
  assert.equal(stages.clientStageIndex('QUOTATION_ACCEPTED', records), 4)
  const other = stages.clientStageRecordsFor({
    applicationId: APP,
    orderNumber: 'CASCO-N-QMS-050-26',
    auditPlans: [{ applicationNumber: 'OTHER-1' }],
  })
  assert.equal(other.auditPlan, false)
})

test('a certificate from an earlier cycle does not fill a new request', () => {
  const records = stages.clientStageRecordsFor({
    applicationId: APP,
    orderNumber: 'NEW-1',
    standards: ['ISO_9001'],
    certificates: [{ applicationId: 'old-app', standard: 'ISO 9001:2015', status: 'ISSUED' }],
  })
  assert.equal(records.decision, false)
  assert.equal(records.certificate, false)
  assert.equal(stages.clientStageIndex('QUOTATION_ACCEPTED', records), 3)
})

test("this request's own certificate fills decision, and an issued one fills certificate", () => {
  const decided = stages.clientStageRecordsFor({
    applicationId: APP,
    standards: ['ISO_9001'],
    certificates: [{ applicationId: APP, standard: 'ISO 9001:2015', status: 'DRAFT' }],
  })
  assert.equal(decided.decision, true)
  assert.equal(decided.certificate, false)
  assert.equal(stages.clientStageIndex('QUOTATION_ACCEPTED', decided), 5)

  const issued = stages.clientStageRecordsFor({
    applicationId: APP,
    standards: ['ISO_9001'],
    certificates: [{ applicationId: APP, standard: 'ISO 9001:2015', status: 'ISSUED' }],
  })
  assert.equal(issued.certificate, true)
  assert.equal(stages.clientStageIndex('QUOTATION_ACCEPTED', issued), 6)
})

test('a withdrawn or expired certificate is not a grant', () => {
  for (const status of ['WITHDRAWN', 'EXPIRED']) {
    const records = stages.clientStageRecordsFor({
      applicationId: APP,
      standards: ['ISO_9001'],
      certificates: [{ applicationId: APP, standard: 'ISO 9001:2015', status }],
    })
    assert.equal(records.decision, false, status)
    assert.equal(records.certificate, false, status)
  }
})

test('every standard the request asks for has to be covered', () => {
  const one = stages.clientStageRecordsFor({
    applicationId: APP,
    standards: ['ISO_9001', 'ISO_14001'],
    certificates: [{ applicationId: APP, standard: 'ISO 9001:2015', status: 'ISSUED' }],
  })
  assert.equal(one.decision, false)
  assert.equal(one.certificate, false)

  const both = stages.clientStageRecordsFor({
    applicationId: APP,
    standards: ['ISO_9001', 'ISO_14001'],
    certificates: [
      { applicationId: APP, standard: 'ISO 9001:2015', status: 'ISSUED' },
      { applicationId: APP, standard: 'ISO 14001:2015', status: 'ISSUED' },
    ],
  })
  assert.equal(both.decision, true)
  assert.equal(both.certificate, true)
})

test("without this request's application id nothing is claimed", () => {
  const records = stages.clientStageRecordsFor({
    applicationId: null,
    standards: ['ISO_9001'],
    certificates: [{ applicationId: APP, standard: 'ISO 9001:2015', status: 'ISSUED' }],
  })
  assert.equal(records.decision, false)
  assert.equal(records.certificate, false)
})

test('a rejected request keeps the stage its status gives', () => {
  const records = stages.clientStageRecordsFor({
    applicationId: APP,
    orderNumber: 'A-1',
    standards: ['ISO_9001'],
    status: 'REJECTED',
    auditPlans: [{ applicationNumber: 'A-1' }],
    certificates: [{ applicationId: APP, standard: 'ISO 9001:2015', status: 'ISSUED' }],
  })
  assert.equal(records.auditPlan, undefined)
  assert.equal(stages.clientStageIndex('REJECTED', records), 1)
})

test('the records only move the bar forward, never back', () => {
  const records = { auditPlan: true, decision: true, certificate: true }
  assert.equal(stages.clientStageIndex('DRAFT', records), 6)
  assert.equal(stages.clientStageIndex('QUOTATION_ISSUED', { decision: true }), 5)
})
