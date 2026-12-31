// Run: node --test tests/application-field-rules.test.mjs
//
// Finding 6: the asterisk on a field and the check that lets a step be
// completed must come from one list. These tests pin three things:
//   1. every field the gate looks at is wired into its step component, so it
//      carries the star the gate implies;
//   2. no step component marks a field required on its own, so nothing can
//      block a step without a star and no star can exist without a gate;
//   3. a question is only required when it is asked, and every required field
//      can be named and opened from the message that says it is missing.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

function transpile(path) {
  return ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
}

function run(path, requires = {}) {
  const exports = {}
  runInNewContext(transpile(path), {
    exports, Date, JSON, Promise, Number, String, Math, RegExp, Set, Map, Array, Object, Boolean,
    require: (name) => requires[name] ?? {},
  })
  return exports
}

const fileUpload = run('../src/lib/fileUpload.ts')
const documentSlots = run('../src/lib/documentSlots.ts')
const types = run('../src/components/dashboard/entityData/applicationTypes.ts', {
  '@/lib/fileUpload': fileUpload,
  '@/lib/documentSlots': documentSlots,
})
const rules = run('../src/components/dashboard/entityData/applicationFieldRules.ts', {
  '@/components/dashboard/entityData/applicationTypes': types,
})

const STEP_FILES = {
  legalIdentity: 'LegalIdentityStep.tsx',
  scopeOfActivity: 'ScopeOfActivityStep.tsx',
  consultingReadiness: 'ConsultingReadinessStep.tsx',
  legalDeclarations: 'LegalDeclarationsStep.tsx',
}

function stepSource(section) {
  return readFileSync(
    new URL(`../src/components/dashboard/entityData/${STEP_FILES[section]}`, import.meta.url),
    'utf8',
  )
}

// The acknowledgement checkbox is a bare <Checkbox> inside a <label>, not a
// FormField, so its star is a <RequiredMark /> written by hand. It is the only
// rule field that cannot carry an isFieldRequired wiring.
const MANUAL_MARKERS = { legalDeclarations: ['agreed'] }

const branch = (overrides = {}) => ({
  ...types.createEmptyBranch(1),
  branchName: 'Main',
  address: '1 Street',
  employees: '20',
  employeesInScope: '5',
  shifts: '2',
  phase1ExpectedDate: new Date('2026-06-01'),
  integratedSystem: 'yes',
  centralManagement: 'no',
  activities: 'Packing',
  products: 'Bags',
  technicalCommunication: 'yes',
  ...overrides,
})

function completeForm(overrides = {}) {
  return {
    ...types.EMPTY_APPLICATION_FORM,
    selectedStandards: ['iso9001'],
    organizationName: 'Acme',
    headOfficeAddress: '1 Head Office St',
    auditSiteAddress: '1 Audit Site St',
    commercialRegisterNumber: '12345',
    allProductionLinesIncluded: 'yes',
    email: 'mohamed@example.com',
    mobileNumber: '1001234567',
    organizationNature: 'private',
    country: 'EG',
    city: 'Tanta',
    representativeName: 'Mohamed',
    jobTitle: 'Manager',
    mainActivity: 'Manufacturing',
    fieldOfWork: 'Manufacturing',
    economicFields: ['food'],
    productsServices: 'Bags',
    annualCapacity: '1000',
    technicalSpecifications: 'Specs',
    hasBranches: 'yes',
    branches: [branch()],
    usedConsultant: 'no',
    systemLanguages: ['ar'],
    easyAccess: 'yes',
    safetyProcedures: 'yes',
    usesSubcontractors: 'no',
    designActivity: 'yes',
    signatoryName: 'Mohamed',
    signatorySignature: 'typed:Mohamed',
    declarationDate: new Date('2026-01-01'),
    certificateNameAr: 'اسم',
    certificateNameEn: 'Name',
    certificateAddressAr: 'عنوان',
    certificateAddressEn: 'Address',
    certificateScopeAr: 'نطاق',
    certificateScopeEn: 'Scope',
    agreed: true,
    ...overrides,
  }
}

// ---------------------------------------------------------------- one source

test('every field the gate looks at is wired into its step, so it carries the star', () => {
  const unwired = []
  for (const [section, sectionRules] of Object.entries(rules.FIELD_RULES)) {
    const source = stepSource(section)
    for (const rule of sectionRules) {
      const manual = (MANUAL_MARKERS[section] ?? []).includes(rule.field)
      if (manual) continue
      if (!source.includes(`isFieldRequired('${section}', '${rule.field}'`)) {
        unwired.push(`${section}.${rule.field}`)
      }
    }
  }
  assert.deepEqual(unwired, [], `fields the gate checks but the UI does not mark: ${unwired.join(', ')}`)
})

