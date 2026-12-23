// Run: node --test tests/spec-answers.test.mjs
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

const fileUpload = run('../src/lib/fileUpload.ts')
const documentSlots = run('../src/lib/documentSlots.ts')
const types = run('../src/components/dashboard/entityData/applicationTypes.ts', {
  '@/lib/fileUpload': fileUpload,
  '@/lib/documentSlots': documentSlots,
})

const QUESTION = (key) => types.SPEC_QUESTIONS.find((question) => question.questionKey === key)

test('a stored No stays No, whatever shape the API sent it in', () => {
  for (const stored of [false, 'no', 'NO', ' false ', '0', 0]) {
    assert.equal(types.normaliseYesNo(stored), 'no', JSON.stringify(stored))
  }
})

test('a stored Yes stays Yes', () => {
  for (const stored of [true, 'yes', 'Yes', 'true', '1', 1]) {
    assert.equal(types.normaliseYesNo(stored), 'yes', JSON.stringify(stored))
  }
})

test('a missing or unreadable answer is unanswered, not No', () => {
  for (const stored of [null, undefined, '', '   ', 'maybe', 2, {}, []]) {
    assert.equal(types.normaliseYesNo(stored), '', JSON.stringify(stored))
  }
})

test('a dependent question is hidden once its parent is answered No', () => {
  const dependent = QUESTION('iso9001.qmsStartDate')
  assert.equal(dependent.dependsOn, 'iso9001.qmsSystemInPlace')
  assert.equal(types.isSpecQuestionVisible(dependent, { 'iso9001.qmsSystemInPlace': 'no' }), false)
  assert.equal(types.isSpecQuestionVisible(dependent, { 'iso9001.qmsSystemInPlace': 'yes' }), true)
})

test('answering No clears the answer that the question was hiding', () => {
  const answers = { 'iso9001.qmsSystemInPlace': 'yes', 'iso9001.qmsStartDate': '2025-04-01T00:00:00.000Z' }
  const next = types.withSpecAnswer(answers, 'iso9001.qmsSystemInPlace', 'no')
  assert.equal(next['iso9001.qmsSystemInPlace'], 'no')
  assert.equal('iso9001.qmsStartDate' in next, false)
  // The answer that was there is not mutated.
  assert.equal(answers['iso9001.qmsStartDate'], '2025-04-01T00:00:00.000Z')
})

test('answering Yes keeps the dependent answer and leaves other questions alone', () => {
  const answers = { 'iso9001.qmsSystemInPlace': 'no', 'iso9001.sitesCount': '2' }
  const next = types.withSpecAnswer(answers, 'iso9001.qmsSystemInPlace', 'yes')
  assert.equal(next['iso9001.qmsSystemInPlace'], 'yes')
  assert.equal(next['iso9001.sitesCount'], '2')
})

test('clearing one dependent never touches a different parent\'s answers', () => {
  const answers = {
    'iso9001.qmsSystemInPlace': 'yes',
    'iso9001.qmsStartDate': '2025-01-01',
    'iso14001.hazardousMaterials': 'yes',
    'iso14001.emissionsMonitoring': 'yes',
  }
  const next = types.withSpecAnswer(answers, 'iso14001.hazardousMaterials', 'no')
  assert.equal(next['iso9001.qmsStartDate'], '2025-01-01')
  assert.equal(next['iso14001.emissionsMonitoring'], 'yes')
})
