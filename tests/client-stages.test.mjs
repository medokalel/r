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

test('the client stages are the seven he asked for, in that order', () => {
  assert.equal(stages.CLIENT_STAGE_KEYS.join(','), 'request,review,offer,agreement,audit,decision,certificate')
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

test('the stepper renders seven client steps and still eight CAB steps', () => {
  const source = readFileSync(new URL('../src/components/dashboard/ProcessStepper.tsx', import.meta.url), 'utf8')
  const block = (name) => {
    const start = source.indexOf(`const ${name}`)
    const end = source.indexOf('\n]', start)
    return source.slice(start, end)
  }
  const clientKeys = [...block('CLIENT_STEPS').matchAll(/key: '([a-zA-Z]+)'/g)].map((m) => m[1])
  const cabKeys = [...block('CAB_STEPS').matchAll(/key: '([a-zA-Z]+)'/g)].map((m) => m[1])
  assert.equal(clientKeys.join(','), stages.CLIENT_STAGE_KEYS.join(','))
  assert.equal(cabKeys.length, 8)
  // The client labels are their own keys, so the CAB pages keep their wording.
  assert.equal(source.includes('clientStages'), true)
  assert.equal(source.includes('accreditation.steps'), true)
})

test('the bar shows the stages behind the request and the one it is on', () => {
  assert.equal(stages.visibleClientStages(0).join(','), 'request')
  assert.equal(stages.visibleClientStages(1).join(','), 'request,review')
  assert.equal(stages.visibleClientStages(3).join(','), 'request,review,offer,agreement')
  assert.equal(stages.visibleClientStages(6).length, 7)
})

test('a stage the request has not reached is not on the bar', () => {
  const atOffer = stages.visibleClientStages(stages.clientStageIndex('QUOTATION_ISSUED'))
  assert.equal(atOffer.includes('agreement'), false)
  assert.equal(atOffer.includes('audit'), false)
  assert.equal(atOffer.includes('certificate'), false)
  assert.equal(atOffer[atOffer.length - 1], 'offer')
})

test('the bar never runs past the last stage or before the first', () => {
  assert.equal(stages.visibleClientStages(-3).join(','), 'request')
  assert.equal(stages.visibleClientStages(99).length, 7)
})

test('the client bar is built from the reached stages, the CAB bar from all of them', () => {
  const source = readFileSync(new URL('../src/components/dashboard/ProcessStepper.tsx', import.meta.url), 'utf8')
  assert.equal(source.includes('visibleClientStages(activeStep)'), true)
  assert.equal(source.includes(': CAB_STEPS'), true)
  // The counter belongs to the CAB bar; the client bar has no fixed total to count against.
  assert.equal(source.includes('{!isClient && ('), true)
})
