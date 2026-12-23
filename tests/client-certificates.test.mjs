// Run: node --test tests/client-certificates.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const compile = (code) =>
  ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText

const matchesSearch = (values, query) => {
  const q = query.trim().toLowerCase()
  return !q || values.some((v) => String(v ?? '').toLowerCase().includes(q))
}
const lib = {}
runInNewContext(compile(read('src/lib/clientCertificates.ts')), {
  exports: lib,
  require: (d) => (d === '@/lib/tableTools' ? { matchesSearch } : {}),
})

class ApiError extends Error { constructor(message, status) { super(message); this.status = status } }
const state = { session: null, feed: [], failWith: null }
const api = {}
runInNewContext(compile(read('src/lib/api/clientCertificatesApi.ts')), {
  exports: api,
  Promise,
  require: (d) => {
    if (d === '@/lib/authStorage') return { getAuthSession: () => state.session }
    if (d === '@/lib/clientCertificates') return lib
    if (d === '@/lib/api/client') return { ApiError }
    if (d === '@/lib/api/authorizedClient') {
      return { authorizedRequest: (path) => (state.failWith ? Promise.reject(new ApiError('x', state.failWith)) : Promise.resolve(path === '/client/certificates' ? state.feed : { item: state.feed.find((i) => path.endsWith(i.id)), document: { certificateNumber: 'X' } })) }
    }
    // The preview flag off: the feed stays empty and the demo module must never be read.
    if (d === '@/lib/api/clientCertificatesPreviewMock') {
      return {
        USE_CLIENT_CERTIFICATES_PREVIEW: false,
        buildPreviewClientCertificates: () => Promise.reject(new Error('preview rows loaded with the flag off')),
        buildPreviewClientCertificateDocument: () =>
          Promise.reject(new Error('preview document loaded with the flag off')),
      }
    }
    return {}
  },
})

const cert = (n, over = {}) => ({
  id: `cert-${n}`,
  certificateNumber: `CERT-${String(n).padStart(4, '0')}`,
  clientId: 'CL-0001',
  clientName: 'Al Noor Food Industries',
  standard: 'ISO 9001',
  scope: `Scope ${n}`,
  status: 'ISSUED',
  countryCode: 'SA',
  issuedAt: '2025-04-15T10:24:00Z',
  validUntil: '2028-04-13T00:00:00Z',
  ...over,
})

test('a certificate opens by id or by number, and only from the client\'s own list', () => {
  const items = [cert(1), cert(2)]
  assert.equal(lib.findClientCertificate(items, 'cert-1').certificateNumber, 'CERT-0001')
  assert.equal(lib.findClientCertificate(items, 'CERT-0002').id, 'cert-2')
  assert.equal(lib.findClientCertificate(items, '  cert-0002  ').id, 'cert-2')
  assert.equal(lib.findClientCertificate(items, 'cert-9'), null)
  assert.equal(lib.findClientCertificate(items, ''), null)
  assert.equal(lib.findClientCertificate([], 'cert-1'), null)
})

test('certificates are scoped to the signed-in client by organization id or name', () => {
  const items = [cert(1), cert(2, { clientId: 'CL-0002', clientName: 'Other Co' }), cert(3, { clientId: 'x', clientName: ' al noor food industries ' })]
  const mine = lib.scopeCertificatesToClient(items, { id: 'CL-0001', name: 'Al Noor Food Industries' })
  assert.deepEqual(Array.from(mine, (i) => i.certificateNumber), ['CERT-0001', 'CERT-0003'])
  assert.deepEqual(
    Array.from(lib.scopeCertificatesToClient(items, { id: 'CL-0002', name: 'Other Co' }), (i) => i.certificateNumber),
    ['CERT-0002'],
  )
  assert.equal(lib.scopeCertificatesToClient(items, null).length, 0)
  assert.equal(lib.scopeCertificatesToClient(items, {}).length, 0)
})

test('with the preview flag off the feed comes from the backend, never demo rows, and drafts are dropped', async () => {
  state.feed = [cert(1), cert(2, { status: 'DRAFT' })]
  assert.deepEqual(Array.from(await api.listClientCertificates(), (i) => i.certificateNumber), ['CERT-0001'])
  state.feed = []
  assert.equal((await api.listClientCertificates()).length, 0)
  // One opens through its own endpoint; the server answers 404 for another client's record.
  state.feed = [cert(1)]
  assert.equal((await api.getClientCertificate('cert-1')).item.certificateNumber, 'CERT-0001')
  state.failWith = 404
  assert.equal(await api.getClientCertificate('cert-9'), null)
  state.failWith = null
})

