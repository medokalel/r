import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInThisContext } from 'node:vm'
import ts from 'typescript'

// Two accounts use the same browser: the second must not see what the first left behind.
const memory = () => {
  const m = new Map()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }
}
globalThis.localStorage = memory()
globalThis.sessionStorage = memory()
const load = (file, deps) => {
  const js = ts.transpileModule(readFileSync(new URL(`../src/lib/${file}`, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const exports = {}
  runInThisContext(`(function (exports, require) {${js}\n})`)(exports, (id) => deps[id] ?? {})
  return exports
}
const auth = load('authStorage.ts', {})
const people = load('api/cabCompetenceApi.ts', { '@/lib/authStorage': auth, '@/lib/api/authorizedClient': { authorizedRequest: async () => ({}) } })
const signIn = (id) => auth.saveAuthSession({ token: id, user: { id } }, true)
const names = () => people.getStoredPersonnel().map((p) => p.name)

test('the people of one account are not shown to the next one', () => {
  localStorage.setItem('icasco_cab_competence_personnel_v1', JSON.stringify([{ id: 'x', name: 'From before' }]))
  signIn('first')
  assert.deepEqual(names(), [], 'the old copy every account shared is dropped')
  people.savePersonnelList([{ id: 'a', name: 'Sara' }])
  auth.clearAuthSession()
  signIn('second')
  assert.deepEqual(names(), [])
  signIn('first')
  assert.deepEqual(names(), ['Sara'])
})

test('what is kept in memory is forgotten when the account changes, not on every save', () => {
  let forgotten = 0
  auth.onAccountChange(() => forgotten++)
  signIn('first') // still the same person
  assert.equal(forgotten, 0)
  signIn('second')
  assert.equal(forgotten, 1)
  auth.clearAuthSession()
  assert.equal(forgotten, 2)
})
