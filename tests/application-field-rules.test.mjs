// Run: node --test tests/application-field-rules.test.mjs
//
// Finding 6: the asterisk on a field and the check that lets a step be
// completed must come from one list. These tests pin three things:
//   1. every field the gate looks at is wired into its step component, so it
//      carries the star the gate implies;
//   2. no step component marks a field required on its own, so nothing can
//      block a step without a star and no star can exist without a gate;
//   3. the new rules accept and refuse exactly the forms the old validator did.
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
const validation = run('../src/components/dashboard/entityData/applicationValidation.ts', {
  '@/components/dashboard/entityData/applicationFieldRules': rules,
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
    selectedStandards: ['ISO_9001'],
    organizationName: 'Acme',
    headOfficeAddress: '1 Head Office St',
    auditSiteAddress: '1 Audit Site St',
    commercialRegisterNumber: '12345',
    allProductionLinesIncluded: 'yes',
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
    designActivity: 'yes',
    signatoryName: 'Mohamed',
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

// ----------------------------------------------------- parity with the old gate

const filled = (value) => String(value ?? '').trim().length > 0

// The validator as it stood before this change, kept verbatim in behaviour so
// the two can be compared form by form.
function oldIsSectionComplete(section, form) {
  if (section === 'legalIdentity') {
    return (
      form.selectedStandards.length > 0 &&
      (!form.otherStandardSelected || filled(form.otherStandard)) &&
      filled(form.organizationName) &&
      filled(form.headOfficeAddress) &&
      filled(form.auditSiteAddress) &&
      filled(form.commercialRegisterNumber) &&
      form.allProductionLinesIncluded !== '' &&
      (form.allProductionLinesIncluded !== 'no' || filled(form.excludedReason)) &&
      form.country !== null &&
      filled(form.city) &&
      filled(form.representativeName) &&
      filled(form.jobTitle) &&
      filled(form.mainActivity)
    )
  }
  if (section === 'scopeOfActivity') {
    const operationalComplete =
      filled(form.fieldOfWork) &&
      form.economicFields.length > 0 &&
      filled(form.productsServices) &&
      filled(form.annualCapacity) &&
      filled(form.technicalSpecifications) &&
      form.hasBranches !== ''
    if (form.hasBranches === 'no') {
      const solo = form.branches[0]
      return operationalComplete && Boolean(solo) && filled(solo.employees) && Number(solo.employeesInScope) >= 1
    }
    return (
      operationalComplete &&
      form.branches.every(
        (b) =>
          filled(b.employees) &&
          filled(b.employeesInScope) &&
          filled(b.shifts) &&
          b.phase1ExpectedDate !== undefined &&
          (filled(b.branchName) || Boolean(b.sourceBranchId)) &&
          filled(b.address) &&
          b.integratedSystem !== '' &&
          b.centralManagement !== '' &&
          filled(b.activities) &&
          filled(b.products) &&
          filled(b.technicalCommunication),
      )
    )
  }
  if (section === 'consultingReadiness') {
    return (
      (form.usedConsultant !== 'yes' || filled(form.consultantName)) &&
      form.designActivity !== '' &&
      (form.designActivity !== 'no' || filled(form.designException))
    )
  }
  if (section === 'legalDeclarations') {
    return (
      filled(form.signatoryName) &&
      form.declarationDate !== undefined &&
      filled(form.certificateNameAr) &&
      filled(form.certificateNameEn) &&
      filled(form.certificateAddressAr) &&
      filled(form.certificateAddressEn) &&
      filled(form.certificateScopeAr) &&
      filled(form.certificateScopeEn) &&
      form.agreed
    )
  }
  return true
}

test('the new gate accepts and refuses the same forms as the old one', () => {
  const cases = []
  const base = completeForm()
  cases.push(['complete form', base])
  for (const field of Object.keys(base)) {
    if (field === 'branches' || field === 'specAnswers' || field === 'selectedSectors') continue
    const value = base[field]
    // Blank each field the way the form actually represents "not answered":
    // lists empty, dates undefined, country null, everything else an empty string.
    const blank = field === 'country' ? null : Array.isArray(value)
      ? []
      : value instanceof Date
        ? undefined
        : typeof value === 'boolean'
          ? false
          : typeof value === 'number'
            ? null
            : ''
    cases.push([`${field} blank`, { ...base, [field]: blank }])
  }
  // Branch permutations, including the one that has to keep passing without branches.
  cases.push(['branch without name but picked from the org list', { ...base, branches: [branch({ branchName: '', sourceBranchId: 'org-1' })] }])
  cases.push(['branch with neither name nor source', { ...base, branches: [branch({ branchName: '', sourceBranchId: undefined })] }])
  cases.push(['two branches, second incomplete', { ...base, branches: [branch(), branch({ localId: 2, address: '' })] }])
  cases.push(['no branches, solo employee in scope', { ...base, hasBranches: 'no', branches: [branch({ employeesInScope: '3' })] }])
  cases.push(['no branches, zero in scope', { ...base, hasBranches: 'no', branches: [branch({ employeesInScope: '0' })] }])
  cases.push(['no branches, no branch row', { ...base, hasBranches: 'no', branches: [] }])
  cases.push(['no branches, other branch fields empty', { ...base, hasBranches: 'no', branches: [branch({ shifts: '', address: '', activities: '' })] }])
  cases.push(['consultant used without a name', { ...base, usedConsultant: 'yes', consultantName: '' }])
  cases.push(['design activity no without an exception', { ...base, designActivity: 'no', designException: '' }])

  const mismatches = []
  for (const section of Object.keys(rules.FIELD_RULES)) {
    for (const [label, form] of cases) {
      const expected = oldIsSectionComplete(section, form)
      const actual = validation.isSectionComplete(section, form)
      if (expected !== actual) mismatches.push(`${section} / ${label}: old=${expected} new=${actual}`)
    }
  }
  assert.deepEqual(mismatches, [], mismatches.join('\n'))
})

test('sections without a field list are still not blocked by this module', () => {
  const form = types.EMPTY_APPLICATION_FORM
  assert.equal(validation.isSectionComplete('documents', form), true)
  assert.equal(validation.isSectionComplete('specificationQuestions', form), true)
})
