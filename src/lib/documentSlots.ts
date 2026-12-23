import type { ApplicationDocumentType } from '@/lib/api/certificationApplicationApi'

/**
 * The documents a client request asks for, and which of them are the same document.
 *
 * Two things went wrong when every upload slot stood alone. The commercial register
 * is asked for on the legal identity step and again on the documents step, and each
 * place kept its own copy, so a client who had already uploaded it was asked for it
 * again and the request ended up carrying the same document twice. And several
 * slots were stored under one shared API type, so the CAB file showed a row of
 * documents all labelled the same thing with no way to tell them apart.
 *
 * So a slot now names the document it asks for (`group`) and the type stored with
 * the file (`documentType`). Slots in one group share the uploaded state and the
 * stored file; each document has its own type, so the CAB file lists every uploaded
 * document once under its own label.
 */

export interface DocumentSlotDefinition {
  /** The id the UI uploads with, as `uploadDocument` receives it. */
  id: string
  /** Slots that ask for the same document share a group: one file, shown on all of them. */
  group: string
  /** The type stored with the file. Distinct per document. */
  documentType: ApplicationDocumentType
  /**
   * Whether the slot takes more than one file. The "other documents" slot is a
   * pile of unrelated attachments, so each upload is its own document; every
   * other slot asks for one named document and a new upload replaces the old.
   */
  repeatable?: boolean
}

export const DOCUMENT_SLOTS: DocumentSlotDefinition[] = [
  { id: 'documentarySystem', group: 'documentarySystem', documentType: 'DOCUMENTARY_SYSTEM' },
  { id: 'organizationalStructure', group: 'organizationalStructure', documentType: 'ORGANIZATION_CHART' },
  // The legal identity step and the documents step both ask for the commercial register.
  { id: 'commercialRegister', group: 'commercialRegister', documentType: 'COMMERCIAL_REGISTER' },
  { id: 'commercialRegistry', group: 'commercialRegister', documentType: 'COMMERCIAL_REGISTER' },
  { id: 'vatCertificate', group: 'vatCertificate', documentType: 'VAT_CERTIFICATE' },
  { id: 'brandImage', group: 'brandImage', documentType: 'BRAND_IMAGE' },
  { id: 'nationalAddress', group: 'nationalAddress', documentType: 'NATIONAL_ADDRESS' },
  { id: 'qualityPolicy', group: 'qualityPolicy', documentType: 'QUALITY_POLICY' },
  { id: 'consultantCv', group: 'consultantCv', documentType: 'CONSULTANT_CV' },
  { id: 'other', group: 'other', documentType: 'OTHER', repeatable: true },
]

/** The slot a stored document type belongs to when a saved request is opened again. */
export const SLOT_BY_DOCUMENT_TYPE: Record<string, string> = DOCUMENT_SLOTS.reduce(
  (map, slot) => {
    if (!map[slot.documentType]) map[slot.documentType] = slot.id
    return map
  },
  {
    // Types the API may still return that no slot of this form uploads.
    AUTHORIZATION_LETTER: 'other',
    QUALITY_MANUAL: 'documentarySystem',
  } as Record<string, string>,
)

function slotFor(slotId: string): DocumentSlotDefinition | undefined {
  return DOCUMENT_SLOTS.find((slot) => slot.id === slotId)
}

/** The document a slot asks for. An unknown slot is a document of its own. */
export function documentGroupForSlot(slotId: string): string {
  return slotFor(slotId)?.group ?? slotId
}

/** The type stored with a file uploaded from this slot. */
export function documentTypeForSlot(slotId: string): ApplicationDocumentType {
  return slotFor(slotId)?.documentType ?? 'OTHER'
}

/** Every slot id that asks for the same document. */
export function slotIdsInGroup(group: string): string[] {
  return DOCUMENT_SLOTS.filter((slot) => slot.group === group).map((slot) => slot.id)
}

/** Whether a stored document answers this slot, whichever of the group's slots uploaded it. */
export function documentAnswersSlot(
  document: { slotId: string },
  slotId: string,
): boolean {
  return documentGroupForSlot(document.slotId) === documentGroupForSlot(slotId)
}

interface StoredDocument {
  slotId: string
}

/** Whether a slot takes several files, so its uploads add up instead of replacing. */
export function slotTakesManyFiles(slotId: string): boolean {
  return slotFor(slotId)?.repeatable === true
}

/**
 * The document list after an upload from `slotId`.
 *
 * A named document answers every slot in its group, so the new file replaces
 * whatever the group held before: one document, one stored file. A slot that takes
 * many files (the extra documents pile) keeps every earlier upload, otherwise
 * attaching three extra documents would leave only the last one.
 */
export function withUploadedDocument<T extends StoredDocument>(documents: T[], entry: T): T[] {
  if (slotTakesManyFiles(entry.slotId)) return [entry, ...documents]
  const group = documentGroupForSlot(entry.slotId)
  return [entry, ...documents.filter((doc) => documentGroupForSlot(doc.slotId) !== group)]
}
