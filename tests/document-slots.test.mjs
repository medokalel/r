// Run: node --test tests/document-slots.test.mjs
//
// Finding 5: a document uploaded once must show as uploaded everywhere it is
// asked for, and each uploaded document must keep its own type so the CAB file
// lists it once under its own label instead of a row of identical entries.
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

const slots = run('../src/lib/documentSlots.ts')
const fileUpload = run('../src/lib/fileUpload.ts')
const types = run('../src/components/dashboard/entityData/applicationTypes.ts', {
  '@/lib/fileUpload': fileUpload,
  '@/lib/documentSlots': slots,
})

const DOCUMENTS_STEP = readFileSync(
  new URL('../src/components/dashboard/entityData/EntityDataDocumentsStep.tsx', import.meta.url),
  'utf8',
)
const LEGAL_IDENTITY_STEP = readFileSync(
  new URL('../src/components/dashboard/entityData/LegalIdentityStep.tsx', import.meta.url),
  'utf8',
)
const STATE = readFileSync(
  new URL('../src/components/dashboard/entityData/useApplicationState.ts', import.meta.url),
  'utf8',
)
const MAPPERS = readFileSync(
  new URL('../src/components/dashboard/entityData/applicationMappers.ts', import.meta.url),
  'utf8',
)

// ------------------------------------------------------- what the server accepts

// The server's document type enum for a request (DocumentType in schema.prisma). The company
// profile has its own list: a request carrying one of those types is refused as a whole.
const SERVER_TYPES = [
  'COMMERCIAL_REGISTER',
  'AUTHORIZATION_LETTER',
  'ORGANIZATION_CHART',
  'QUALITY_MANUAL',
  'CONSULTANT_CV',
  'OTHER',
]

test('every slot stores a type the server accepts, and nothing invented', () => {
  const bad = slots.DOCUMENT_SLOTS
    .filter((slot) => !SERVER_TYPES.includes(slot.documentType))
    .map((slot) => `${slot.id}:${slot.documentType}`)
  assert.equal(bad.join(', '), '')
  assert.equal(types.DOCUMENT_SLOT_TYPES.commercialRegistry, 'COMMERCIAL_REGISTER')
  // The invented values are gone from the source, not just from the map.
  const source = readFileSync(new URL('../src/lib/documentSlots.ts', import.meta.url), 'utf8')
  for (const invented of ['DOCUMENTARY_SYSTEM', 'VAT_CERTIFICATE', 'BRAND_IMAGE', 'QUALITY_POLICY']) {
    assert.equal(source.includes(`'${invented}'`), false, invented)
  }
})

test('documents that share a type are told apart by their own label', () => {
  // Several documents are filed as OTHER, so the type cannot be the label: each slot
  // carries its own, and the file's own name travels with the upload.
  const otherSlots = slots.DOCUMENT_SLOTS.filter((slot) => slot.documentType === 'OTHER')
  assert.equal(otherSlots.length >= 4, true)
  const labels = otherSlots.map((slot) => slots.documentLabelForSlot(slot.id))
  assert.equal(new Set(labels).size, labels.length, labels.join(' | '))
  for (const slot of slots.DOCUMENT_SLOTS) {
    assert.equal(slots.documentLabelForSlot(slot.id).length > 0, true, slot.id)
  }
})

test('one row per stored file on the CAB list', () => {
  const documents = [
    { fileUrl: '/uploads/cr.pdf', fileName: 'cr.pdf' },
    { fileUrl: '/uploads/cr.pdf', fileName: 'cr.pdf' },
    { fileUrl: '/uploads/vat.pdf', fileName: 'vat.pdf' },
    { fileUrl: '', fileName: 'same-name-but-other.pdf' },
  ]
  assert.equal(slots.distinctDocuments(documents).length, 3)
  const cab = readFileSync(new URL('../src/components/dashboard/cab/ApplicationReviewData.tsx', import.meta.url), 'utf8')
  assert.equal(cab.includes('distinctDocuments(documents).map('), true)
})

// ------------------------------------------- the commercial register, asked twice

test('the two places that ask for the commercial register are one document', () => {
  assert.equal(
    slots.documentGroupForSlot('commercialRegister'),
    slots.documentGroupForSlot('commercialRegistry'),
  )
  assert.equal(slots.documentGroupForSlot('commercialRegister'), 'commercialRegister')
  assert.equal(slots.documentTypeForSlot('commercialRegister'), 'COMMERCIAL_REGISTER')
  assert.equal(slots.documentTypeForSlot('commercialRegistry'), 'COMMERCIAL_REGISTER')
  assert.equal(slots.slotIdsInGroup('commercialRegister').join(','), 'commercialRegister,commercialRegistry')
})

test('a file stored under one slot answers the other slots of its document', () => {
  const uploadedFromDocumentsStep = { slotId: 'commercialRegistry' }
  const uploadedFromLegalIdentity = { slotId: 'commercialRegister' }
  assert.equal(slots.documentAnswersSlot(uploadedFromDocumentsStep, 'commercialRegister'), true)
  assert.equal(slots.documentAnswersSlot(uploadedFromLegalIdentity, 'commercialRegistry'), true)
  // Different documents stay apart.
  assert.equal(slots.documentAnswersSlot({ slotId: 'vatCertificate' }, 'brandImage'), false)
  assert.equal(slots.documentAnswersSlot({ slotId: 'documentarySystem' }, 'qualityPolicy'), false)
})