test('the one hand-written star is the acknowledgement, and it is a required field', () => {
  const source = stepSource('legalDeclarations')
  assert.ok(source.includes('checked={form.agreed}'), 'the acknowledgement checkbox is still there')
  assert.ok(
    rules.FIELD_RULES.legalDeclarations.some((rule) => rule.field === 'agreed'),
    'the acknowledgement is in the rule list, so its star matches the gate',
  )
  // RequiredMark appears on the acknowledgement and on the signature pad label,
  // nowhere else: two hand-written stars, both for required fields.
  assert.equal((source.match(/<RequiredMark \/>/g) ?? []).length, 2)
})

test('no step marks a field required on its own any more', () => {
  const offenders = []
  for (const section of Object.keys(STEP_FILES)) {
    for (const line of stepSource(section).split('\n')) {
      if (!line.includes('required=')) continue
      if (line.includes('isFieldRequired(')) continue
      offenders.push(`${STEP_FILES[section]}: ${line.trim()}`)
    }
  }
  assert.deepEqual(offenders, [], `required props that bypass the rule list: ${offenders.join(' | ')}`)
})

test('a star shows exactly when the rule says the field is required', () => {
  const form = completeForm({ allProductionLinesIncluded: 'no', hasBranches: 'no' })
  assert.equal(rules.isFieldRequired('legalIdentity', 'excludedReason', form), true)
  assert.equal(rules.isFieldRequired('scopeOfActivity', 'shifts', form), false)
  assert.equal(rules.isFieldRequired('scopeOfActivity', 'employeesInScope', form), true)
  // Unknown fields never silently claim to be required.
  assert.equal(rules.isFieldRequired('legalIdentity', 'website', form), false)
})

// ------------------------------------------------- the fields he named by name

test('branch employees in scope is required and named when empty', () => {
  const form = completeForm({ branches: [branch({ employeesInScope: '' })] })
  assert.equal(rules.isFieldRequired('scopeOfActivity', 'employeesInScope', form), true)
  assert.equal(rules.missingFields('scopeOfActivity', form).join(','), 'employeesInScope')
  assert.equal(rules.isFieldSectionComplete('scopeOfActivity', form), false)
})

test('branches with no row are named and the branch control carries the star', () => {
  // Answering Yes with no branch row used to leave every branch rule failing with
  // nothing marked and a disabled Next button. The row list is now required itself.
  const form = completeForm({ hasBranches: 'yes', branches: [] })
  assert.equal(rules.isFieldRequired('scopeOfActivity', 'branches', form), true)
  assert.equal(rules.missingFields('scopeOfActivity', form).includes('branches'), true)
  assert.equal(rules.isFieldSectionComplete('scopeOfActivity', form), false)
  // One row is enough for the branch rules, and the row list no longer blocks.
  const seeded = completeForm({ hasBranches: 'yes', branches: [branch()] })
  assert.equal(rules.missingFields('scopeOfActivity', seeded).includes('branches'), false)
  assert.equal(rules.isFieldSectionComplete('scopeOfActivity', seeded), true)
})

test('choosing branches starts the form with one empty row', () => {
  const source = stepSource('scopeOfActivity')
  assert.equal(source.includes("if (value === 'yes' && form.branches.length === 0) update('branches', [createEmptyBranch(1)])"), true)
})

test('every certificate name and address pair is required and named when empty', () => {
  for (const field of [
    'certificateNameAr',
    'certificateNameEn',
    'certificateAddressAr',
    'certificateAddressEn',
    'certificateScopeAr',
    'certificateScopeEn',
  ]) {
    const form = completeForm({ [field]: '  ' })
    assert.equal(rules.missingFields('legalDeclarations', form).join(','), field)
    assert.equal(rules.isFieldRequired('legalDeclarations', field, form), true)
  }
})

// ------------------------------------------- asked only when the answer matters

test('the design question belongs to ISO 9001 and ISO 13485 only', () => {
  const form = completeForm({ selectedStandards: ['iso14001'], designActivity: '' })
  assert.equal(rules.missingFields('consultingReadiness', form).join(','), '')
  assert.equal(rules.missingFields('consultingReadiness', { ...form, selectedStandards: ['iso14001', 'iso9001'] }).join(','), 'designActivity')
  assert.equal(rules.missingFields('consultingReadiness', completeForm({ designActivity: 'no', designException: '' })).join(','), 'designException')
  assert.ok(stepSource('consultingReadiness').includes('{asksDesign(form) && ('))
})

test('the consultant questions are only asked when a consultant was used', () => {
  assert.equal(rules.missingFields('consultingReadiness', completeForm({ usedConsultant: 'no' })).join(','), '')
  const used = completeForm({ usedConsultant: 'yes', consultantName: '', consultantCvAttached: '', consultancyMonths: '' })
  assert.equal(rules.missingFields('consultingReadiness', used).join(','), 'consultantName,consultantCvAttached,consultancyMonths')
})