test('draft certificates never reach the client view', () => {
  const items = [cert(1), cert(2, { status: 'DRAFT' }), cert(3, { status: 'SUPERSEDED' })]
  assert.deepEqual(Array.from(lib.clientVisibleCertificates(items), (i) => i.certificateNumber), ['CERT-0001', 'CERT-0003'])
})

test('search matches number, standard, scope and the localized status label', () => {
  const item = cert(1, { standard: 'ISO 22000', scope: 'Food packaging' })
  for (const q of ['cert-0001', '22000', 'packaging', 'issued']) {
    assert.ok(lib.certificateMatchesSearch(item, q, 'Issued'), q)
  }
  assert.ok(!lib.certificateMatchesSearch(item, 'withdrawn', 'Issued'))
  assert.ok(lib.certificateMatchesSearch(item, '', 'Issued'))
})

test('superseded keeps a client-local label key and every status has a badge style', () => {
  assert.equal(lib.clientCertificateStatusLabelKey('SUPERSEDED'), 'clientCertificates.status.superseded')
  assert.equal(lib.clientCertificateStatusLabelKey('ISSUED'), 'cab.certificateRegister.status.issued')
  assert.equal(lib.clientCertificateStatusLabelKey('WITHDRAWN'), 'cab.certificateRegister.status.withdrawn')
  for (const status of ['DRAFT', 'ISSUED', 'SUSPENDED', 'WITHDRAWN', 'SUPERSEDED']) {
    assert.ok(lib.CLIENT_CERTIFICATE_STATUS_STYLES[status], status)
  }
})

test('standards split into one chip each without duplicates', () => {
  assert.deepEqual(Array.from(lib.splitStandards('ISO 9001, ISO 14001; ISO 9001')), ['ISO 9001', 'ISO 14001'])
  assert.deepEqual(Array.from(lib.splitStandards('ISO 9001:2015 + ISO 45001:2018')), ['ISO 9001:2015', 'ISO 45001:2018'])
  assert.deepEqual(Array.from(lib.splitStandards('')), [])
})

test('pagination shows 10 per page and clamps the page number', () => {
  const items = Array.from({ length: 23 }, (_, i) => cert(i + 1))
  const first = lib.paginateCertificates(items, 1)
  assert.equal(first.items.length, 10)
  assert.equal(first.totalPages, 3)
  assert.equal(lib.paginateCertificates(items, 3).items.length, 3)
  assert.equal(lib.paginateCertificates(items, 9).page, 3)
  assert.equal(lib.paginateCertificates([], 1).totalPages, 1)
})

test('dates format in the active language and show a dash when empty or invalid', () => {
  const stamp = '2025-04-15T10:24:00Z'
  assert.equal(
    lib.formatCertificateDate(stamp, 'en'),
    new Intl.DateTimeFormat('en', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(stamp)),
  )
  assert.equal(lib.formatCertificateDate(null, 'en'), '—')
  assert.equal(lib.formatCertificateDate('not-a-date', 'en'), '—')
})

/* ── Opening one certificate: the record plus the document the client reads ── */

const formLib = {}
runInNewContext(compile(read('src/lib/certificatePreparationForm.ts')), { exports: formLib, require: () => ({}) })

const docLib = {}
runInNewContext(compile(read('src/lib/clientCertificateDocument.ts')), {
  exports: docLib,
  require: (d) => (d === '@/lib/certificatePreparationForm' ? formLib : {}),
})

const localized = (en, ar) => ({ en, ar })