test('uploading the same document again keeps the earlier version below the new one', () => {
  const first = { localId: 'a', slotId: 'commercialRegister', fileName: 'register.pdf', fileUrl: 'u1' }
  const second = { localId: 'b', slotId: 'commercialRegistry', fileName: 'register-2.pdf', fileUrl: 'u2' }
  const vat = { localId: 'c', slotId: 'vatCertificate', fileName: 'vat.pdf' }

  let documents = slots.withUploadedDocument([], first)
  assert.equal(documents.length, 1)

  // The second upload is from the other slot but the same document.
  documents = slots.withUploadedDocument(documents, second)
  assert.equal(documents.map((doc) => doc.localId).join(','), 'b,a')
  // the legal info follows the newest version, and falls back to the older one when that is removed
  assert.equal(slots.commercialRegisterUrl(documents), 'u2')
  assert.equal(slots.commercialRegisterUrl([first]), 'u1')
  assert.equal(slots.commercialRegisterUrl([]), '')

  documents = slots.withUploadedDocument(documents, vat)
  assert.equal(documents.map((doc) => doc.localId).join(','), 'c,b,a')
})

// ------------------------------------------------------------- what the UI shows

test('three extra documents stay three documents', () => {
  // The "other documents" slot is a pile, not one named document: every upload is
  // its own file, so a client attaching three keeps all three.
  const extras = ['a.pdf', 'b.pdf', 'c.pdf'].map((name, index) => ({
    localId: `extra-${index}`,
    slotId: 'other',
    fileName: name,
  }))
  let documents = []
  for (const extra of extras) documents = slots.withUploadedDocument(documents, extra)
  assert.equal(documents.length, 3)
  assert.equal(documents.map((doc) => doc.fileName).join(','), 'c.pdf,b.pdf,a.pdf')
})

test('both upload points read the document by its group, not by their own slot id', () => {
  assert.equal(DOCUMENTS_STEP.includes('documentAnswersSlot(doc, slotId)'), true)
  assert.equal(LEGAL_IDENTITY_STEP.includes("documentAnswersSlot(doc, 'commercialRegister')"), true)
  // The old behaviour matched the slot id exactly, which is why the second place
  // showed nothing after an upload in the first.
  assert.equal(DOCUMENTS_STEP.includes('doc.slotId === slotId'), false)
})

test('the commercial register has one upload path, and removing it clears both places', () => {
  assert.equal(
    STATE.includes("(file: File) => uploadDocument('commercialRegister', file)"),
    true,
  )
  assert.equal(STATE.includes('withUploadedDocument(prev.documents, entry)'), true)
  assert.equal(STATE.includes("documentGroupForSlot(slotId) === 'commercialRegister'"), true)
  assert.equal(STATE.includes("documentGroupForSlot(doc.slotId) === 'commercialRegister'"), true)
  assert.equal(LEGAL_IDENTITY_STEP.includes('void removeDocument(fileId)'), true)
})

// ------------------------------------------------------- a saved request reopens

test('a document reopens in the slot that asked for it, even when the type cannot say', () => {
  const wrong = []
  for (const slot of slots.DOCUMENT_SLOTS) {
    const stored = slots.stampedOriginalName(slot.id, 'file.pdf')
    const back = slots.slotFromStampedOriginalName(stored, slot.documentType)
    // The two commercial register slots share a label and are one document, so the
    // name resolves to the group, not to one of the pair.
    if (!back || slots.documentGroupForSlot(back) !== slot.group) wrong.push(`${slot.id} -> ${back}`)
    if (slots.unstampedOriginalName(stored, slot.documentType) !== 'file.pdf') {
      wrong.push(`${slot.id} keeps a label in its name`)
    }
  }
  assert.equal(wrong.join(', '), '')
  // These are the documents the type cannot resolve: every one of them stores OTHER,
  // and OTHER maps back to the extra pile. The label in the stored name is what stops
  // them reopening under Other documents and being uploaded a second time.
  const others = slots.DOCUMENT_SLOTS.filter((slot) => slot.documentType === 'OTHER' && slot.id !== 'other')
  assert.equal(others.length >= 4, true)
  for (const slot of others) {
    assert.equal(slots.SLOT_BY_DOCUMENT_TYPE[slot.documentType], 'other')
    assert.equal(
      slots.slotFromStampedOriginalName(slots.stampedOriginalName(slot.id, 'x.pdf'), slot.documentType),
      slot.id,
    )
  }
  // A request saved before the label travelled still resolves by type.
  assert.equal(slots.slotFromStampedOriginalName('plain.pdf', 'OTHER'), null)
  // The stamp lives in originalName, never in fileName: the server deletes by fileName.
  assert.equal(STATE.includes('originalName: stampedOriginalName(slotId, file.name)'), true)
  assert.equal(STATE.includes('fileName: result.fileName,'), true)
  assert.equal(STATE.includes('stampedFileName'), false)
  assert.equal(MAPPERS.includes('slotFromStampedOriginalName(doc.originalName, doc.documentType) ??'), true)
})

