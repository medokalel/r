// Run: node --test tests/subscription-revenue.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const source = ts.transpileModule(readFileSync(new URL('../src/lib/subscription/revenue.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } }).outputText
const { byMonth, ranking, totalsOf } = await import(`data:text/javascript,${encodeURIComponent(source)}`)
const row = (date, cabId, revenue) => ({ date, cabId, revenue, tax: Math.round(revenue * 15) / 100, total: Math.round(revenue * 115) / 100 })
const rows = [row('2027-01-31', 'a', 0.1), row('2026-02-01', 'a', 0.2), row('2026-01-31', 'b', 100), row('2027-01-01', 'c', 50)]

test('the totals add up to the cent', () => assert.deepEqual(totalsOf(rows.slice(0, 2)), { revenue: 0.3, tax: 0.05, total: 0.35, count: 2 }))

test('twelve months up to the last one, across the year', () => {
  const months = byMonth(rows, '2027-01')
  assert.deepEqual([months.length, months[0].month, months[11].month], [12, '2026-02', '2027-01'])
  assert.deepEqual([months[0].revenue, months[1].revenue, months[11].revenue], [0.2, 0, 50.1])
})

test('the highest first, and the rest together so nothing is lost', () => {
  assert.deepEqual(ranking(rows, (r) => r.cabId).map((g) => g.key), ['b', 'c', 'a'])
  const short = ranking(rows, (r) => r.cabId, 2)
  assert.deepEqual(short.map((g) => [g.key, g.revenue]), [['b', 100], ['OTHER', 50.3]])
})