const documentFixture = (over = {}) => ({
  language: 'en',
  certificateNumber: 'CERT-0001',
  issuer: {
    shortName: 'CASCO',
    name: localized('CASCO For Assessment Services Ltd.', 'كاسكو'),
    logoUrl: '/certificate/casco-logo.png',
    watermarkUrl: '/certificate/casco-watermark.png',
    tagline: 'SMALL CONFORMITY.. REAL IMPACT',
    addressLines: [localized('New Cairo, Egypt.', 'القاهرة الجديدة، مصر.')],
    website: 'www.casco.com.eg',
    email: 'info@casco.com.eg',
    phone: '+20 2 2390 2404',
    workingHours: localized('Monday to Friday.', 'من الاثنين إلى الجمعة.'),
    formCode: 'CASCO/F/50',
    version: '01/2026',
    accreditation: {
      name: localized('The Egyptian Accreditation Council (EGAC)', 'المجلس المصري للاعتماد'),
      address: localized('Maadi, Cairo', 'المعادي، القاهرة'),
    },
  },
  standard: {
    code: 'ISO 9001:2015',
    systemName: localized('Quality Management System', 'نظام إدارة الجودة'),
  },
  content: {
    tradeName: localized('Al Noor', 'النور'),
    clientName: localized('Al Noor Food Industries', 'النور للصناعات الغذائية'),
    clientAddress: localized('Riyadh, Saudi Arabia.', 'الرياض، السعودية.'),
    scope: localized('Manufacture of food packaging products.', 'تصنيع منتجات تغليف المواد الغذائية.'),
    clientLogoUrl: null,
  },
  issueDate: '2025-04-14',
  effectiveDate: '2025-04-14',
  expiryDate: '2028-04-13',
  includeQrCode: true,
  signatory: {
    id: 'sig-rahman',
    name: 'Dr. Ahmed Rahman',
    title: localized('Certification Manager', 'مدير الشهادات'),
    signatureUrl: '/certificate/signature.png',
  },
  marks: [{ id: 'mark-iaf', name: 'IAF', imageUrl: '/certificate/iaf.png' }],
  ...over,
})

test('the document prints in its own language, not the one the app is set to', () => {
  const en = docLib.certificatePreviewData(documentFixture())
  assert.equal(en.language, 'en')
  assert.equal(en.client.name, 'Al Noor Food Industries')
  assert.equal(en.scope, 'Manufacture of food packaging products.')
  assert.equal(en.systemName, 'Quality Management System')
  assert.equal(en.issuer.accreditationName, 'The Egyptian Accreditation Council (EGAC)')
  assert.equal(en.signatory.title, 'Certification Manager')
  assert.ok(en.signatory.name)
  assert.equal(en.signatory.name, documentFixture().signatory.name)

  const ar = docLib.certificatePreviewData(documentFixture({ language: 'ar' }))
  assert.equal(ar.language, 'ar')
  assert.equal(ar.client.name, 'النور للصناعات الغذائية')
  assert.equal(ar.scope, 'تصنيع منتجات تغليف المواد الغذائية.')
  assert.equal(ar.issuer.name, 'كاسكو')
  assert.equal(ar.signatory.title, 'مدير الشهادات')
  assert.equal(ar.issuer.addressLines.length, 1)
})

test('the printed dates come from the certificate, with surveillance one and two years in', () => {
  const data = docLib.certificatePreviewData(documentFixture())
  assert.equal(data.certificateNumber, 'CERT-0001')
  // Dates cross the vm realm, so they are compared by time rather than by prototype.
  assert.equal(data.initialCertificationDate.getTime(), new Date(2025, 3, 14).getTime())
  assert.equal(data.validUntil.getTime(), new Date(2028, 3, 13).getTime())
  assert.deepEqual(
    Array.from(data.surveillanceDates, (date) => date.getTime()),
    [new Date(2026, 3, 13).getTime(), new Date(2027, 3, 13).getTime()],
  )
  assert.equal(data.includeQrCode, true)
  assert.deepEqual(data.marks, [{ id: 'mark-iaf', name: 'IAF', imageUrl: '/certificate/iaf.png' }])
})

test('a certificate without a signatory still renders, with an empty signature line', () => {
  const data = docLib.certificatePreviewData(documentFixture({ signatory: null }))
  assert.equal(data.signatory.title, '')
  assert.equal(data.signatory.signatureUrl, null)
})

test('an unreadable date falls back instead of printing an invalid one', () => {
  const data = docLib.certificatePreviewData(documentFixture({ effectiveDate: 'not-a-date', expiryDate: '' }))
  assert.equal(Number.isNaN(data.initialCertificationDate.getTime()), false)
  assert.equal(Number.isNaN(data.validUntil.getTime()), false)
  // The unreadable effective date falls back to the issue day, so the cycle still has its surveillance.
  const start = data.initialCertificationDate
  assert.deepEqual(
    Array.from(data.surveillanceDates, (date) => date.getTime()),
    [
      new Date(start.getFullYear() + 1, start.getMonth(), start.getDate() - 1).getTime(),
      new Date(start.getFullYear() + 2, start.getMonth(), start.getDate() - 1).getTime(),
    ],
  )
  assert.equal(data.validUntil.getTime(), start.getTime())
})