test('a label only counts when it agrees with the stored type', () => {
  // An old row whose own name happens to start with a document label must not be read
  // as that document when the server filed it as something else.
  const misleading = 'Quality policy - actual-contract.pdf'
  assert.equal(slots.slotFromStampedOriginalName(misleading, 'OTHER'), 'qualityPolicy')
  assert.equal(slots.slotFromStampedOriginalName(misleading, 'COMMERCIAL_REGISTER'), null)
  assert.equal(slots.unstampedOriginalName(misleading, 'COMMERCIAL_REGISTER'), misleading)
})

test('every stored type maps back to a slot that exists', () => {
  const slotIds = new Set(slots.DOCUMENT_SLOTS.map((slot) => slot.id))
  const wrong = []
  for (const type of SERVER_TYPES) {
    const slotId = slots.SLOT_BY_DOCUMENT_TYPE[type]
    if (!slotId || !slotIds.has(slotId)) wrong.push(`${type} -> ${slotId}`)
  }
  // The three types that name one document reopen on that document's slot.
  assert.equal(slots.SLOT_BY_DOCUMENT_TYPE.COMMERCIAL_REGISTER, 'commercialRegistry')
  assert.equal(slots.SLOT_BY_DOCUMENT_TYPE.NATIONAL_ADDRESS_CERTIFICATE, 'nationalAddress')
  assert.equal(slots.SLOT_BY_DOCUMENT_TYPE.TAX_CARD, 'vatCertificate')
  // OTHER cannot say which document it is, so it reopens in the extra pile.
  assert.equal(slots.SLOT_BY_DOCUMENT_TYPE.OTHER, 'other')
  // Values older requests were saved with still land somewhere.
  assert.equal(slots.SLOT_BY_DOCUMENT_TYPE.QUALITY_MANUAL, 'documentarySystem')
  assert.equal(slots.SLOT_BY_DOCUMENT_TYPE.ORGANIZATION_CHART, 'organizationalStructure')
  assert.equal(slots.SLOT_BY_DOCUMENT_TYPE.CONSULTANT_CV, 'consultantCv')
  assert.equal(wrong.join('; '), '')
  assert.equal(MAPPERS.includes('const SLOT_FROM_DOCUMENT_TYPE: Record<string, string> = SLOT_BY_DOCUMENT_TYPE'), true)
})

test('the submitted document keeps the type its slot stored', () => {
  assert.equal(MAPPERS.includes('DOCUMENT_SLOT_TYPES[doc.slotId]'), true)
  // A loaded document's own type survives when its slot is unknown.
  assert.equal(MAPPERS.includes('doc.documentType ??'), true)
})

// ------------------------------------------------- the national address by country

test('the national address is asked for in Saudi Arabia only', () => {
  assert.equal(slots.slotAppliesToCountry('nationalAddress', 'SA'), true)
  assert.equal(slots.slotAppliesToCountry('nationalAddress', 'sa'), true)
  assert.equal(slots.slotAppliesToCountry('nationalAddress', 'EG'), false)
  assert.equal(slots.slotAppliesToCountry('nationalAddress', null), false)
  assert.equal(slots.slotAppliesToCountry('nationalAddress', ''), false)
  for (const id of ['documentarySystem', 'commercialRegistry', 'vatCertificate', 'brandImage', 'qualityPolicy', 'other']) {
    assert.equal(slots.slotAppliesToCountry(id, 'EG'), true, id)
  }
})

test('a national address already attached stays on screen for a non-Saudi client', () => {
  const list = [{ id: 'documentarySystem' }, { id: 'nationalAddress' }, { id: 'qualityPolicy' }]
  const shownForEgypt = slots.visibleDocumentSlots(list, 'EG', () => false)
  assert.equal(shownForEgypt.map((slot) => slot.id).join(','), 'documentarySystem,qualityPolicy')
  const kept = slots.visibleDocumentSlots(list, 'EG', (slotId) => slotId === 'nationalAddress')
  assert.equal(kept.map((slot) => slot.id).join(','), 'documentarySystem,nationalAddress,qualityPolicy')
  assert.equal(slots.visibleDocumentSlots(list, 'SA', () => false).length, 3)
  const step = readFileSync(new URL('../src/components/dashboard/entityData/EntityDataDocumentsStep.tsx', import.meta.url), 'utf8')
  assert.equal(step.includes('slotAppliesToCountry(doc.id, form.country)'), true)
})

test('each standard asks for its own policies and records', () => {
  const asked = (...standards) =>
    slots.DOCUMENT_SLOTS.filter((slot) => slot.standards && slots.slotAppliesToStandards(slot.id, standards)).map((slot) => slot.id).join(',')
  assert.equal(asked('iso9001'), 'qualityPolicy')
  assert.equal(asked('iso14001'), 'environmentalPolicy,environmentalAspects,complianceObligations')
  assert.equal(slots.slotAppliesToStandards('commercialRegistry', ['iso14001']), true)
})
