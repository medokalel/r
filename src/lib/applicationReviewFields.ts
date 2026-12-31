/** How the answers and documents of an application are named and written out on the review page and in its export. */
import { labelFromStampedOriginalName, unstampedOriginalName } from '@/lib/documentSlots'
import type { ApplicationDocument, ApplicationResponse } from '@/lib/api/certificationApplicationApi'
import { REVIEW_SECTIONS } from '@/lib/api/cabApplicationReviewApi'
import { getAuthToken } from '@/lib/authStorage'

function humanize(key: string) {
  const spaced = key.replace(/([A-Z])/g, ' $1')
  return spaced.charAt(0).toUpperCase() + spaced.slice(1)
}

export const HIDDEN_REVIEW_KEYS = new Set([
  'id',
  'applicationId',
  'organizationId',
  'sourceBranchId',
  'createdAt',
  'updatedAt',
  'questionKey',
  'questionType',
  'fileUrl',
  'mimeType',
])

export function fieldLabel(key: string, t: (key: string, options?: { defaultValue?: string }) => string) {
  return t(`cab.applications.review.flow.fields.${key}`, { defaultValue: humanize(key) })
}

function exportValueText(value: unknown, t: (key: string) => string): string {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return t(value ? 'common.yes' : 'common.no')
  if (typeof value === 'number') return String(value)
  if (typeof value === 'string') return value
  if (Array.isArray(value)) {
    if (value.length === 0) return '—'
    return value.map((item) => exportValueText(item, t)).join('\n')
  }
  if (isRecord(value)) {
    const rows = Object.entries(value).filter(
      ([key, item]) => !HIDDEN_REVIEW_KEYS.has(key) && item !== undefined && item !== null && item !== '',
    )
    if (rows.length === 0) return '—'
    return rows.map(([key, item]) => `${fieldLabel(key, t)}: ${exportValueText(item, t)}`).join('\n')
  }
  return String(value)
}

export function applicationExportFields(
  application: ApplicationResponse,
  extras: { statusLabel: string; certificationBody: string; primaryStandard: string; receivedOn: string },
  t: (key: string, options?: { defaultValue?: string }) => string,
) {
  const fields: { label: string; value: string }[] = [
    { label: t('cab.applications.review.summary.client'), value: application.legalInfo?.organizationName || '—' },
    { label: t('accreditation.orderNumber', { defaultValue: 'Order number' }), value: application.orderNumber || application.id },
    { label: t('cab.applications.review.summary.applicationType'), value: application.legalInfo?.requestType ? t(`cab.quotationFlow.requestType.${application.legalInfo.requestType}`, { defaultValue: application.legalInfo.requestType }) : '—' },
    { label: t('cab.applications.review.summary.certificationBody'), value: extras.certificationBody },
    { label: t('cab.applications.review.summary.primaryStandard'), value: extras.primaryStandard },
    { label: t('cab.applications.review.summary.receivedOn'), value: extras.receivedOn },
    { label: t('cab.applicationRegister.columns.status', { defaultValue: 'Status' }), value: extras.statusLabel },
  ]
  REVIEW_SECTIONS.forEach((section) => {
    fields.push({
      label: t(`cab.applications.review.flow.sections.${section}`),
      value: exportValueText(application[section], t),
    })
  })
  return fields
}

export function formatScalar(value: unknown, t: (key: string) => string) {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return t(value ? 'common.yes' : 'common.no')
  return String(value)
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

export function formatFileSize(bytes?: number | null) {
  if (!bytes || bytes <= 0) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/**
 * What each stored document type is called on the review page. These are the five
 * values the server accepts; the document itself is identified by its file name,
 * which is what the row shows first.
 */
const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  NATIONAL_ADDRESS_CERTIFICATE: 'National address certificate',
  ACTIVITY_LICENSE: 'Activity licence',
  TAX_CARD: 'Tax card',
  COMMERCIAL_REGISTER: 'Commercial register',
  OTHER: 'Other document',
  // Values older requests were saved with.
  QUALITY_MANUAL: 'Quality manual',
  ORGANIZATION_CHART: 'Organizational structure',
  CONSULTANT_CV: 'Consultant CV',
  AUTHORIZATION_LETTER: 'Authorization letter',
}

function formatDocumentType(type?: string | null) {
  if (!type) return '—'
  const known = DOCUMENT_TYPE_LABELS[type]
  if (known) return known
  // A type this build has not seen yet still reads as words rather than an enum.
  return type
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
}

export function documentName(doc: ApplicationDocument) {
  return (
    unstampedOriginalName(doc.originalName, doc.documentType) ||
    doc.fileName ||
    formatDocumentType(doc.documentType)
  )
}

/** The document's own name: the label stored with it, else its type. */
export function documentLabel(doc: ApplicationDocument) {
  return (
    labelFromStampedOriginalName(doc.originalName, doc.documentType) ??
    formatDocumentType(doc.documentType)
  )
}

export function resolveFileUrl(url?: string | null) {
  if (!url) return ''
  if (/^(https?:|blob:|data:)/i.test(url)) return url
  if (url.startsWith('/')) return `${window.location.origin}${url}`
  return url
}

export function isPreviewable(doc: ApplicationDocument) {
  const mime = doc.mimeType ?? ''
  const url = doc.fileUrl ?? ''
  return mime.includes('pdf') || mime.startsWith('image/') || /\.(pdf|png|jpe?g|gif|webp)(\?|$)/i.test(url)
}

export function asDocuments(value: unknown): ApplicationDocument[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is ApplicationDocument => isRecord(item) && Boolean(item.fileUrl || item.fileName || item.originalName))
}

export function openDocument(doc: ApplicationDocument) {
  const url = resolveFileUrl(doc.fileUrl)
  if (url) window.open(url, '_blank', 'noopener,noreferrer')
}

export async function fetchDocumentBlob(url: string): Promise<Blob> {
  const headers = new Headers()
  const token = getAuthToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  const response = await fetch(url, { headers })
  if (!response.ok) throw new Error(String(response.status))
  return response.blob()
}

export function hasVisibleReviewFields(value: unknown): boolean {
  if (value == null || value === '') return false
  if (!isRecord(value)) return true
  return Object.entries(value).some(
    ([key, item]) => !HIDDEN_REVIEW_KEYS.has(key) && item !== undefined && item !== null && item !== '',
  )
}
