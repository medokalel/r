import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

const source = readFileSync(new URL('../src/lib/auditChecklistForm.ts', import.meta.url), 'utf8')
const exports = {}
runInNewContext(
  ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText,
  { exports, Date }
)
const form = exports

// Results come from another realm; normalise before deep comparisons.
const plain = (value) => JSON.parse(JSON.stringify(value))

const item = (id, clause, extra = {}) => ({
  ...form.createBlankItem(),
  id,
  clause,
  title: `Title ${id}`,
  requirement: `Requirement ${id}`,
  ...extra,
})

const checklist = (id, standardCode, extra = {}) => ({
  id,
  source: 'cab',
  kind: 'CUSTOM',
  status: 'ACTIVE',
  isDefault: false,
  reviewStatus: null,
  reviewNote: null,
  standardCode,
  standardLabel: '',
  name: `Checklist ${id}`,
  nameAr: '',
  description: '',
  version: '1',
  items: [],
  ...extra,
})

test('filterChecklists hides archived unless asked and searches names and standards', () => {
  const list = [
    checklist('a', 'ISO_9001', { name: 'Quality', standardLabel: 'ISO 9001:2015' }),
    checklist('b', 'HALAL', { name: 'Halal scheme', nameAr: 'مخطط الحلال', status: 'ARCHIVED' }),
  ]
  assert.equal(form.filterChecklists(list, { search: '', includeArchived: false }).length, 1)
  assert.equal(form.filterChecklists(list, { search: '', includeArchived: true }).length, 2)
  assert.equal(form.filterChecklists(list, { search: 'iso 9001', includeArchived: false }).length, 1)
  assert.equal(form.filterChecklists(list, { search: 'الحلال', includeArchived: true })[0].id, 'b')
  assert.equal(form.filterChecklists(list, { search: 'nothing', includeArchived: true }).length, 0)
})

test('sortChecklists puts the default first, then sorts by name', () => {
  const sorted = form.sortChecklists([
    checklist('b', 'X', { name: 'B' }),
    checklist('c', 'X', { name: 'C', isDefault: true }),
    checklist('a', 'X', { name: 'A' }),
  ])
  assert.deepEqual(plain(sorted.map((entry) => entry.id)), ['c', 'a', 'b'])
})

test('clauses are grouped by their heading, annex clauses by their first two segments', () => {
  assert.equal(form.clauseGroup('4.4.1'), '4')
  assert.equal(form.clauseGroup('A.5.12'), 'A.5')
  assert.equal(form.clauseGroup('  '), '·')
  assert.equal(form.isAnnexGroup('A.5'), true)
  const groups = form.groupItemsByClause([item('1', '4.1'), item('2', '4.2'), item('3', '5.1'), item('4', '4.3')])
  assert.deepEqual(plain(groups.map((entry) => [entry.group, entry.items.length])), [['4', 2], ['5', 1], ['4', 1]])
})

test('filterItems matches clause, titles and requirements', () => {
  const items = [item('1', '4.1', { title: 'Context' }), item('2', '5.2', { titleAr: 'السياسة' })]
  assert.equal(form.filterItems(items, '').length, 2)
  assert.equal(form.filterItems(items, '5.2')[0].id, '2')
  assert.equal(form.filterItems(items, 'context')[0].id, '1')
  assert.equal(form.filterItems(items, 'السياسة')[0].id, '2')
})

test('moveItem swaps neighbours and ignores out-of-range moves', () => {
  const items = [item('1', '1'), item('2', '2'), item('3', '3')]
  assert.deepEqual(plain(form.moveItem(items, 1, -1).map((entry) => entry.id)), ['2', '1', '3'])
  assert.deepEqual(plain(form.moveItem(items, 1, 1).map((entry) => entry.id)), ['1', '3', '2'])
  assert.equal(form.moveItem(items, 0, -1), items)
  assert.equal(form.moveItem(items, 2, 1), items)
})

test('validateDraft reports every missing required field and clears when valid', () => {
  const bad = form.validateDraft({
    name: ' ',
    nameAr: '',
    standardCode: '',
    standardLabel: '',
    description: '',
    items: [{ ...form.createBlankItem(), id: 'x' }],
  })
  assert.deepEqual(plain(bad), {
    name: 'nameRequired',
    standardCode: 'standardCodeRequired',
    'items.x.clause': 'clauseRequired',
    'items.x.title': 'titleRequired',
    'items.x.requirement': 'requirementRequired',
  })
  assert.equal(form.firstInvalidItemId(bad), 'x')
  assert.equal(form.fieldIdForError('items.x.clause'), 'checklist-item-x-clause')
  assert.equal(form.fieldIdForError('standardCode'), 'checklist-standardCode')
  assert.equal(form.firstInvalidItemId({ name: 'nameRequired' }), null)

  const ok = form.validateDraft({
    name: 'A',
    nameAr: '',
    standardCode: 'A',
    standardLabel: '',
    description: '',
    items: [item('1', '4.1')],
  })
  assert.deepEqual(plain(ok), {})
})

test('standard codes are normalised and applyDraft trims text', () => {
  assert.equal(form.normalizeStandardCode('halal scheme-1'), 'HALAL_SCHEME-1')
  const base = checklist('a', 'OLD', { items: [item('1', '4.1')] })
  const saved = form.applyDraft(base, {
    name: '  New name ',
    nameAr: '',
    standardCode: 'new code',
    standardLabel: ' ISO ',
    description: ' d ',
    items: [item('1', ' 4.2 ', { title: ' T ' })],
  })
  assert.equal(saved.name, 'New name')
  assert.equal(saved.standardCode, 'NEW_CODE')
  assert.equal(saved.standardLabel, 'ISO')
  assert.equal(saved.items[0].clause, '4.2')
  assert.equal(saved.items[0].title, 'T')
})

test('pickLocalized and line helpers', () => {
  assert.equal(form.pickLocalized(true, 'en', 'ar'), 'ar')
  assert.equal(form.pickLocalized(true, 'en', ' '), 'en')
  assert.equal(form.pickLocalized(false, 'en', 'ar'), 'en')
  assert.deepEqual(plain(form.linesToList(' a \n\n b\n')), ['a', 'b'])
  assert.equal(form.listToLines(['a', 'b']), 'a\nb')
})