test('with the preview feed on, a client opens its own issued certificate and gets the document', async () => {
  const rows = [cert(1), cert(2, { status: 'DRAFT' }), cert(3)]
  const document = documentFixture()
  const previewApi = {}
  runInNewContext(compile(read('src/lib/api/clientCertificatesApi.ts')), {
    exports: previewApi,
    Promise,
    require: (d) => {
      if (d === '@/lib/authStorage') return { getAuthSession: () => ({ organization: { id: 'CL-0001', name: 'Al Noor Food Industries' } }) }
      if (d === '@/lib/clientCertificates') return lib
      if (d === '@/lib/api/client') return { ApiError: Error }
      if (d === '@/lib/api/authorizedClient') return { authorizedRequest: () => Promise.reject(new Error('backend must not be called in preview')) }
      if (d === '@/lib/api/clientCertificatesPreviewMock') {
        return {
          USE_CLIENT_CERTIFICATES_PREVIEW: true,
          buildPreviewClientCertificates: () => Promise.resolve(rows),
          buildPreviewClientCertificateDocument: () => Promise.resolve(document),
        }
      }
      return {}
    },
  })

  const listed = await previewApi.listClientCertificates()
  assert.deepEqual(Array.from(listed, (i) => i.certificateNumber), ['CERT-0001', 'CERT-0003'])

  const opened = await previewApi.getClientCertificate('cert-3')
  assert.equal(opened.item.certificateNumber, 'CERT-0003')
  assert.equal(opened.document, document)

  // A draft never opens, even by its own id.
  assert.equal(await previewApi.getClientCertificate('cert-2'), null)
  assert.equal(await previewApi.getClientCertificate('cert-9'), null)
})

/* ── Preview mock: the demo certificates the client screens are reviewed with ── */

const preview = {}
runInNewContext(compile(read('src/lib/api/clientCertificatesPreviewMock.ts')), {
  exports: preview,
  require: () => ({}),
})

test('the preview mock is off by default and covers every client-facing status when called', async () => {
  assert.equal(preview.USE_CLIENT_CERTIFICATES_PREVIEW, false)
  const rows = Array.from(await preview.buildPreviewClientCertificates())
  const numbers = (status) => rows.filter((row) => row.status === status).map((row) => row.certificateNumber)
  assert.ok(numbers('ISSUED').length >= 2, `issued ${numbers('ISSUED').length}`)
  assert.equal(numbers('SUSPENDED').length, 1)
  assert.equal(numbers('WITHDRAWN').length, 1)
  // A draft is in the demo set on purpose: the client view has to drop it.
  assert.equal(numbers('DRAFT').length, 1)
  assert.equal(
    Array.from(lib.clientVisibleCertificates(rows)).some((row) => row.status === 'DRAFT'),
    false,
  )
  for (const row of rows) {
    assert.equal(row.clientName, 'Al Noor Food Industries')
    assert.equal(row.clientId, 'CL-0001')
  }
})

test('preview certificates with a published document open, the others say it is not published', async () => {
  const rows = Array.from(await preview.buildPreviewClientCertificates())
  const published = []
  const unpublished = []
  for (const row of rows) {
    const document = await preview.buildPreviewClientCertificateDocument(row)
    if (!document) {
      unpublished.push(row.certificateNumber)
      continue
    }
    published.push(row.certificateNumber)
    assert.equal(document.certificateNumber, row.certificateNumber)
    assert.equal(document.language, 'en')
    assert.equal(document.issueDate, row.issuedAt.slice(0, 10))
    assert.ok(document.standard.code.startsWith('ISO'))
    assert.ok(document.standard.systemName.en.length > 0)
    assert.equal(document.issuer.shortName, 'CASCO')
    assert.ok(document.marks.length > 0)
    assert.ok(document.content.scope.en.length > 0)
  }
  assert.ok(published.length >= 3, `published ${published.length}`)
  // One issued certificate has no published document, so the "not published yet" state shows.
  const issuedWithoutDocument = []
  for (const number of unpublished) {
    const row = rows.find((item) => item.certificateNumber === number)
    if (row.status === 'ISSUED') issuedWithoutDocument.push(number)
  }
  assert.equal(issuedWithoutDocument.length, 1)
  // Anything that is not one of the demo certificates has no document.
  assert.equal(await preview.buildPreviewClientCertificateDocument(cert(99)), null)
})
