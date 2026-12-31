import type { UploadedDocumentFile } from '@/components/dashboard/DocumentUploadField'
import type { ApplicationDocumentEntry } from '@/components/dashboard/entityData/applicationTypes'
import { unstampedOriginalName } from '@/lib/documentSlots'
import { formatFileSize } from '@/lib/files'

/** One uploaded file as a row of an upload field, with the day and time it was uploaded. */
export const uploadedDocumentFile = (doc: ApplicationDocumentEntry, language: string): UploadedDocumentFile => ({
  id: doc.localId,
  name: unstampedOriginalName(doc.originalName, doc.documentType) || doc.fileName,
  sizeLabel: formatFileSize(doc.fileSize),
  dateLabel: doc.uploadedAt ? new Date(doc.uploadedAt).toLocaleString(language, { dateStyle: 'medium', timeStyle: 'short' }) : undefined,
  url: doc.fileUrl,
})
