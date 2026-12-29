import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const code = ts.transpileModule(readFileSync(new URL('../src/lib/keepMine.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2023 } }).outputText
const { keepMine } = await import(`data:text/javascript,${encodeURIComponent(code)}`)

test('a colleague’s save shows, and what I am typing stays', () => {
  const base = { a: 'x', b: 'y', sections: { one: '1', two: '2' }, list: [1] }
  const mine = { ...base, a: 'mine', sections: { one: 'mine', two: '2' } }
  const theirs = { a: 'theirs', b: 'theirs', sections: { one: '1', two: 'theirs' }, list: [1, 2] }
  assert.deepEqual(keepMine(base, mine, theirs), { a: 'mine', b: 'theirs', sections: { one: 'mine', two: 'theirs' }, list: [1, 2] })
  assert.deepEqual(keepMine(base, base, theirs), theirs)
  assert.equal(keepMine(undefined, 'typed', ''), 'typed')
})
