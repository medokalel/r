import type { ApplicationDocumentType } from '@/lib/api/certificationApplicationApi'

/**
 * The documents a client request asks for, and which of them are the same document.
 *
 * Two things went wrong when every upload slot stood alone. The commercial register
 * is asked for on the legal identity step and again on the documents step, and each
 * place kept its own copy, so a client who had already uploaded it was asked for it
 * again and the request ended up carrying the same document twice. And several
 * slots were stored under one shared API type, so the CAB file showed a row of
 * documents under one repeated label.
 *
 * A request's document type is an enum on the server (`DocumentType`:
 * COMMERCIAL_REGISTER, AUTHORIZATION_LETTER, ORGANIZATION_CHART, QUALITY_MANUAL,
 * CONSULTANT_CV, OTHER). It is not the list the company profile uses: a request that
 * carries TAX_CARD or NATIONAL_ADDRESS_CERTIFICATE is refused as a whole. So a slot names the document it asks for (`group`), the closest type the
 * server accepts (`documentType`), and the label the CAB file shows (`label`). The
 * file's own name is stored by the server and travels with it, so the CAB file can
 * show each document once, under its real name, whatever type it was filed as.
 */

export interface DocumentSlotDefinition {
  /** The id the UI uploads with, as `uploadDocument` receives it. */
  id: string
  /** Slots that ask for the same document share a group: one file, shown on all of them. */
  group: string
  /** The closest type the server accepts. */
  documentType: ApplicationDocumentType
  /** What this document is, in the CAB's words. Shown beside the file's own name. */
  label: string
  /**
   * Whether the slot takes more than one file. The "other documents" slot is a
   * pile of unrelated attachments, so each upload is its own document; every
   * other slot asks for one named document and a new upload replaces the old.
   */
  repeatable?: boolean
  /** The standards that ask for this document; left out when every request asks for it. */
  standards?: string[]
}

export const DOCUMENT_SLOTS: DocumentSlotDefinition[] = [
  { id: 'documentarySystem', group: 'documentarySystem', documentType: 'OTHER', label: 'Documentary system' },
  { id: 'organizationalStructure', group: 'organizationalStructure', documentType: 'OTHER', label: 'Organizational structure' },
  // The legal identity step and the documents step both ask for the commercial register.
  { id: 'commercialRegister', group: 'commercialRegister', documentType: 'COMMERCIAL_REGISTER', label: 'Commercial register' },
  { id: 'commercialRegistry', group: 'commercialRegister', documentType: 'COMMERCIAL_REGISTER', label: 'Commercial register' },
  { id: 'vatCertificate', group: 'vatCertificate', documentType: 'OTHER', label: 'VAT registration certificate' },
  { id: 'brandImage', group: 'brandImage', documentType: 'OTHER', label: 'Brand image' },
  { id: 'nationalAddress', group: 'nationalAddress', documentType: 'OTHER', label: 'National address' },
  { id: 'qualityPolicy', group: 'qualityPolicy', documentType: 'OTHER', label: 'Quality policy', standards: ['iso9001', 'iso13485'] },
  { id: 'environmentalPolicy', group: 'environmentalPolicy', documentType: 'OTHER', label: 'Environmental policy', standards: ['iso14001'] },
  { id: 'environmentalAspects', group: 'environmentalAspects', documentType: 'OTHER', label: 'Environmental aspects register', standards: ['iso14001'] },
  { id: 'complianceObligations', group: 'complianceObligations', documentType: 'OTHER', label: 'Compliance obligations', standards: ['iso14001'] },
  { id: 'ohsPolicy', group: 'ohsPolicy', documentType: 'OTHER', label: 'Occupational health and safety policy', standards: ['iso45001'] },
  { id: 'hazardRegister', group: 'hazardRegister', documentType: 'OTHER', label: 'Hazard and risk register', standards: ['iso45001'] },
  { id: 'foodSafetyPolicy', group: 'foodSafetyPolicy', documentType: 'OTHER', label: 'Food safety policy', standards: ['iso22000'] },
  { id: 'haccpPlan', group: 'haccpPlan', documentType: 'OTHER', label: 'HACCP plan', standards: ['iso22000'] },
  { id: 'informationSecurityPolicy', group: 'informationSecurityPolicy', documentType: 'OTHER', label: 'Information security policy', standards: ['iso27001'] },
  { id: 'statementOfApplicability', group: 'statementOfApplicability', documentType: 'OTHER', label: 'Statement of applicability', standards: ['iso27001'] },
  { id: 'energyPolicy', group: 'energyPolicy', documentType: 'OTHER', label: 'Energy policy', standards: ['iso50001'] },
  { id: 'continuityPolicy', group: 'continuityPolicy', documentType: 'OTHER', label: 'Business continuity policy', standards: ['iso22301'] },
  { id: 'consultantCv', group: 'consultantCv', documentType: 'OTHER', label: 'Consultant CV' },
  { id: 'other', group: 'other', documentType: 'OTHER', label: 'Other document', repeatable: true },
]

/**
 * The slot a stored document belongs to when a saved request is opened again.
 * Types the server may return that no slot of this form uploads still land
 * somewhere sensible rather than being dropped.
 */
export const SLOT_BY_DOCUMENT_TYPE: Record<string, string> = {
  COMMERCIAL_REGISTER: 'commercialRegistry',
  NATIONAL_ADDRESS_CERTIFICATE: 'nationalAddress',
  TAX_CARD: 'vatCertificate',
  ACTIVITY_LICENSE: 'other',
  OTHER: 'other',
  // Values older requests were saved with.
  QUALITY_MANUAL: 'documentarySystem',
  ORGANIZATION_CHART: 'organizationalStructure',
  CONSULTANT_CV: 'consultantCv',
  AUTHORIZATION_LETTER: 'other',
}

