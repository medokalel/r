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

// ------------------------------------------------------- one document, one type

test('every document the form asks for has its own stored type', () => {
  const typeByGroup = new Map()
  const clashes = []
  for (const slot of slots.DOCUMENT_SLOTS) {
    const seen = typeByGroup.get(slot.group)
    if (seen && seen !== slot.documentType) {
      clashes.push(`${slot.group} stored as both ${seen} and ${slot.documentType}`)
    }
    typeByGroup.set(slot.group, slot.documentType)
  }
  assert.deepEqual(clashes, [], clashes.join('; '))

  // The reverse direction: two different documents must not share one type,
  // which is what made the CAB file show several documents under one label.
  const groupsByType = new Map()
  for (const [group, type] of typeByGroup) {
    const other = groupsByType.get(type)
    if (other && other !== group) clashes.push(`${other} and ${group} both stored as ${type}`)
    groupsByType.set(type, group)
  }
  assert.deepEqual(clashes, [], clashes.join('; '))
})

test('the documents the old map collapsed onto one type are now distinct', () => {
  const stored = types.DOCUMENT_SLOT_TYPES
  assert.notEqual(stored.vatCertificate, stored.brandImage)
  assert.notEqual(stored.vatCertificate, stored.nationalAddress)
  assert.notEqual(stored.brandImage, stored.nationalAddress)
  assert.notEqual(stored.documentarySystem, stored.qualityPolicy)
  // None of them is the catch-all any more.
  for (const slot of ['vatCertificate', 'brandImage', 'nationalAddress', 'qualityPolicy', 'documentarySystem']) {
    assert.notEqual(stored[slot], 'OTHER', slot)
  }
  // The types the API already knew keep their value.
  assert.equal(stored.commercialRegistry, 'COMMERCIAL_REGISTER')
  assert.equal(stored.organizationalStructure, 'ORGANIZATION_CHART')
  assert.equal(stored.consultantCv, 'CONSULTANT_CV')
  assert.equal(stored.other, 'OTHER')
})

test('the slot list is the only place the types are written down', () => {
  for (const slot of slots.DOCUMENT_SLOTS) {
    assert.equal(types.DOCUMENT_SLOT_TYPES[slot.id], slot.documentType, slot.id)
  }
  // The documents step does not keep its own copy of the types.
  assert.equal(DOCUMENTS_STEP.includes('QUALITY_MANUAL'), false)
  assert.equal(DOCUMENTS_STEP.includes("'OTHER'"), false)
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

test('uploading the same document again replaces its file instead of adding a copy', () => {
  const first = { localId: 'a', slotId: 'commercialRegister', fileName: 'register.pdf' }
  const second = { localId: 'b', slotId: 'commercialRegistry', fileName: 'register-2.pdf' }
  const vat = { localId: 'c', slotId: 'vatCertificate', fileName: 'vat.pdf' }

  let documents = slots.withUploadedDocument([], first)
  assert.equal(documents.length, 1)

  // The second upload is from the other slot but the same document.
  documents = slots.withUploadedDocument(documents, second)
  assert.equal(documents.length, 1)
  assert.equal(documents[0].localId, 'b')

  documents = slots.withUploadedDocument(documents, vat)
  assert.equal(documents.length, 2)
  assert.equal(documents.map((doc) => doc.localId).join(','), 'c,b')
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
  assert.equal(slots.slotTakesManyFiles('other'), true)
  // A named document still replaces itself.
  assert.equal(slots.slotTakesManyFiles('vatCertificate'), false)
  assert.equal(slots.slotTakesManyFiles('commercialRegistry'), false)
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
  assert.equal(LEGAL_IDENTITY_STEP.includes('void removeDocument(commercialRegisterDoc.localId)'), true)
})

// ------------------------------------------------------- a saved request reopens

test('every stored type maps back to the slot that asks for it', () => {
  const wrong = []
  for (const slot of slots.DOCUMENT_SLOTS) {
    const slotId = slots.SLOT_BY_DOCUMENT_TYPE[slot.documentType]
    if (!slotId) {
      wrong.push(`${slot.documentType} has no slot`)
      continue
    }
    if (slots.documentGroupForSlot(slotId) !== slot.group) {
      wrong.push(`${slot.documentType} reopens on ${slotId}`)
    }
  }
  assert.deepEqual(wrong, [], wrong.join('; '))
  // Types a request may still carry from before this change.
  assert.equal(slots.SLOT_BY_DOCUMENT_TYPE.QUALITY_MANUAL, 'documentarySystem')
  assert.equal(slots.SLOT_BY_DOCUMENT_TYPE.AUTHORIZATION_LETTER, 'other')
  assert.equal(MAPPERS.includes('const SLOT_FROM_DOCUMENT_TYPE: Record<string, string> = SLOT_BY_DOCUMENT_TYPE'), true)
})

test('the submitted document keeps the type its slot stored', () => {
  assert.equal(MAPPERS.includes('DOCUMENT_SLOT_TYPES[doc.slotId]'), true)
  // A loaded document's own type survives when its slot is unknown.
  assert.equal(MAPPERS.includes('doc.documentType ??'), true)
})
