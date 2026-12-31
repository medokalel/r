// Run: node --test tests/scope-code-lists.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

const load = (path, deps = {}) => {
  const exports = {}
  const code = ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
  runInNewContext(code, { exports, require: (name) => deps[name] ?? {} })
  return exports
}
const food = load('../src/lib/foodSafetyCategories.ts')
const lib = load('../src/lib/scopeCodeLists.ts', { '@/lib/foodSafetyCategories': food })
const codes = (system) => lib.scopeCodeList(system, 'en').options.map((option) => option.value)

test('each scheme gets its own code list', () => {
  const names = ['ISO 9001 — QMS', 'ISO 14001 — EMS', 'ISO 45001 — OH&S', 'ISO 22000 — FSMS', 'FSSC 22000 Version 6', 'ISO 50001 — EnMS', 'ISO 13485 — Medical devices QMS', 'ISO/IEC 27001', 'ISO 22301 — BCMS', 'SASO Quality Mark']
  assert.deepEqual(names.map(lib.scopeCodeSystem), ['IAF', 'IAF', 'IAF', 'FOOD', 'FOOD', 'ENMS', 'MD9', 'NONE', 'NONE', 'IAF'])
})

test('only the lowest level can be saved, and every option of a category names a real one', () => {
  assert.equal(codes('FOOD').join(), 'AI,AII,BI,BII,BIII,C0,CI,CII,CIII,CIV,DI,DII,E,FI,FII,GI,GII,H,I,J,K')
  assert.equal(codes('ENMS').join(), '01,02,03,04,05,06,07,08')
  assert.equal(codes('MD9').length, 44)
  for (const system of ['FOOD', 'ENMS', 'MD9']) for (const language of ['en', 'ar']) {
    const { options, groups } = lib.scopeCodeList(system, language)
    assert.equal(new Set(options.map((option) => option.value)).size, options.length)
    assert.ok(options.every((option) => !option.group || groups.some((group) => group.value === option.group)))
    assert.ok([...options, ...groups].every((row) => !/undefined/.test(row.label) && (language === 'en' || /[\u0600-\u06FF]/.test(row.label))))
  }
})
