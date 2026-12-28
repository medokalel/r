// Run: node --test tests/submission-step-bar.test.mjs
//
// Guards one thing: the bar on /cab/applications/submission is the audit client's bar,
// and the stage it marks active is the stage the request's own status has reached.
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
// Only the status map is used here; the quotation helpers are never called.
const requestStatus = run('../src/lib/clientRequestStatus.ts', {
  '@/lib/api/clientQuotationsApi': {},
})
const page = readFileSync(
  new URL('../src/pages/CabApplicationSubmissionPage.tsx', import.meta.url),
  'utf8',
)

test('the submission bar marks the stage the request status has reached', () => {
  // Same answer as the audit client's own request page for the same request.
  const expected = {
    DRAFT: 0,
    SUBMITTED: 1,
    UNDER_REVIEW: 1,
    REJECTED: 1,
    QUOTATION_CREATED: 1,
    APPROVED: 2,
    QUOTATION_ISSUED: 2,
    QUOTATION_REJECTED: 2,
    QUOTATION_ACCEPTED: 3,
  }
  for (const [status, index] of Object.entries(expected)) {
    assert.equal(
      stages.requestStageIndex(requestStatus.API_STATUS_TO_UI[status]),
      index,
      `${status} should put the bar on stage ${index}`,
    )
  }
})

test('the submission page draws the client bar at that stage, never a pinned index', () => {
  assert.match(
    page,
    /<ProcessStepper variant="client" activeStep=\{requestStageIndex\(API_STATUS_TO_UI\[status\]\)\} \/>/,
  )
  assert.match(page, /import \{ API_STATUS_TO_UI \} from '@\/lib\/clientRequestStatus'/)
  assert.doesNotMatch(page, /activeStep=\{isStatusView \? 1 : 0\}/)
})

test('the bar it draws is the audit client\'s ten stages, in the client\'s order', () => {
  const stepper = readFileSync(
    new URL('../src/components/dashboard/ProcessStepper.tsx', import.meta.url),
    'utf8',
  )
  const start = stepper.indexOf('const CLIENT_STEPS')
  assert.ok(start > -1, 'the bar has no client stage list')
  const block = stepper.slice(start, stepper.indexOf('interface ProcessStepperProps', start))
  const keys = [...block.matchAll(/\{\s*key:\s*'([^']+)'/g)].map((match) => match[1])
  assert.deepEqual(keys, [...stages.REQUEST_STAGE_KEYS])
})
