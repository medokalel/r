// A long list is read in parts of 100: every row comes once, whatever the server's answer looks like.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

const source = ts.transpileModule(readFileSync(new URL('../src/lib/api/authorizedClient.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText

function open(answer) {
  const exports = {}, asked = []
  runInNewContext(source, { exports, Headers, require: () => ({ getAuthToken: () => 'token', apiRequest: async (path) => (asked.push(path), answer(Number(/page=(\d+)/.exec(path)[1]))) }) })
  return { everyItem: exports.everyItem, asked }
}
const rows = (from, to) => Array.from({ length: to - from }, (_, i) => ({ id: String(from + i) }))

test('all parts are read, with the filters kept', async () => {
  const { everyItem, asked } = open((page) => ({ items: rows((page - 1) * 100, Math.min(page * 100, 230)), total: 230 }))
  assert.equal((await everyItem('/x?status=A')).length, 230)
  assert.deepEqual(asked, [1, 2, 3].map((page) => `/x?status=A&limit=100&page=${page}`))
})

test('a row that moved to the next part shows once, and a server that sends everything ends the reading', async () => {
  const moved = open((page) => (page === 1 ? rows(0, 100) : rows(99, 120)))
  assert.equal((await moved.everyItem('/x')).length, 120)
  const whole = open(() => ({ employees: rows(0, 150) }))
  assert.equal((await whole.everyItem('/x')).length, 150)
  assert.equal(whole.asked.length, 2)
})
