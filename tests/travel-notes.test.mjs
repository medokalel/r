import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInThisContext } from 'node:vm'
import ts from 'typescript'

const js = ts.transpileModule(readFileSync(new URL('../src/lib/travelNotes.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
const mod = {}
runInThisContext(`(function (exports, require) {${js}\n})`)(mod, () => ({}))
const t = (key, vars) => ({ 'cab.travelCosts.heading': 'Travel costs', 'cab.travelCosts.daysSummary': `${vars?.count} audit days`, 'cab.travelEstimate.total': 'Total' }[key] ?? key.split('.').pop())
const estimate = { currency: 'EGP', firstDay: '2027-01-10', lastDay: '2027-01-14', total: 825, lines: [{ key: 'localTransport', amount: 750 }, { key: 'contingency', amount: 75 }] }

test('travel notes carry the estimate in the CAB currency and keep hand-written notes under it', () => {
  const first = mod.travelNotesFromEstimate(estimate, 'Arrive by 8:45, bring PPE', t, 'en')
  assert.match(first, /^Travel costs\n5 audit days\nlocalTransport: EGP/)
  assert.match(first, /Total: EGP\s?825\.00/)
  assert.ok(first.endsWith('\n\nArrive by 8:45, bring PPE'))
  // a new estimate replaces the old block and keeps the hand-written part
  const again = mod.travelNotesFromEstimate({ ...estimate, total: 900, lines: [{ key: 'localTransport', amount: 900 }] }, first, t, 'en')
  assert.equal(again.match(/Travel costs/g).length, 1)
  assert.match(again, /Total: EGP\s?900\.00/)
  assert.ok(again.endsWith('Arrive by 8:45, bring PPE'))
  assert.ok(!mod.travelNotesFromEstimate(estimate, '', t, 'en').includes('\n\n'))
})