function slotFor(slotId: string): DocumentSlotDefinition | undefined {
  return DOCUMENT_SLOTS.find((slot) => slot.id === slotId)
}

/** The document a slot asks for. An unknown slot is a document of its own. */
export function documentGroupForSlot(slotId: string): string {
  return slotFor(slotId)?.group ?? slotId
}

/** The type stored with a file uploaded from this slot: one the server accepts. */
export function documentTypeForSlot(slotId: string): ApplicationDocumentType {
  return slotFor(slotId)?.documentType ?? 'OTHER'
}

/** What this document is called on the CAB file, beside the file's own name. */
export function documentLabelForSlot(slotId: string): string {
  return slotFor(slotId)?.label ?? 'Other document'
}

/** Every slot id that asks for the same document. */
export function slotIdsInGroup(group: string): string[] {
  return DOCUMENT_SLOTS.filter((slot) => slot.group === group).map((slot) => slot.id)
}

/** The separator between a document's label and its stored file name. */
const NAME_SEPARATOR = ' - '

/**
 * The document name stored with an upload, carrying the document's label.
 *
 * The type cannot say which document it is (six of them share `OTHER`), so the label
 * travels in `originalName`, the name the client and the CAB file read. It must not
 * travel in `fileName`: that is the physical key on the server
 * (`DELETE /uploads/application-document/{filename}`), and a name the server does not
 * hold would leave the file behind while the client believes it is gone. That is what
 * lets a saved request reopen with each document back in the slot that asked for it,
 * and what lets the CAB file name each document instead of printing "Other document"
 * six times.
 */
export function stampedOriginalName(slotId: string, originalName: string): string {
  const label = documentLabelForSlot(slotId)
  return `${label}${NAME_SEPARATOR}${originalName}`
}

/**
 * The slot a stored document name came from, or null when it carries no label.
 *
 * A label only counts when it agrees with the type stored beside it: an old row whose
 * own file name happens to begin with a document label must not be read as that
 * document when the server filed it as something else.
 */
export function slotFromStampedOriginalName(
  originalName: string | null | undefined,
  documentType?: string | null,
): string | null {
  if (!originalName) return null
  const match = DOCUMENT_SLOTS.find(
    (slot) =>
      originalName.startsWith(`${slot.label}${NAME_SEPARATOR}`) &&
      (!documentType || slot.documentType === documentType),
  )
  return match?.id ?? null
}

/** The label a stored document name carries, for display. */
export function labelFromStampedOriginalName(
  originalName: string | null | undefined,
  documentType?: string | null,
): string | null {
  const slotId = slotFromStampedOriginalName(originalName, documentType)
  return slotId ? documentLabelForSlot(slotId) : null
}

/** The document's own name without the label this form put in front of it. */
export function unstampedOriginalName(
  originalName: string | null | undefined,
  documentType?: string | null,
): string {
  if (!originalName) return ''
  const slotId = slotFromStampedOriginalName(originalName, documentType)
  if (!slotId) return originalName
  return originalName.slice(`${documentLabelForSlot(slotId)}${NAME_SEPARATOR}`.length)
}

/** The country the national address belongs to. */
export const NATIONAL_ADDRESS_COUNTRY = 'SA'

/**
 * Whether a slot is asked for in this country.
 *
 * The national address certificate is a Saudi requirement: every other country is
 * asked for the rest of the list and not for it. Nothing else is country-dependent.
 */
export function slotAppliesToCountry(slotId: string, country: string | null | undefined): boolean {
  if (slotId !== 'nationalAddress') return true
  return (country ?? '').trim().toUpperCase() === NATIONAL_ADDRESS_COUNTRY
}

/** Whether one of the chosen standards asks for this document. */
export function slotAppliesToStandards(slotId: string, standards: readonly string[]): boolean {
  const wanted = slotFor(slotId)?.standards
  return !wanted || wanted.some((standard) => standards.includes(standard))
}

/**
 * The slots the documents step shows: the ones that apply to the client's country,
 * plus any that already hold a document. A request that attached a national address
 * before this rule existed keeps it on screen, so nothing already uploaded is hidden.
 */
export function visibleDocumentSlots<T extends { id: string }>(
  slots: readonly T[],
  country: string | null | undefined,
  hasDocument: (slotId: string) => boolean,
): T[] {
  return slots.filter((slot) => slotAppliesToCountry(slot.id, country) || hasDocument(slot.id))
}

/** Whether a stored document answers this slot, whichever of the group's slots uploaded it. */
export function documentAnswersSlot(
  document: { slotId: string },
  slotId: string,
): boolean {
  return documentGroupForSlot(document.slotId) === documentGroupForSlot(slotId)
}

/** Whether a slot takes several files, so its uploads add up instead of replacing. */
export function slotTakesManyFiles(slotId: string): boolean {
  return slotFor(slotId)?.repeatable === true
}

interface StoredDocument {
  slotId: string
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

/**
 * One row per stored file for the CAB file.
 *
 * Several documents share the type OTHER, so the type cannot be what tells them
 * apart: the file itself is. Two rows pointing at the same stored file are the same
 * document however they got there.
 */
export function distinctDocuments<T extends { fileUrl?: string; fileName?: string | null }>(
  documents: readonly T[],
): T[] {
  const seen = new Set<string>()
  return documents.filter((doc) => {
    const key = doc.fileUrl || doc.fileName || ''
    if (!key) return true
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}
