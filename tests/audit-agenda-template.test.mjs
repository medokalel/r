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