test('the answers the server insists on at submit are required on the form', () => {
  const blank = { email: '', mobileNumber: '', organizationNature: '' }
  assert.equal(rules.missingFields('legalIdentity', completeForm(blank)).sort().join(','), 'email,mobileNumber,organizationNature')
  const readiness = { usedConsultant: '', systemLanguages: [], easyAccess: '', safetyProcedures: '', usesSubcontractors: '' }
  assert.equal(
    rules.missingFields('consultingReadiness', completeForm(readiness)).join(','),
    'usedConsultant,systemLanguages,easyAccess,safetyProcedures,usesSubcontractors',
  )
})

// ------------------------------------------------- one message, one link per field

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const locales = ['en', 'ar'].map((lang) => JSON.parse(read(`../src/i18n/locales/${lang}.json`)))
const lookup = (locale, key) => key.split('.').reduce((node, part) => node?.[part], locale)
const toasts = []
const errors = run('../src/components/dashboard/entityData/applicationFieldErrors.ts', {
  '@/components/dashboard/entityData/applicationFieldRules': rules,
  '@/components/dashboard/EntityDataNav': {
    subSections: ['legalIdentity', 'scopeOfActivity', 'consultingReadiness', 'specificationQuestions', 'legalDeclarations'],
  },
  '@/lib/toast': { toast: { error: (message, options) => toasts.push(options) } },
})

test('every required field has a name in both languages, so no message shows a raw key', () => {
  const unnamed = []
  for (const locale of locales) {
    for (const key of Object.values(errors.FIELD_LABELS)) if (typeof lookup(locale, key) !== 'string') unnamed.push(key)
    for (const [section, sectionRules] of Object.entries(rules.FIELD_RULES)) {
      for (const { field } of sectionRules) {
        const [item] = errors.listMissingAnswers(types.EMPTY_APPLICATION_FORM, (key) => key, [section]).filter((entry) => entry.field === field)
        if (item && typeof lookup(locale, item.label) !== 'string') unnamed.push(`${section}.${field}`)
      }
    }
  }
  assert.deepEqual([...new Set(unnamed)], [])
})

test('a complete form has nothing missing; an empty one names each field with its step', () => {
  assert.equal(errors.listMissingAnswers(completeForm({ selectedStandards: ['iso50001x'] }), (key) => key).length, 0)
  const missing = errors.listMissingAnswers(completeForm({ email: '', easyAccess: '' }), (key) => key, ['legalIdentity', 'consultingReadiness'])
  assert.equal(missing.map((item) => `${item.section}.${item.field}`).join(','), 'legalIdentity.email,consultingReadiness.easyAccess')
  errors.showMissingAnswers(missing, (key) => key, () => undefined)
  assert.equal(toasts.at(-1).fields.length, 2)
})

test('a standard written under "Other" is enough, is sent to the server and comes back', () => {
  const form = completeForm({ selectedStandards: [], otherStandardSelected: true, otherStandard: 'FSSC 22000', economicFields: ['IAF_03'] })
  assert.equal(rules.missingFields('legalIdentity', form).join(','), '')
  assert.equal(rules.missingFields('legalIdentity', { ...form, otherStandard: '' }).join(','), 'otherStandard')
  assert.equal(rules.missingFields('legalIdentity', { ...form, otherStandardSelected: false }).join(','), 'selectedStandards')

  const mappers = run('../src/components/dashboard/entityData/applicationMappers.ts', {
    'libphonenumber-js': { parsePhoneNumberFromString: () => undefined },
    '@/lib/api/authApi': { formatPhoneNumber: () => '' },
    '@/lib/timeZone': { isoDay: () => '2026-12-31' },
    '@/lib/documentSlots': documentSlots,
    '@/components/dashboard/entityData/applicationFieldRules': rules,
    '@/components/dashboard/entityData/specQuestionOptions': run('../src/components/dashboard/entityData/specQuestionOptions.ts'),
    '@/components/dashboard/entityData/applicationTypes': types,
    '@/components/dashboard/entityData/fieldTypes': run('../src/components/dashboard/entityData/fieldTypes.ts'),
  })
  const [certificate] = mappers.payloadFromForm(form, (key) => key).certificates
  assert.equal(certificate.certificateCode, 'FSSC 22000')
  assert.equal(certificate.sectors[0].iafCodes[0].code, '03')
  const back = mappers.formValuesFromApplication({ certificates: [certificate] })
  assert.equal(back.otherStandardSelected, true)
  assert.equal(back.otherStandard, 'FSSC 22000')
})
