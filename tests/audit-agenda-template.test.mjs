import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const exports = {}
runInNewContext(ts.transpileModule(read('../src/lib/auditAgendaTemplates.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports })
const STAGES = ['Stage 1', 'Stage 2', 'Surveillance 1', 'Surveillance 2', 'Recertification', 'Special Audit']
const texts = (lang) => JSON.parse(read(`../src/i18n/locales/${lang}.json`)).cab.buildAuditPlan.template

test('each stage has its own agenda, and only Stage 1 speaks of Stage 1 or of Stage 2 readiness', () => {
  for (const [lang, one, two] of [['en', /Stage 1/, /Stage 2/], ['ar', /المرحلة 1/, /المرحلة 2/]]) {
    const wording = (stage) => exports.agendaTemplate(stage, '2026-12-31', '2026-12-31').map((item) => texts(lang)[item.key]).join('\n')
    for (const stage of STAGES) {
      assert.ok(!wording(stage).includes('undefined'), `${lang} ${stage}`)
      assert.equal(one.test(wording(stage)), stage === 'Stage 1')
      assert.equal(two.test(wording(stage)), stage === 'Stage 1' || stage === 'Stage 2')
    }
  }
  assert.match(texts('en').closingStage2, /Stage 2 conclusions/)
})

test('an agenda is 8 hours, in order, and closes last', () => {
  for (const stage of STAGES) {
    for (const end of ['2026-12-31', '2027-01-02']) {
      const items = exports.agendaTemplate(stage, '2026-12-31', end)
      assert.equal(items.reduce((sum, item) => sum + item.durationHours, 0), 8)
      items.slice(1).forEach((item, i) => {
        const before = items[i]
        assert.ok(`${item.date} ${item.startTime}` >= `${before.date} ${before.endTime}`, `${stage}: ${item.key} overlaps ${before.key}`)
      })
      assert.match(items.at(-1).key, /^closing/)
      assert.equal(items.at(-1).date, end)
    }
  }
})

test('activities run at the same time only while each has its own auditor', () => {
  const { agendaClash } = exports
  const slot = (id, startTime, endTime, auditor, date = '2026-12-31') => ({ id, date, startTime, endTime, auditors: auditor ? [auditor] : [] })
  const reason = (item, agenda, size) => agendaClash(item, agenda, size)?.reason ?? null
  const a = slot('a', '09:00', '10:00', 'Omar')
  const b = slot('b', '09:00', '10:00', 'Sara')
  // one member: one after the other
  assert.equal(reason(slot('x', '09:00', '10:00', 'Omar'), [a], 1), 'team')
  assert.equal(reason(slot('x', '09:59', '11:00', 'Omar'), [a], 1), 'team')
  assert.equal(reason(slot('x', '08:00', '12:00', 'Omar'), [a], 1), 'team')
  assert.equal(reason(slot('x', '10:00', '11:00', 'Omar'), [a], 1), null)
  assert.equal(reason(slot('x', '09:00', '10:00', 'Omar', '2027-01-01'), [a], 1), null)
  // two members: two at once, not three, and not the same person twice
  assert.equal(reason(b, [a], 2), null)
  assert.equal(reason(slot('x', '09:30', '10:30', 'Omar'), [a], 2), 'auditor')
  assert.equal(reason(slot('x', '09:30', '10:30', 'Ali'), [a, b], 2), 'team')
  // a long activity beside two short ones that follow each other is two at once, not three
  assert.equal(reason(slot('x', '09:00', '11:00', 'Sara'), [a, slot('c', '10:00', '11:00', 'Omar')], 2), null)
  // three members: three at once
  assert.equal(reason(slot('x', '09:00', '10:00', 'Ali'), [a, b], 3), null)
  // anyone who is on both activities counts, not only the first name
  assert.equal(reason({ ...a, id: 'x', auditors: ['Ali', 'Omar'] }, [a], 3), 'auditor')
  // an activity being edited does not clash with itself, and one without an auditor still needs somebody
  assert.equal(reason(a, [a], 1), null)
  assert.equal(reason(slot('x', '09:00', '10:00'), [slot('c', '09:00', '10:00')], 1), 'team')
})
