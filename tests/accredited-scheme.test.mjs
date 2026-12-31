// Run: node --test tests/accredited-scheme.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

const lib = {}
runInNewContext(
  ts.transpileModule(readFileSync(new URL('../src/lib/accreditedScheme.ts', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText,
  { exports: lib },
)

const cab = (status = 'ACTIVE') => ({
  schemes: [
    { schemeName: 'ISO 9001 — QMS', accreditationRecordId: 'a1' },
    { schemeName: 'ISO 14001 — EMS', accreditationRecordId: null },
  ],
  accreditations: [{ id: 'a1', accreditationStandard: 'ISO/IEC 17021-1', status }],
})

test('the accreditation mark follows the accreditation record of the scheme', () => {
  for (const standard of ['ISO 9001', 'ISO 9001:2015', 'ISO 9001:2015 — Quality Management']) {
    assert.equal(lib.isAccreditedForStandards(cab(), standard), true, standard)
  }
  assert.equal(lib.isAccreditedForStandards(cab(), 'ISO 14001'), false) // offered, not accredited
  assert.equal(lib.isAccreditedForStandards(cab(), 'ISO 45001'), false) // not offered
  assert.equal(lib.isAccreditedForStandards(cab(), 'ISO 9001, ISO 14001'), false) // every standard counts
  assert.equal(lib.isAccreditedForStandards(cab(), ''), false)
  assert.ok(lib.isScheme('ISO 27001 — ISMS', 'ISO/IEC 27001') && lib.isScheme('ISO/IEC 27001', 'ISO 27001:2022'))
  assert.ok(lib.isScheme('FSSC 22000 — Food Safety', 'FSSC 22000 Version 6') && !lib.isScheme('ISO 22000 — FSMS', 'FSSC 22000 Version 6'))
  assert.equal(lib.isAccreditedForStandards(cab('APPLICANT'), 'ISO 9001'), false)
})
