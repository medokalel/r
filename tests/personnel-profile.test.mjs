// The form of a team member, run outside the browser: what it sends to the server, and what it does when that fails.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

const source = ts.transpileModule(readFileSync(new URL('../src/components/dashboard/cab/PersonnelProfileForm.tsx', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText

/** The form with a server that remembers its calls; `person` is the one being edited. */
function open(person, { photoFails = false } = {}) {
  const calls = []
  const saved = []
  const server = { photoFails }
  let hooks = []
  let at = 0
  const jsx = (type, props) => ({ type, props })
  const t = (key) => key
  const answer = (name, result) => async (...args) => { calls.push([name, ...args]); return result(...args) }
  const employee = { id: 'employee-1', status: 'INACTIVE', schemes: ['ISO 9001'], employeeCode: 'PER-0001' }
  const modules = {
    'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'Fragment' },
    react: {
      useState: (first) => { const i = at++; if (!(i in hooks)) hooks[i] = typeof first === 'function' ? first() : first; return [hooks[i], (v) => { hooks[i] = typeof v === 'function' ? v(hooks[i]) : v }] },
      useRef: (first) => (hooks[at] ??= { current: first }, hooks[at++]),
      useEffect: (run, deps) => { const i = at++; if (!hooks[i] || deps.some((d, n) => d !== hooks[i][n])) { hooks[i] = deps; queueMicrotask(run) } },
      useCallback: (fn) => fn,
      useMemo: (make) => make(),
    },
    'react-i18next': { useTranslation: () => ({ t, i18n: { language: 'en', dir: () => 'ltr' } }) },
    'libphonenumber-js': { getCountryCallingCode: () => '20' },
    useIpLocation: { useIpLocation: () => null },
    countries: { getCountryOptions: () => [] },
    validators: { isValidPhoneNumber: () => true },
    publicAssetUrl: { resolvePublicAssetUrl: (url) => url },
    fileUpload: { fileUploadLimits: () => ({}), fileUploadRejection: () => null },
    useUploadState: { useUploadRejectionMessage: () => String },
    cabSetupApi: { CAB_ACTIVITY_OPTIONS: [], getSchemeOptions: () => [{ label: 'ISO 9001' }, { label: 'ISO 27001' }] },
    applicationDraftApi: { STANDARD_SCHEMA_OPTIONS: [] },
    constants: { SECTOR_OPTIONS: [] },
    cabApi: { getCabProfile: async () => ({ cab: { schemes: [{ schemeName: 'ISO 9001' }] } }) },
    client: { ApiError: class extends Error {} },
    errorMessages: { getUserErrorMessage: (error) => error.message },
    toast: { toast: { warning() {}, success() {}, error() {} } },
    access: { roleNames: () => '' },
    store: { useHasModule: () => () => true, useMay: () => () => true },
    timeZone: { isoToday: () => '2026-12-30' },
    personnelFormHelpers: { DEFAULT_QUAL_CATEGORIES: [], includeSavedOptions: (options) => options, parsePersonPhone: () => ({ countryCode: 'EG', phone: '' }), mapBackendQualificationToFile: (doc) => ({ name: doc.originalName, url: doc.fileUrl }) },
    cabEmployeesApi: {
      CAB_PROFESSIONAL_ROLES: [{ value: 'AUDITOR', label: 'Auditor' }], toBackendRole: () => 'AUDITOR', cleanIafCodes: (codes) => codes, signInRoles: () => [],
      createCabEmployee: answer('create', () => ({ employee })),
      updateCabEmployee: answer('update', () => ({ employee })),
      updateCabEmployeeStatus: answer('activate', () => ({ employee: { ...employee, status: 'ACTIVE' } })),
      uploadCabEmployeeImage: answer('photo', () => { if (server.photoFails) throw new Error('Upload unavailable'); return { employee: { ...employee, imageUrl: '/uploads/photo.png' } } }),
      getCabEmployeeDetail: answer('read', () => ({ employee: { ...employee, qualifications: [{ id: 'doc-1', originalName: 'certificate.pdf', fileUrl: '/uploads/certificate.pdf' }], impartialityDeclarations: [], declaredRelationships: [], availabilityPeriods: [] } })),
    },
  }
  const exports = {}
  // a component that is not listed above is drawn by its name only
  runInNewContext(source, {
    exports, Intl, localStorage: { removeItem() {} },
    FileReader: class { readAsDataURL() { this.result = 'data:image/png;base64,test'; this.onload() } },
    require: (name) => modules[name] ?? modules[name.split('/').at(-1)] ?? new Proxy({}, { get: (_, part) => part }),
  })
  const draw = () => { at = 0; return exports.PersonnelProfileForm({ person, onCancel() {}, onSaved: (value) => saved.push(value) }) }
  const nodes = (node) => (!node || typeof node !== 'object' ? [] : [node, ...[node.props?.children].flat(Infinity).flatMap(nodes)])
  const part = (type) => nodes(draw()).find((node) => node.type === type).props
  const settle = async () => { draw(); for (let i = 0; i < 10; i++) await new Promise((done) => setImmediate(done)); draw() }
  return {
    calls, saved, server, part, settle,
    fill: (values) => part('PersonnelPersonalDetailsSection').onChangeForm((form) => ({ ...form, ...values })),
    submit: () => draw().props.onSubmit({ preventDefault() {} }),
    names: () => calls.map(([name]) => name),
    shows: (text) => nodes(draw()).some((node) => JSON.stringify(node.props ?? {}).includes(text)),
  }
}

test('a new person is created with what was typed; wrong dates and a missing name stay on the page', async () => {
  const page = open()
  await page.settle()
  await page.submit()
  assert.ok(page.shows('nameRequired'))
  page.fill({ name: ' New Member ', email: 'member@example.com', phone: '1001234567', schemes: ['ISO 9001'], iafCodes: ['IAF_01'], currentlyWorksHere: false, employmentStartDate: '2026-10-01', employmentEndDate: '2026-09-01' })
  await page.submit()
  assert.ok(page.shows('dateError'))
  assert.deepEqual(page.calls, [])
  page.fill({ employmentEndDate: '2026-11-01' })
  await page.submit()
  assert.deepEqual(page.names(), ['create', 'activate'])
  const sent = page.calls[0][1]
  assert.equal(sent.fullName, 'New Member')
  assert.equal(sent.phone, '1001234567')
  assert.equal(sent.employmentStartDate, '2026-10-01')
  assert.equal(sent.employmentEndDate, '2026-11-01')
  assert.equal(sent.iafCodes[0], 'IAF_01')
  assert.equal(page.saved[0].id, 'employee-1')
  assert.equal(page.saved[0].status, 'Authorized')
})

test('every standard can be chosen, and one the company profile does not have is refused with its name', async () => {
  const page = open()
  await page.settle()
  assert.deepEqual([...page.part('PersonnelCompetenceSection').schemeOptions].map((o) => o.value).slice(0, 2), ['ISO 9001', 'ISO 27001'])
  page.fill({ name: 'Test', email: 'test@example.com', schemes: ['ISO 27001'] })
  await page.submit()
  assert.deepEqual(page.calls, [])
  assert.ok(page.shows('assigning them: ISO 27001'))
})

test('a photo that fails to upload can be sent again without creating the person twice', async () => {
  const page = open(undefined, { photoFails: true })
  await page.settle()
  page.fill({ name: 'Test', email: 'test@example.com' })
  page.part('PersonnelPersonalDetailsSection').onUploadImage({ target: { files: [{ name: 'photo.png' }], value: '' } })
  await page.submit()
  assert.equal(page.saved.length, 0)
  assert.ok(page.shows('saveError'))
  page.server.photoFails = false
  await page.submit()
  assert.equal(page.names().filter((name) => name === 'create').length, 1)
  assert.equal(page.names().filter((name) => name === 'photo').length, 2)
  assert.equal(page.saved[0].avatarUrl, '/uploads/photo.png')
})

test('editing changes the same person, shows their documents and keeps their evaluation', async () => {
  const evaluation = { comments: 'Keep this evaluation' }
  const page = open({ id: 'employee-1', name: 'Member', email: 'member@example.com', role: 'Auditor', employmentStartDate: '2026-10-01', evaluation })
  await page.settle()
  assert.equal(page.part('PersonnelCompetenceSection').uncategorizedFiles[0].url, '/uploads/certificate.pdf')
  page.fill({ name: 'Updated Member' })
  await page.submit()
  assert.deepEqual(page.names(), ['read', 'update'])
  assert.equal(page.calls[1][1], 'employee-1')
  assert.equal(page.calls[1][2].fullName, 'Updated Member')
  assert.equal(page.saved[0].evaluation, evaluation)
})
