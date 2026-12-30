import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { formatCertificateDate } from '@/lib/clientCertificates'
import { CabLayout } from '@/components/layout/CabLayout'
import { CabHeader } from '@/components/dashboard/cab/CabHeader'
import {
  distinctDocuments,
  labelFromStampedOriginalName,
  unstampedOriginalName,
} from '@/lib/documentSlots'
import { ApplicationSummaryCard } from '@/components/dashboard/cab/ApplicationSummaryCard'
import { isQuotationReviewComplete } from '@/lib/api/cabApplicationQuotationApi'
import { ApplicationPicker } from '@/components/dashboard/cab/ApplicationPicker'
import { WorkflowProgressCard } from '@/components/dashboard/cab/WorkflowProgressCard'
import { DashboardTourStep } from '@/components/dashboard/DashboardTourStep'
import { Button } from '@/components/ui/Button'
import { Checkbox } from '@/components/ui/Checkbox'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { SelectField } from '@/components/ui/Select'
import { Textarea } from '@/components/ui/TextField'
import { FormLabel } from '@/components/ui/FormField'
import { ApplicationFeedbackChat, FlagContext, FlagToggle } from '@/components/dashboard/ApplicationFeedbackChat'
import { sendFeedback } from '@/lib/api/applicationFeedbackApi'
import {
  AppIcon,
  CommentIcon,
  CorrectiveActionIcon,
  DownloadIcon,
  ExportIcon,
  EyeIcon,
  FileTextIcon,
  HistoryIcon,
  RefreshIcon,
} from '@/components/icons'
import { useApplicationReviewTourSteps } from '@/config/applicationReviewTourSteps'
import { displaySpecAnswer } from '@/components/dashboard/entityData/applicationSampleFill'
import { getUserErrorMessage } from '@/lib/errorMessages'
import { toast } from '@/lib/toast'
import { keepMine } from '@/lib/keepMine'
import { useLive } from '@/lib/live'
import type { ApplicationDocument, ApplicationResponse } from '@/lib/api/certificationApplicationApi'
import {
  REVIEW_SECTIONS,
  SECTION_STATUSES,
  applyAllSectionReviews,
  createSectionComment,
  decodeSectionComment,
  getCabApplication,
  listApplicationComments,
  listSectionReviews,
  persistSectionReviewStatus,
  startCabApplicationReview,
  updateCabApplicationStatus,
  type ApplicationComment,
  type ReviewSectionKey,
  type SectionStatus,
} from '@/lib/api/cabApplicationReviewApi'
import { getCabDisplayName } from '@/lib/api/cabApi'
import { createCabInformationRequired } from '@/lib/api/cabApplicationInformationRequiredApi'
import {
  dueDateOnlyOneWeekFromRequestedOn,
  syncReviewSectionWithInformationRequired,
  syncReviewSectionsWithInformationRequired,
} from '@/lib/api/irReviewSectionSync'
import { APPLICATION_STATUS_LABEL_KEYS, APPLICATION_STATUS_STYLES } from '@/lib/applicationStatus'
import { getAuthToken } from '@/lib/authStorage'
import {
  ROUTES,
  cabApplicationInformationRequiredPath,
  cabApplicationQuotationPath,
  cabApplicationReviewPath,
  cabApplicationTechnicalFeasibilityPath,
} from '@/lib/routes'
import { useCabApplicationWorkflow } from '@/lib/api/cabWorkflowReality'
import { downloadFieldsDocument } from '@/lib/tableTools'
import { useFitScale } from '@/lib/useFitScale'
import { cn } from '@/lib/utils'
import { ScrollLock } from '@/components/ui/ScrollLock'
import { InPlan, May } from '@/components/auth/InPlan'
import { useHasModule, useMay } from '@/lib/subscription/store'

const cardClassName = 'rounded-[16px] border border-[#ececec] bg-white'
const MAX_COMMENT = 4900

type TabKey =
  | 'applicationDetails'
  | 'reviewChecklist'
  | 'documents'
  | 'reviewComments'
  | 'internalComments'
  | 'history'

const TABS: TabKey[] = [
  'applicationDetails',
  'reviewChecklist',
  'documents',
  'reviewComments',
  'internalComments',
  'history',
]

/** Mirrors the client-side quotation rejection rule: a decision carries a reason. */
const REJECT_REASON_MIN_LENGTH = 10

function stripNumberedTitle(title: string) {
  return title.replace(/^\d+\.\s*/, '')
}

const TAB_LABEL_KEYS: Record<TabKey, string> = {
  applicationDetails: 'cab.applications.review.tabs.applicationDetails',
  reviewChecklist: 'cab.applications.review.tabs.reviewChecklist',
  documents: 'cab.applications.review.tabs.documents',
  reviewComments: 'cab.applications.review.tabs.reviewComments',
  internalComments: 'cab.applications.review.tabs.internalComments',
  history: 'cab.applications.review.tabs.history',
}

const STATUS_COLORS: Record<SectionStatus, string> = {
  complete: '#22c55e',
  partiallyComplete: '#f59e0b',
  incomplete: '#e74c3c',
  notApplicable: '#9ca3af',
}

function StatusPill({ status }: { status: SectionStatus | null }) {
  const { t } = useTranslation()
  if (!status) {
    return <span className="text-[12px] text-neutral-400">{t('cab.applications.review.flow.notReviewed')}</span>
  }
  const color = STATUS_COLORS[status]
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold" style={{ color }}>
      <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden />
      {t(`cab.applications.review.checklist.status.${status}`)}
    </span>
  )
}

function latestCommentText(list: ApplicationComment[] = []): string {
  for (let i = list.length - 1; i >= 0; i--) {
    const text = decodeSectionComment(list[i].content).text.trim()
    if (text) return text
  }
  return ''
}

function humanize(key: string) {
  const spaced = key.replace(/([A-Z])/g, ' $1')
  return spaced.charAt(0).toUpperCase() + spaced.slice(1)
}

function Chevron() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="shrink-0 text-neutral-400 rtl-flip">
      <path d="M9 18L15 12L9 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

const HIDDEN_REVIEW_KEYS = new Set([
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

function fieldLabel(key: string, t: (key: string, options?: { defaultValue?: string }) => string) {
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

function applicationExportFields(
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

function formatScalar(value: unknown, t: (key: string) => string) {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return t(value ? 'common.yes' : 'common.no')
  return String(value)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function IafCodeList({ codes }: { codes: unknown }) {
  const { t } = useTranslation()
  if (!Array.isArray(codes) || codes.length === 0) return <span>—</span>
  return (
    <div className="flex flex-wrap gap-1.5">
      {codes.map((item, index) => {
        const code = isRecord(item) ? String(item.code ?? '—') : String(item)
        const critical = isRecord(item) ? Boolean(item.critical) : false
        return (
          <span
            key={`${code}-${index}`}
            className={cn(
              'inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold',
              critical ? 'bg-[#fde8e8] text-[#e74c3c]' : 'bg-[#e8edfc] text-[#1236a3]',
            )}
          >
            {code}
            <span className="ms-1 font-medium opacity-80">
              · {t(critical ? 'cab.applications.review.flow.criticalYes' : 'cab.applications.review.flow.criticalNo')}
            </span>
          </span>
        )
      })}
    </div>
  )
}

function SectorCards({ sectors }: { sectors: unknown }) {
  const { t } = useTranslation()
  if (!Array.isArray(sectors) || sectors.length === 0) return <p className="text-[13px] text-neutral-500">—</p>
  return (
    <div className="flex flex-col gap-2">
      {sectors.map((sector, index) => {
        const record: Record<string, unknown> = isRecord(sector) ? sector : { sectorName: sector }
        return (
          <div key={index} className="rounded-[10px] border border-[#f0f0f0] bg-[#fafafa] px-3 py-2.5">
            <p className="text-[13px] font-semibold capitalize text-[#000000]">
              {formatScalar(record.sectorName, t)}
            </p>
            <div className="mt-1.5">
              <IafCodeList codes={record.iafCodes} />
            </div>
          </div>
        )
      })}
    </div>
  )
}

function AnswerList({ answers }: { answers: unknown }) {
  const { t } = useTranslation()
  if (!Array.isArray(answers) || answers.length === 0) return <p className="text-[13px] text-neutral-500">—</p>
  return (
    <div className="overflow-hidden rounded-[10px] border border-[#ececec]">
      <table className="w-full border-collapse text-start">
        <thead>
          <tr className="bg-[#1236a3] text-[13px] font-semibold text-white">
            <th className="px-3 py-2">{t('cab.applications.review.flow.fields.question')}</th>
            <th className="px-3 py-2">{t('cab.applications.review.flow.fields.answer')}</th>
          </tr>
        </thead>
        <tbody>
          {answers.map((item, index) => {
            const record: Record<string, unknown> = isRecord(item) ? item : { answer: item }
            const answer = displaySpecAnswer(
              typeof record.questionKey === 'string' ? record.questionKey : undefined,
              record.answer,
            )
            return (
              <tr key={index} className="border-t border-[#ececec] align-top text-[13px]">
                <td className="px-3 py-2 text-[#000000]">{formatScalar(record.questionLabel ?? record.questionKey, t)}</td>
                <td className="px-3 py-2 font-semibold text-[#000000]">{formatScalar(answer, t)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function CurrentSystemList({ systems }: { systems: unknown }) {
  const { t } = useTranslation()
  if (!Array.isArray(systems) || systems.length === 0) return <span>—</span>
  return (
    <div className="flex flex-wrap gap-1.5">
      {systems.map((item, index) => {
        const record: Record<string, unknown> = isRecord(item) ? item : { name: item }
        const label = [record.name, record.code].filter(Boolean).join(' · ') || '—'
        return (
          <span key={index} className="inline-flex rounded-full bg-[#e8edfc] px-2.5 py-1 text-[12px] font-semibold text-[#1236a3]">
            {label}
            {record.certifiedSince ? (
              <span className="ms-1 font-medium text-[#1236a3]/70">
                · {t('cab.applications.review.flow.fields.certifiedSince')} {String(record.certifiedSince)}
              </span>
            ) : null}
          </span>
        )
      })}
    </div>
  )
}

function ReviewValue({ value, fieldKey }: { value: unknown; fieldKey?: string }) {
  const { t } = useTranslation()
  if (fieldKey === 'sectors') return <SectorCards sectors={value} />
  if (fieldKey === 'answers') return <AnswerList answers={value} />
  if (fieldKey === 'currentSystems') return <CurrentSystemList systems={value} />
  if (fieldKey === 'iafCodes') return <IafCodeList codes={value} />
  if (fieldKey === 'documents' || (Array.isArray(value) && asDocuments(value).length > 0 && asDocuments(value).length === value.length)) {
    return <DocumentFileList documents={asDocuments(value)} />
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return <span>—</span>
    if (value.every((item) => item == null || typeof item !== 'object')) {
      return <span>{value.map((item) => formatScalar(item, t)).join(', ')}</span>
    }
    return (
      <div className="flex flex-col gap-3">
        {value.map((item, index) => (
          <div key={index} className="rounded-[12px] border border-[#ececec] bg-white p-4">
            {isRecord(item) ? <Entries data={item} /> : <p className="text-[13px]">{formatScalar(item, t)}</p>}
          </div>
        ))}
      </div>
    )
  }
  if (isRecord(value)) return <Entries data={value} />
  if (typeof value === 'string' && value.includes('/uploads/')) {
    return <DocumentFileList documents={[{ id: value, fileUrl: value, originalName: fieldLabel(fieldKey ?? 'documents', t) } as ApplicationDocument]} />
  }
  return <span>{formatScalar(value, t)}</span>
}

function Entries({ data, section }: { data: Record<string, unknown>; section?: string }) {
  const { t } = useTranslation()
  const rows = Object.entries(data).filter(
    ([key, value]) => !HIDDEN_REVIEW_KEYS.has(key) && value !== undefined && value !== null && value !== '',
  )
  if (rows.length === 0) {
    return <p className="text-[13px] text-neutral-500">{t('cab.applications.review.flow.noSectionData')}</p>
  }
  return (
    <dl className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
      {rows.map(([key, value]) => {
        const wide = key === 'sectors' || key === 'answers' || key === 'currentSystems' || Array.isArray(value) || isRecord(value) || String(value).includes('/uploads/')
        return (
          <div key={key} className={cn('min-w-0', wide && 'sm:col-span-2')}>
            <dt className="flex items-center justify-between gap-2 text-[12px] font-bold text-[#000000]">
              {fieldLabel(key, t)}
              {section && <FlagToggle fieldKey={`${section}.${key}`} />}
            </dt>
            <dd className="mt-1.5 break-words text-[13px] text-[#000000]">
              <ReviewValue value={value} fieldKey={key} />
            </dd>
          </div>
        )
      })}
    </dl>
  )
}

function formatFileSize(bytes?: number | null) {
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

function documentName(doc: ApplicationDocument) {
  return (
    unstampedOriginalName(doc.originalName, doc.documentType) ||
    doc.fileName ||
    formatDocumentType(doc.documentType)
  )
}

/** The document's own name: the label stored with it, else its type. */
function documentLabel(doc: ApplicationDocument) {
  return (
    labelFromStampedOriginalName(doc.originalName, doc.documentType) ??
    formatDocumentType(doc.documentType)
  )
}

function resolveFileUrl(url?: string | null) {
  if (!url) return ''
  if (/^(https?:|blob:|data:)/i.test(url)) return url
  if (url.startsWith('/')) return `${window.location.origin}${url}`
  return url
}

function isPreviewable(doc: ApplicationDocument) {
  const mime = doc.mimeType ?? ''
  const url = doc.fileUrl ?? ''
  return mime.includes('pdf') || mime.startsWith('image/') || /\.(pdf|png|jpe?g|gif|webp)(\?|$)/i.test(url)
}

function asDocuments(value: unknown): ApplicationDocument[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is ApplicationDocument => isRecord(item) && Boolean(item.fileUrl || item.fileName || item.originalName))
}

function openDocument(doc: ApplicationDocument) {
  const url = resolveFileUrl(doc.fileUrl)
  if (url) window.open(url, '_blank', 'noopener,noreferrer')
}

async function fetchDocumentBlob(url: string): Promise<Blob> {
  const headers = new Headers()
  const token = getAuthToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  const response = await fetch(url, { headers })
  if (!response.ok) throw new Error(String(response.status))
  return response.blob()
}

function DocumentFileList({ documents }: { documents: ApplicationDocument[] }) {
  const { t, i18n } = useTranslation()
  const [preview, setPreview] = useState<ApplicationDocument | null>(null)
  const [blobUrl, setBlobUrl] = useState('')
  const [previewLoading, setPreviewLoading] = useState(false)

  useEffect(() => {
    if (!preview?.fileUrl) {
      setBlobUrl('')
      return
    }
    let objectUrl = ''
    let cancelled = false
    setPreviewLoading(true)
    fetchDocumentBlob(resolveFileUrl(preview.fileUrl))
      .then((blob) => {
        if (cancelled) return
        objectUrl = URL.createObjectURL(blob)
        setBlobUrl(objectUrl)
      })
      .catch(() => {
        if (!cancelled) {
          setPreview(null)
          openDocument(preview)
        }
      })
      .finally(() => {
        if (!cancelled) setPreviewLoading(false)
      })
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [preview])

  if (documents.length === 0) {
    return <p className="text-[13px] text-neutral-500">{t('cab.applications.review.flow.noSectionData')}</p>
  }

  const previewUrl = blobUrl
  const previewImage = Boolean(
    preview?.mimeType?.startsWith('image/') || /\.(png|jpe?g|gif|webp)(\?|$)/i.test(preview?.fileUrl ?? ''),
  )

  const downloadDocument = async (doc: ApplicationDocument) => {
    const url = resolveFileUrl(doc.fileUrl)
    if (!url) return
    try {
      const blob = await fetchDocumentBlob(url)
      const href = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = href
      link.download = documentName(doc)
      link.click()
      URL.revokeObjectURL(href)
    } catch {
      openDocument(doc)
    }
  }

  return (
    <>
      <ul className="flex flex-col gap-3">
        {distinctDocuments(documents).map((doc, index) => {
          const url = resolveFileUrl(doc.fileUrl)
          return (
            <li
              key={`${url || doc.fileName || index}`}
              className="flex flex-wrap items-center gap-3 rounded-[12px] border border-[#ececec] bg-[#fafafa] px-4 py-3"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-[#e8edfc] text-[#1236a3]">
                <AppIcon icon={FileTextIcon} size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-[#000000]">{documentName(doc)}</p>
                <p className="text-[11px] text-neutral-500">
                  {documentLabel(doc)}
                  {' · '}
                  {formatFileSize(doc.fileSize)}
                  {doc.uploadedAt ? ` · ${new Date(doc.uploadedAt).toLocaleString(i18n.language)}` : ''}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  variant="outline"
                  icon={<AppIcon icon={EyeIcon} size={18} />}
                  disabled={!url}
                  onClick={() => (isPreviewable(doc) ? setPreview(doc) : openDocument(doc))}
                  className="h-11 px-4 text-[14px] font-medium">
                  {t('common.view')}
                </Button>
                <Button
                  variant="outline"
                  icon={<AppIcon icon={DownloadIcon} size={18} />}
                  disabled={!url}
                  onClick={() => void downloadDocument(doc)}
                  className="h-11 px-4 text-[14px] font-medium">
                  {t('common.download')}
                </Button>
              </div>
            </li>
          )
        })}
      </ul>
      {preview ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={documentName(preview)}
          onClick={() => setPreview(null)}
        >
          <ScrollLock />
          <div
            className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-[16px] bg-white shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-[#ececec] px-4 py-3">
              <p className="min-w-0 truncate text-[14px] font-semibold">{documentName(preview)}</p>
              <div className="flex shrink-0 items-center gap-2">
                <Button variant="outline" onClick={() => openDocument(preview)} className="h-11 px-4 text-[14px] font-medium">
                  {t('common.view')}
                </Button>
                <Button variant="outline" onClick={() => setPreview(null)} className="h-11 px-4 text-[14px] font-medium">
                  {t('common.close')}
                </Button>
              </div>
            </div>
            <div className="flex min-h-[60vh] items-center justify-center bg-[#f5f5f5]">
              {previewLoading ? (
                <p className="text-[13px] text-neutral-500">{t('common.loading')}</p>
              ) : previewUrl && previewImage ? (
                <img src={previewUrl} alt={documentName(preview)} className="mx-auto max-h-[75vh] max-w-full object-contain" />
              ) : previewUrl ? (
                <iframe title={documentName(preview)} src={previewUrl} className="h-[75vh] w-full border-0 bg-white" />
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}

function ReviewDonut({ percent }: { percent: number }) {
  const radius = 36
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (percent / 100) * circumference
  return (
    <div className="relative flex size-20 shrink-0 items-center justify-center">
      <svg width="80" height="80" viewBox="0 0 80 80" className="-rotate-90">
        <circle cx="40" cy="40" r={radius} fill="none" stroke="#ececec" strokeWidth="8" />
        <circle
          cx="40"
          cy="40"
          r={radius}
          fill="none"
          stroke="#16a34a"
          strokeWidth="8"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </svg>
      <span className="absolute text-[16px] font-bold text-[#16a34a]">{percent}%</span>
    </div>
  )
}

function hasVisibleReviewFields(value: unknown): boolean {
  if (value == null || value === '') return false
  if (!isRecord(value)) return true
  return Object.entries(value).some(
    ([key, item]) => !HIDDEN_REVIEW_KEYS.has(key) && item !== undefined && item !== null && item !== '',
  )
}

function SectionData({ value, section }: { value: unknown; section?: ReviewSectionKey }) {
  const { t } = useTranslation()
  if (section === 'documents' || (Array.isArray(value) && asDocuments(value).length > 0 && asDocuments(value).length === value.length)) {
    return (
      <div className="flex flex-col gap-2">
        {section && <FlagToggle fieldKey={section} />}
        <DocumentFileList documents={asDocuments(value)} />
      </div>
    )
  }
  if (Array.isArray(value) && value.length > 0) {
    const items = value.filter(hasVisibleReviewFields)
    if (items.length === 0) {
      return <p className="text-[13px] text-neutral-500">{t('cab.applications.review.flow.noSectionData')}</p>
    }
    return (
      <div className="flex flex-col gap-4">
        {section && <FlagToggle fieldKey={section} />}
        {items.map((item, index) => (
          <div key={index} className="rounded-[12px] border border-[#ececec] p-4">
            <Entries data={typeof item === 'object' && item ? (item as Record<string, unknown>) : { value: item }} />
          </div>
        ))}
      </div>
    )
  }
  if (value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length > 0) {
    return <Entries data={value as Record<string, unknown>} section={section} />
  }
  return <p className="text-[13px] text-neutral-500">{t('cab.applications.review.flow.noSectionData')}</p>
}

function ReviewFlow({ applicationId }: { applicationId: string }) {
  const { t, i18n } = useTranslation()
  const has = useHasModule()
  const mayDecide = useMay()('decideApplication')
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const clientId = searchParams.get('clientId') ?? undefined
  const scale = useFitScale()
  const tourSteps = useApplicationReviewTourSteps()
  const [application, setApplication] = useState<ApplicationResponse | null>(null)
  const [certificationBody, setCertificationBody] = useState('—')
  useEffect(() => {
    void getCabDisplayName().then((name) => { if (name) setCertificationBody(name) })
  }, [])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [comments, setComments] = useState<ApplicationComment[]>([])
  const [commentsLoading, setCommentsLoading] = useState(true)
  const [commentsError, setCommentsError] = useState(false)
  const [activeTab, setActiveTab] = useState<TabKey>('applicationDetails')
  const [sectionIndex, setSectionIndex] = useState(0)
  const [status, setStatus] = useState<SectionStatus | ''>('')
  const [text, setText] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [deciding, setDeciding] = useState<'approve' | 'reject' | null>(null)
  const [reviewDecision, setReviewDecision] = useState('technicalFeasibility')
  const [rejectOpen, setRejectOpen] = useState(false)
  // Fields the reviewer ticked as wrong ("section.field"); they go to the client with the rejection.
  const [flagged, setFlagged] = useState<Set<string>>(new Set())
  const toggleFlag = (key: string) =>
    setFlagged((previous) => {
      const next = new Set(previous)
      if (!next.delete(key)) next.add(key)
      return next
    })
  const [rejectReason, setRejectReason] = useState('')
  // Finding 9: a section comment becomes a client request only when the reviewer asks for it.
  const [alsoRequestInformation, setAlsoRequestInformation] = useState(false)
  const [sectionStatuses, setSectionStatuses] = useState<Partial<Record<ReviewSectionKey, SectionStatus>>>({})

  const loadComments = useCallback(async () => {
    try {
      const list = await listApplicationComments(applicationId)
      setComments(list)
      setCommentsError(false)
      return list
    } catch {
      setCommentsError(true)
      return [] as ApplicationComment[]
    } finally {
      setCommentsLoading(false)
    }
  }, [applicationId])

  useEffect(() => {
    let cancelled = false
    getCabApplication(applicationId)
      .then((data) => !cancelled && setApplication(data))
      .catch((e) => !cancelled && setLoadError(getUserErrorMessage(e, t, { fallbackKey: 'cab.applications.review.flow.loadError' })))
      .finally(() => !cancelled && setLoading(false))
    loadComments()
    listSectionReviews(applicationId).then((reviews) => {
      if (cancelled) return
      setSectionStatuses(reviews)
      syncReviewSectionsWithInformationRequired(applicationId, reviews)
    })
    return () => {
      cancelled = true
    }
  }, [applicationId, loadComments, t])

  useLive(async () => {
    if (!application || saving || deciding) return
    const [now, reviews] = await Promise.all([getCabApplication(applicationId), listSectionReviews(applicationId), loadComments()])
    setApplication(now)
    setSectionStatuses(reviews)
  })

  const bySection = useMemo(() => {
    const map = new Map<ReviewSectionKey, ApplicationComment[]>()
    comments.forEach((c) => c.sectionKey && map.set(c.sectionKey, [...(map.get(c.sectionKey) ?? []), c]))
    return map
  }, [comments])

  const shown = useRef<{ index: number; status: SectionStatus | ''; text: string } | null>(null)
  const applySectionDraft = useCallback(
    (index: number, list: ApplicationComment[], statuses: Partial<Record<ReviewSectionKey, SectionStatus>>) => {
      const key = REVIEW_SECTIONS[index]
      const next = { index, status: statuses[key] ?? ('' as const), text: latestCommentText(list.filter((comment) => comment.sectionKey === key)) }
      const was = shown.current
      shown.current = next
      // The same section read again: a colleague's review shows, what is being written here stays.
      const here = was?.index === index
      setStatus((mine) => (here ? keepMine(was.status, mine, next.status) : next.status))
      setText((mine) => (here ? keepMine(was.text, mine, next.text) : next.text))
    },
    [],
  )

  useEffect(() => {
    if (commentsLoading) return
    applySectionDraft(sectionIndex, comments, sectionStatuses)
  }, [applySectionDraft, comments, commentsLoading, sectionIndex, sectionStatuses])

  const workflowSteps = useCabApplicationWorkflow(t, {
    applicationId,
    orderNumber: application?.orderNumber,
    organizationId: application?.organizationId,
    status: application?.status,
  })

  if (loading) return <p className="p-6 text-[14px] text-neutral-500">{t('common.loading')}</p>
  if (loadError || !application) {
    return (
      <p role="alert" className="p-6 text-[14px] text-error-500">
        {loadError ?? t('cab.applications.review.flow.loadError')}
      </p>
    )
  }

  const section = REVIEW_SECTIONS[sectionIndex]
  const isLast = sectionIndex === REVIEW_SECTIONS.length - 1
  const statusError = submitted && !status
  const textError = submitted && !text.trim()
  const applicationNumber = application.orderNumber ?? application.id
  const clientName = application.legalInfo?.organizationName || '—'
  const applicationType = application.legalInfo?.requestType || '—'
  const primaryStandard =
    application.certificates?.[0]?.certificateName || application.certificates?.[0]?.certificateCode || '—'
  const statusKey = APPLICATION_STATUS_LABEL_KEYS[application.status] ?? 'submitted'
  const statusLabel = t(`cab.applicationRegister.status.${statusKey}`)
  const statusClassName = APPLICATION_STATUS_STYLES[application.status] ?? APPLICATION_STATUS_STYLES.SUBMITTED
  // Findings 1, 4, 5 & #10: completeness approval requires all 7 sections to be reviewed (complete or N/A).
  const reviewedSectionsCount = REVIEW_SECTIONS.filter((key) => Boolean(sectionStatuses[key])).length
  const allSectionsComplete = isQuotationReviewComplete('UNDER_REVIEW', sectionStatuses) &&
    REVIEW_SECTIONS.some((key) => sectionStatuses[key] === 'complete')
  const inReview = application.status === 'SUBMITTED' || application.status === 'UNDER_REVIEW'
  const canApprove = inReview && allSectionsComplete
  const canReject = inReview
  const canSendToFeasibility =
    mayDecide && ((application.status === 'UNDER_REVIEW' && allSectionsComplete) || application.status === 'APPROVED')
  const rejectReasonTooShort = rejectReason.trim().length < REJECT_REASON_MIN_LENGTH
  const receivedOn = application.submittedAt || application.createdAt
  const documents = application.documents ?? []
  const publicComments = comments.filter((comment) => !comment.isInternal)
  const internalComments = comments.filter((comment) => comment.isInternal)

  const selectSection = (index: number) => {
    setSectionIndex(index)
    applySectionDraft(index, comments, sectionStatuses)
    setSubmitted(false)
  }

  const save = async () => {
    setSubmitted(true)
    if (!status || !text.trim()) return
    setSaving(true)
    try {
      // A decided application is never reopened by saving a section (finding 1): the
      // review starts once, on the first section saved while the application is SUBMITTED.
      if (application.status === 'SUBMITTED') {
        const started = await startCabApplicationReview(applicationId)
        setApplication({ ...application, status: started.status })
      }
      await persistSectionReviewStatus(applicationId, section, status)
      const nextStatuses = { ...sectionStatuses, [section]: status }
      setSectionStatuses(nextStatuses)
      await createSectionComment(applicationId, section, text)
      syncReviewSectionWithInformationRequired(applicationId, section, status === 'partiallyComplete')
      if (status === 'partiallyComplete' && alsoRequestInformation) {
        try {
          await createCabInformationRequired(applicationId, {
            informationItem: text.trim(),
            referenceClause: section,
            dueDate: dueDateOnlyOneWeekFromRequestedOn(new Date().toISOString()),
            priority: 'MEDIUM',
          })
          setAlsoRequestInformation(false)
        } catch (e) {
          // The section review is already saved; tell the reviewer the request did not go out.
          toast.error(getUserErrorMessage(e, t, { fallbackKey: 'cab.applications.review.flow.saveError' }))
        }
      }
      const list = await loadComments()
      if (isLast) {
        setActiveTab('reviewChecklist')
        applySectionDraft(sectionIndex, list, nextStatuses)
      } else {
        setSectionIndex(sectionIndex + 1)
        applySectionDraft(sectionIndex + 1, list, nextStatuses)
      }
      setSubmitted(false)
    } catch (e) {
      toast.error(getUserErrorMessage(e, t, { fallbackKey: 'cab.applications.review.flow.saveError' }))
    } finally {
      setSaving(false)
    }
  }

  const applyDecisionToAllSections = async (nextStatus: SectionStatus, comment: string) => {
    if (application.status === 'SUBMITTED') {
      const started = await startCabApplicationReview(applicationId)
      setApplication({ ...application, status: started.status })
    }
    await applyAllSectionReviews(applicationId, nextStatus, comment)
    const nextStatuses = Object.fromEntries(REVIEW_SECTIONS.map((key) => [key, nextStatus])) as Partial<
      Record<ReviewSectionKey, SectionStatus>
    >
    setSectionStatuses(nextStatuses)
    syncReviewSectionsWithInformationRequired(applicationId, nextStatuses)
    const list = await loadComments()
    applySectionDraft(sectionIndex, list, nextStatuses)
    setStatus(nextStatus)
    setText(latestCommentText(list.filter((commentItem) => commentItem.sectionKey === REVIEW_SECTIONS[sectionIndex])))
  }

  const approveCompleteness = async () => {
    if (!canApprove) return
    setDeciding('approve')
    try {
      if (application.status === 'SUBMITTED') {
        const started = await startCabApplicationReview(applicationId)
        setApplication({ ...application, status: started.status })
      }
      // Finding 4 & #10: preserve the reviewer's saved section statuses/comments and record approval on the application.
      const approved = await updateCabApplicationStatus(
        applicationId,
        'APPROVED',
        t('cab.applications.review.reviewActions.approveNote'),
      )
      setApplication({ ...application, status: approved.status })
      navigate(cabApplicationTechnicalFeasibilityPath(applicationId, clientId))
    } catch (e) {
      toast.error(getUserErrorMessage(e, t, { fallbackKey: 'cab.applications.review.flow.saveError' }))
    } finally {
      setDeciding(null)
    }
  }

  const rejectApplication = async () => {
    if (!canReject) return
    const reason = rejectReason.trim()
    if (reason.length < REJECT_REASON_MIN_LENGTH) return
    setDeciding('reject')
    try {
      await applyDecisionToAllSections('incomplete', reason)
      // Finding 3: the reviewer's reason travels as the status note, which is what the
      // client's status history returns. No fixed text is sent.
      const rejected = await updateCabApplicationStatus(applicationId, 'REJECTED', reason)
      setApplication({ ...application, status: rejected.status })
      // The rejection opens the feedback chat for both sides; the ticked fields travel with the first message.
      await sendFeedback(applicationId, 'cab', reason, [...flagged])
      setFlagged(new Set())
      setActiveTab('reviewComments')
      setRejectOpen(false)
      setRejectReason('')
    } catch (e) {
      toast.error(getUserErrorMessage(e, t, { fallbackKey: 'cab.applications.review.flow.saveError' }))
    } finally {
      setDeciding(null)
    }
  }

  return (
    <FlagContext.Provider value={canReject ? { flagged, toggle: toggleFlag } : null}>
      <DashboardTourStep steps={tourSteps} stepId="header">
        <div>
          <CabHeader title={stripNumberedTitle(t('cab.applications.review.title'))} />
        </div>
      </DashboardTourStep>

      <div className="flex min-w-0 flex-1 overflow-hidden bg-white">
        <div className="flex min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-auto bg-white">
          <div className="flex min-w-0 flex-col gap-4 p-3 sm:gap-5 sm:p-5 lg:p-6">
            <div className="grid min-w-0 grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
              <div className="flex min-w-0 flex-col gap-4 sm:gap-5" style={{ zoom: scale }}>
                <DashboardTourStep steps={tourSteps} stepId="page-header">
                  <div className="flex flex-col gap-4">
                    <nav
                      className="flex min-w-0 flex-wrap items-center gap-2 text-[13px]"
                      aria-label="breadcrumb"
                    >
                      <Link to={ROUTES.workspace} className="font-light text-neutral-400 hover:text-primary">
                        {t('cab.applications.review.breadcrumb.home')}
                      </Link>
                      <Chevron />
                      <span className="font-light text-neutral-400">
                        {t('cab.applications.review.breadcrumb.applications')}
                      </span>
                      <Chevron />
                      <span className="font-light text-neutral-400">{applicationNumber}</span>
                      <Chevron />
                      <span className="font-medium text-neutral-700">
                        {t('cab.applications.review.breadcrumb.current')}
                      </span>
                    </nav>
                    <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
                      <div>
                        <h1 className="text-[28px] font-bold leading-tight text-neutral-900">
                          {stripNumberedTitle(t('cab.applications.review.title'))}
                        </h1>
                        <p className="mt-1 text-[14px] text-neutral-500">{t('cab.applications.review.subtitle')}</p>
                      </div>
                      <div className="flex w-full shrink-0 flex-wrap items-center justify-end gap-3 sm:w-auto">
                        <Button
                          variant="outline"
                          className="w-full sm:w-auto h-11 px-4 text-[14px] font-medium"
                          icon={<AppIcon icon={DownloadIcon} size={18} />}
                          onClick={() =>
                            downloadFieldsDocument(`${applicationNumber}-application.html`, ({ t, lang }) => ({
                              title: `${stripNumberedTitle(t('cab.applications.review.title'))} ${applicationNumber}`,
                              fields: applicationExportFields(
                                application,
                                {
                                  statusLabel: t(`cab.applicationRegister.status.${statusKey}`),
                                  receivedOn: formatCertificateDate(application.submittedAt || application.createdAt, lang),
                                  certificationBody,
                                  primaryStandard,
                                },
                                t,
                              ),
                            }))
                          }
                        >
                          {t('cab.applications.review.actions.downloadApplication')}
                        </Button>
                        <Button
                          variant="primary"
                          className="w-full sm:w-auto h-11 px-4 text-[14px] font-medium"
                          icon={<AppIcon icon={ExportIcon} size={18} />}
                          disabled={!canSendToFeasibility}
                          onClick={() => navigate(cabApplicationTechnicalFeasibilityPath(applicationId, clientId))}
                        >
                          {t('cab.applications.review.actions.sendForTechnicalFeasibility')}
                        </Button>
                      </div>
                    </div>
                  </div>
                </DashboardTourStep>

                <DashboardTourStep steps={tourSteps} stepId="summary-card">
                  <ApplicationSummaryCard
                    applicationNumber={applicationNumber}
                    clientName={clientName}
                    applicationType={applicationType}
                    certificationBody={certificationBody}
                    primaryStandard={primaryStandard}
                    receivedOn={receivedOn}
                    statusLabel={statusLabel}
                    statusClassName={statusClassName}
                  />
                </DashboardTourStep>

                {/* Rejected although every section is complete: the refusal came later, at the certification decision. */}
                {application.status === 'REJECTED' && REVIEW_SECTIONS.every((key) => sectionStatuses[key] === 'complete') && (
                  <p className="rounded-[10px] border border-[#f3c9c4] bg-[rgba(252,234,232,0.5)] px-4 py-3 text-[13px] text-neutral-700">
                    {t('cab.applications.review.rejectedAfterReview', 'The completeness review of this application passed, so every section is complete. It was rejected later, when the certification was refused at the decision stage (see History).')}
                  </p>
                )}

                <DashboardTourStep steps={tourSteps} stepId="tabs">
                  <div className="flex flex-wrap items-center gap-1 border-b border-[#ececec]">
                    {TABS.map((tab) => {
                      const active = activeTab === tab
                      const badge = tab === 'documents' ? documents.length : undefined
                      return (
                        <button
                          key={tab}
                          type="button"
                          aria-selected={active}
                          onClick={() => setActiveTab(tab)}
                          className={cn(
                            'flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-[13px] font-semibold transition-colors',
                            active ? 'border-[#1236a3] text-[#1236a3]' : 'border-transparent text-[#000000] hover:text-[#000000]',
                          )}
                        >
                          {t(TAB_LABEL_KEYS[tab])}
                          {badge !== undefined && <span>({badge})</span>}
                          {tab === 'history' && <AppIcon icon={HistoryIcon} size={13} />}
                        </button>
                      )
                    })}
                  </div>
                </DashboardTourStep>

                {activeTab === 'applicationDetails' && (
                  <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
                    <nav className={cn(cardClassName, 'flex flex-col p-2')} aria-label={t('cab.applications.review.tabs.applicationDetails')}>
                      {REVIEW_SECTIONS.map((key, index) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => selectSection(index)}
                          aria-current={index === sectionIndex ? 'step' : undefined}
                          className={cn(
                            'flex flex-col items-start gap-1 rounded-[10px] px-3 py-2.5 text-start',
                            index === sectionIndex && 'bg-[#eef2fc]',
                          )}
                        >
                          <span className="text-[13px] font-semibold text-[#000000]">
                            {index + 1}. {t(`cab.applications.review.flow.sections.${key}`)}
                          </span>
                          <StatusPill status={sectionStatuses[key] ?? null} />
                        </button>
                      ))}
                    </nav>

                    <section className={cn(cardClassName, 'min-w-0 p-4 sm:p-6')}>
                      <h2 className="mb-4 text-[16px] font-bold text-[#000000]">
                        {t(`cab.applications.review.flow.sections.${section}`)}
                      </h2>
                      <SectionData value={application[section]} section={section} />
                      <div className="mt-6 grid gap-4 border-t border-[#ececec] pt-5">
                        <div>
                          <SelectField
                            id="section-status"
                            label={t('cab.applications.review.flow.statusLabel')}
                            required
                            value={status}
                            disabled={!inReview}
                            onChange={(v) => setStatus(v as SectionStatus)}
                            placeholder={t('cab.applications.review.flow.statusPlaceholder')}
                            options={SECTION_STATUSES.map((s) => ({
                              value: s,
                              label: t(`cab.applications.review.checklist.status.${s}`),
                            }))}
                          />
                          {statusError && (
                            <p className="mt-1 text-small-light text-error-500">{t('cab.applications.review.flow.statusRequired')}</p>
                          )}
                        </div>
                        <div className="space-y-2">
                          <FormLabel htmlFor="section-comment" required>
                            {t('cab.applications.review.flow.commentLabel')}
                          </FormLabel>
                          <Textarea
                            id="section-comment"
                            rows={4}
                            maxLength={MAX_COMMENT}
                            value={text}
                            onChange={(e) => setText(e.target.value)}
                            placeholder={t('cab.applications.review.flow.commentPlaceholder')}
                          />
                          {textError && (
                            <p className="text-small-light text-error-500">{t('cab.applications.review.flow.commentRequired')}</p>
                          )}
                        </div>
                        {status === 'partiallyComplete' && (
                          <label className="flex items-start gap-3 rounded-[10px] border border-[#ececec] bg-[#fafafa] px-3 py-2.5">
                            <Checkbox
                              checked={alsoRequestInformation}
                              onChange={() => setAlsoRequestInformation((value) => !value)}
                              aria-label={t('cab.applications.review.flow.alsoRequestInformation')}
                            />
                            <span className="text-[13px] leading-relaxed text-[#000000]">
                              {t('cab.applications.review.flow.alsoRequestInformation')}
                            </span>
                          </label>
                        )}
                        <div className="flex flex-wrap justify-end gap-3">
                          <Button variant="outline" disabled={saving || sectionIndex === 0} onClick={() => selectSection(sectionIndex - 1)} className="h-11 px-4 text-[14px] font-medium">
                            {t('common.back')}
                          </Button>
                          <Button variant="primary" disabled={saving || !inReview} onClick={() => void save()} className="h-11 px-4 text-[14px] font-medium">
                            {saving
                              ? t('common.saving')
                              : isLast
                                ? t('cab.applications.review.flow.saveFinish')
                                : t('cab.applications.review.flow.saveContinue')}
                          </Button>
                        </div>
                      </div>
                    </section>
                  </div>
                )}

                {activeTab === 'reviewChecklist' && (
                  <DashboardTourStep steps={tourSteps} stepId="checklist-table">
                    <div className="flex flex-col gap-4">
                    <section className={cn(cardClassName, 'min-w-0 overflow-hidden p-3 sm:p-5')}>
                      <div className="mb-4 flex items-center justify-between gap-2">
                        <h2 className="text-[15px] font-bold text-[#000000]">{t('cab.applications.review.checklist.title')}</h2>
                        <Button
                          variant="outline"
                          icon={<AppIcon icon={RefreshIcon} size={18} />}
                          disabled={commentsLoading}
                          onClick={() => {
                            setCommentsLoading(true)
                            void loadComments()
                          }}
                          className="h-11 px-4 text-[14px] font-medium">
                          {t('cab.applications.review.flow.refresh')}
                        </Button>
                      </div>
                      {commentsError ? (
                        <p role="alert" className="text-[13px] text-error-500">
                          {t('cab.applications.review.flow.commentsError')}
                        </p>
                      ) : commentsLoading ? (
                        <p className="text-[13px] text-neutral-500">{t('common.loading')}</p>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full min-w-[720px] table-fixed border-collapse text-start">
                            <colgroup>
                              <col className="w-[5%]" />
                              <col className="w-[20%]" />
                              <col className="w-[18%]" />
                              <col className="w-[57%]" />
                            </colgroup>
                            <thead>
                              <tr className="bg-[#1236a3] text-[13px] font-semibold text-white">
                                <th className="px-3 py-3.5 text-center">{t('cab.applications.review.checklist.columns.number')}</th>
                                <th className="px-4 py-3.5 text-start">{t('cab.applications.review.checklist.columns.area')}</th>
                                <th className="px-4 py-3.5 text-start">{t('cab.applications.review.checklist.columns.status')}</th>
                                <th className="px-4 py-3.5 text-start">{t('cab.applications.review.checklist.columns.comments')}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {REVIEW_SECTIONS.map((key, index) => {
                                const list = bySection.get(key) ?? []
                                return (
                                  <tr key={key} className="border-b border-[#f4f4f4] align-top text-[12px] text-[#000000]">
                                    <td className="px-3 py-3 text-center font-semibold">{index + 1}</td>
                                    <td className="px-4 py-3 font-bold">{t(`cab.applications.review.flow.sections.${key}`)}</td>
                                    <td className="px-4 py-3">
                                      <StatusPill status={sectionStatuses[key] ?? null} />
                                    </td>
                                    <td className="px-4 py-3">
                                      {list.length === 0 ? (
                                        <span className="text-neutral-400">—</span>
                                      ) : (
                                        <ul className="flex flex-col gap-2">
                                          {list.map((c) => (
                                            <li key={c.id} className="break-words">
                                              <p className="whitespace-pre-line">{decodeSectionComment(c.content).text}</p>
                                              <p className="text-[10px] text-neutral-500">
                                                {c.createdBy.fullName} · {new Date(c.createdAt).toLocaleString(i18n.language)}
                                              </p>
                                            </li>
                                          ))}
                                        </ul>
                                      )}
                                    </td>
                                  </tr>
                                )
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </section>

                    {(() => {
                      const scoredStatuses = REVIEW_SECTIONS.map((key) => sectionStatuses[key] ?? null)
                      const scored = scoredStatuses.filter((item): item is SectionStatus => Boolean(item) && item !== 'notApplicable')
                      const completeCount = scored.filter((item) => item === 'complete').length
                      const partialCount = scored.filter((item) => item === 'partiallyComplete').length
                      const reviewPercent = scored.length
                        ? Math.round(((completeCount + partialCount * 0.5) / scored.length) * 100)
                        : 0
                      const summaryKey =
                        scored.length === 0
                          ? 'emptySummary'
                          : completeCount === scored.length
                            ? 'completeSummary'
                            : reviewPercent >= 50
                              ? 'partialSummary'
                              : 'incompleteSummary'
                      const latestComment = [...comments].sort(
                        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
                      )[0]
                      const commentPreview = comments.slice(-3).reverse()
                      const validDocs = documents.filter((doc) => Boolean(doc.fileUrl))
                      const pendingDocs = documents.filter((doc) => !doc.fileUrl)

                      const applyDecision = (value: string) => {
                        setReviewDecision(value)
                        if (value === 'technicalFeasibility') {
                          navigate(cabApplicationTechnicalFeasibilityPath(applicationId, clientId))
                        } else if (value === 'informationRequired') {
                          navigate(cabApplicationInformationRequiredPath(applicationId, clientId))
                        } else if (value === 'quotation') {
                          navigate(cabApplicationQuotationPath(applicationId, clientId))
                        }
                      }

                      return (
                        <>
                          <div className="flex flex-wrap items-center gap-4 px-1 text-[11px] font-semibold text-[#000000]">
                            {SECTION_STATUSES.map((item) => (
                              <span key={item} className="inline-flex items-center gap-1.5">
                                <span className="size-2.5 rounded-full" style={{ backgroundColor: STATUS_COLORS[item] }} />
                                {t(`cab.applications.review.checklist.status.${item}`)}
                              </span>
                            ))}
                          </div>

                          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                            <section className={cn(cardClassName, 'p-4 sm:p-5')}>
                              <h3 className="text-[14px] font-bold text-[#000000]">{t('cab.applications.review.overallReview.title')}</h3>
                              <div className="mt-4 flex items-start gap-3">
                                <ReviewDonut percent={reviewPercent} />
                                <p className="text-[12px] leading-relaxed text-[#000000]">
                                  {t(`cab.applications.review.overallReview.${summaryKey}`)}
                                </p>
                              </div>
                              <div className="mt-5">
                                <SelectField
                                  id="review-decision"
                                  label={t('cab.applications.review.overallReview.decisionLabel')}
                                  value={reviewDecision}
                                  disabled={!canSendToFeasibility}
                                  onChange={applyDecision}
                                  options={[
                                    {
                                      value: 'technicalFeasibility',
                                      label: t('cab.applications.review.overallReview.decisions.technicalFeasibility'),
                                    },
                                    {
                                      value: 'informationRequired',
                                      label: t('cab.applications.review.overallReview.decisions.informationRequired'),
                                    },
                                    {
                                      value: 'quotation',
                                      label: t('cab.applications.review.overallReview.decisions.quotation'),
                                    },
                                    {
                                      value: 'hold',
                                      label: t('cab.applications.review.overallReview.decisions.hold'),
                                    },
                                  ].filter((o) => (o.value !== 'informationRequired' || has('APPLICATIONS_INFORMATION')) && (o.value !== 'quotation' || has('QUOTATIONS')))}
                                />
                              </div>
                            </section>

                            <section className={cn(cardClassName, 'p-4 sm:p-5')}>
                              <div className="flex items-center justify-between gap-2">
                                <h3 className="text-[14px] font-bold text-[#000000]">{t('cab.applications.review.reviewerComments.title')}</h3>
                                <button
                                  type="button"
                                  onClick={() => setActiveTab('internalComments')}
                                  className="text-[11px] font-semibold text-[#1236a3] hover:underline"
                                >
                                  {t('cab.applications.review.reviewerComments.addInternal')}
                                </button>
                              </div>
                              <div className="mt-4 rounded-[10px] border border-[#fde3a7] bg-[#fff7e6] px-3 py-3">
                                <p className="text-[12px] font-bold text-[#000000]">{t('cab.applications.review.reviewerComments.alertTitle')}</p>
                                {commentPreview.length === 0 ? (
                                  <p className="mt-2 text-[12px] text-[#000000]">{t('cab.applications.review.reviewerComments.empty')}</p>
                                ) : (
                                  <ul className="mt-2 list-disc space-y-1 ps-4 text-[12px] text-[#000000]">
                                    {commentPreview.map((comment) => (
                                      <li key={comment.id}>{decodeSectionComment(comment.content).text}</li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                              {latestComment && (
                                <div className="mt-4 flex items-start gap-2">
                                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#7c3aed] text-[10px] font-bold text-white">
                                    {latestComment.createdBy.fullName
                                      .split(' ')
                                      .map((part) => part[0])
                                      .join('')
                                      .slice(0, 2)
                                      .toUpperCase()}
                                  </span>
                                  <div>
                                    <p className="text-[12px] font-bold text-[#000000]">{latestComment.createdBy.fullName}</p>
                                    <p className="text-[10px] text-neutral-500">
                                      {new Date(latestComment.createdAt).toLocaleString(i18n.language)}
                                    </p>
                                  </div>
                                </div>
                              )}
                              <p className="mt-3 text-[12px] text-[#000000]">{t('cab.applications.review.reviewerComments.waitingNote')}</p>
                            </section>

                            <section className={cn(cardClassName, 'p-4 sm:p-5')}>
                              <div className="flex items-center justify-between gap-2">
                                <h3 className="text-[14px] font-bold text-[#000000]">{t('cab.applications.review.documentsOverview.title')}</h3>
                                <button
                                  type="button"
                                  onClick={() => setActiveTab('documents')}
                                  className="text-[11px] font-semibold text-[#1236a3] hover:underline"
                                >
                                  {t('cab.applications.review.documentsOverview.viewAll')}
                                </button>
                              </div>
                              <ul className="mt-4 flex flex-col gap-2.5">
                                {documents.length === 0 ? (
                                  <li className="text-[12px] text-neutral-500">{t('cab.applications.review.flow.noSectionData')}</li>
                                ) : (
                                  documents.slice(0, 6).map((doc, index) => (
                                    <li key={`${doc.fileUrl ?? doc.fileName ?? index}`} className="flex items-start justify-between gap-3 text-[12px]">
                                      <span className="min-w-0">
                                        <span className="block font-semibold text-[#000000]">{documentName(doc)}</span>
                                        <span className="text-[11px] text-neutral-500">{formatFileSize(doc.fileSize)}</span>
                                      </span>
                                      {doc.fileUrl ? (
                                        <button
                                          type="button"
                                          onClick={() => openDocument(doc)}
                                          className="shrink-0 font-semibold text-[#1236a3] hover:underline"
                                        >
                                          {t('common.view')}
                                        </button>
                                      ) : (
                                        <span className="shrink-0 font-semibold text-[#d97706]">
                                          {t('cab.applications.review.documentsOverview.pending')}
                                        </span>
                                      )}
                                    </li>
                                  ))
                                )}
                              </ul>
                              <p className="mt-4 text-[11px] font-semibold text-[#000000]">
                                {t('cab.applications.review.documentsOverview.total')}: {documents.length}
                                {' · '}
                                {t('cab.applications.review.documentsOverview.valid')}: {validDocs.length}
                                {' · '}
                                {t('cab.applications.review.documentsOverview.pending')}: {pendingDocs.length}
                              </p>
                            </section>
                          </div>

                          <div className="flex items-start gap-3 rounded-[12px] border border-[#dbe7ff] bg-[#f4f7ff] px-4 py-3">
                            <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border border-[#1236a3] text-[11px] font-bold text-[#1236a3]">
                              !
                            </span>
                            <div>
                              <p className="text-[12px] font-bold text-[#000000]">{t('cab.applications.review.notesTitle')}</p>
                              <p className="mt-1 text-[12px] leading-relaxed text-[#000000]">
                                {t('cab.applications.review.notesBanner')}
                              </p>
                            </div>
                          </div>
                        </>
                      )
                    })()}
                    </div>
                  </DashboardTourStep>
                )}

                {activeTab === 'documents' && (
                  <section className={cn(cardClassName, 'min-w-0 overflow-hidden p-3 sm:p-5')}>
                    <h2 className="mb-4 text-[15px] font-bold text-[#000000]">{t('cab.applications.review.documentsSection.title')}</h2>
                    <DocumentFileList documents={documents} />
                  </section>
                )}

                {activeTab === 'reviewComments' && <ApplicationFeedbackChat applicationId={applicationId} side="cab" />}

                {(activeTab === 'reviewComments' || activeTab === 'internalComments') && (
                  <section className={cn(cardClassName, 'min-w-0 p-4 sm:p-6')}>
                    <h2 className="mb-4 text-[15px] font-bold text-[#000000]">
                      {t(
                        activeTab === 'internalComments'
                          ? 'cab.applications.review.tabs.internalComments'
                          : 'cab.applications.review.reviewerComments.title',
                      )}
                    </h2>
                    {(activeTab === 'internalComments' ? internalComments : publicComments.length ? publicComments : comments).length === 0 ? (
                      <p className="text-[13px] text-neutral-500">{t('cab.applications.review.flow.noSectionData')}</p>
                    ) : (
                      <ul className="flex flex-col gap-4">
                        {(activeTab === 'internalComments' ? internalComments : publicComments.length ? publicComments : comments).map((c) => (
                          <li key={c.id} className="rounded-[12px] border border-[#ececec] p-4">
                            <p className="text-[12px] font-semibold text-[#000000]">
                              {c.sectionKey ? t(`cab.applications.review.flow.sections.${c.sectionKey}`) : t('cab.applications.review.tabs.reviewComments')}
                            </p>
                            <p className="mt-2 whitespace-pre-line text-[13px] text-[#000000]">{decodeSectionComment(c.content).text}</p>
                            <p className="mt-2 text-[10px] text-neutral-500">
                              {c.createdBy.fullName} · {new Date(c.createdAt).toLocaleString(i18n.language)}
                            </p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                )}

                {activeTab === 'history' && (
                  <section className={cn(cardClassName, 'min-w-0 overflow-hidden p-3 sm:p-5')}>
                    <h2 className="mb-4 text-[15px] font-bold text-[#000000]">{t('cab.applications.review.historySection.title')}</h2>
                    {comments.length === 0 ? (
                      <p className="text-[13px] text-neutral-500">{t('cab.applications.review.flow.noSectionData')}</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[640px] border-collapse text-start">
                          <thead>
                            <tr className="bg-[#1236a3] text-[13px] font-semibold text-white">
                              <th className="px-4 py-3.5">{t('cab.applications.review.historySection.columns.dateTime')}</th>
                              <th className="px-4 py-3.5">{t('cab.applications.review.historySection.columns.by')}</th>
                              <th className="px-4 py-3.5">{t('cab.applications.review.historySection.columns.action')}</th>
                              <th className="px-4 py-3.5">{t('cab.applications.review.historySection.columns.details')}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {comments.map((c) => (
                              <tr key={c.id} className="border-b border-[#f4f4f4] text-[12px]">
                                <td className="px-4 py-3">{new Date(c.createdAt).toLocaleString(i18n.language)}</td>
                                <td className="px-4 py-3">{c.createdBy.fullName}</td>
                                <td className="px-4 py-3">{t('cab.applications.review.actions.addComment')}</td>
                                <td className="px-4 py-3">{decodeSectionComment(c.content).text}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                )}
              </div>

              <DashboardTourStep steps={tourSteps} stepId="workflow-progress" className="w-full shrink-0 xl:w-[340px]">
                <div className="flex flex-col gap-4">
                  <WorkflowProgressCard
                    className="w-full lg:w-full"
                    steps={workflowSteps}
                    title={t('cab.applications.receipt.sections.workflowProgress')}
                    statusLabels={{
                      completed: t('cab.applications.review.workflow.completed'),
                      inProgress: t('cab.applications.review.workflow.inProgress'),
                      pending: t('cab.applications.review.workflow.pending'),
                    }}
                  />
                  <section className={cn(cardClassName, 'p-4')}>
                    <h3 className="mb-3 text-[15px] font-semibold text-[#000000]">{t('cab.applications.review.reviewActions.title')}</h3>
                    <div className="flex flex-col gap-3">
                      <InPlan need="APPLICATIONS_INFORMATION">
                        <Button
                          variant="outline"
                          className="w-full h-11 px-4 text-[14px] font-medium"
                          icon={<AppIcon icon={CommentIcon} size={18} />}
                          disabled={Boolean(deciding) || !inReview}
                          onClick={() => navigate(cabApplicationInformationRequiredPath(applicationId, clientId))}
                        >
                          {t('cab.applications.review.reviewActions.requestInformation')}
                        </Button>
                      </InPlan>
                      <May do="decideApplication">
                        <Button
                          variant="primary"
                          className="w-full h-11 px-4 text-[14px] font-medium"
                          icon={<AppIcon icon={ExportIcon} size={18} />}
                          disabled={Boolean(deciding) || !canApprove}
                          onClick={() => void approveCompleteness()}
                        >
                          {deciding === 'approve'
                            ? t('cab.applications.review.reviewActions.approving')
                            : t('cab.applications.review.reviewActions.approveCompleteness')}
                        </Button>
                      </May>
                      {mayDecide && inReview && !allSectionsComplete && (
                        <p className="text-[12px] leading-relaxed text-neutral-500">
                          {t('cab.applications.review.reviewActions.completeAllSectionsHint', {
                            reviewed: reviewedSectionsCount,
                            total: REVIEW_SECTIONS.length,
                            defaultValue:
                              'Complete all {{total}} review sections ({{reviewed}}/{{total}} reviewed) with Complete or Not Applicable before approving.',
                          })}
                        </p>
                      )}
                      <May do="decideApplication">
                        <Button
                          variant="destructive"
                          className="w-full h-11 px-4 text-[14px] font-medium"
                          icon={<AppIcon icon={CorrectiveActionIcon} size={18} />}
                          disabled={Boolean(deciding) || !canReject}
                          onClick={() => setRejectOpen(true)}
                        >
                          {deciding === 'reject'
                            ? t('cab.applications.review.reviewActions.rejecting')
                            : t('cab.applications.review.reviewActions.rejectApplication')}
                        </Button>
                      </May>
                      {inReview && !mayDecide && <p className="text-[12px] leading-relaxed text-neutral-500">{t('memberAccess.who.decideApplication')}</p>}
                      {!inReview && (
                        <p className="text-[12px] leading-relaxed text-neutral-500">
                          {t('cab.applications.review.reviewActions.closedNotice')}
                        </p>
                      )}
                    </div>
                  </section>
                </div>
              </DashboardTourStep>
            </div>
          </div>

          <footer className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-[#ececec] bg-white px-3 py-3 sm:px-6">
            <p className="text-[12px] text-[#000000]">{t('cab.applications.review.footer.copyright')}</p>
            <div className="flex items-center gap-4 text-[12px]">
              <Link to={ROUTES.privacyPolicy} className="text-[#1236a3] hover:underline">
                {t('cab.applications.review.footer.privacyPolicy')}
              </Link>
              <span className="text-[#000000]">{t('cab.applications.review.footer.termsOfUse')}</span>
            </div>
          </footer>
        </div>
      </div>

      <ConfirmDialog
        open={rejectOpen}
        title={t('cab.applications.review.reviewActions.rejectDialogTitle')}
        description={t('cab.applications.review.reviewActions.rejectDialogDescription')}
        confirmLabel={t('cab.applications.review.reviewActions.confirmReject')}
        destructive
        confirmDisabled={rejectReasonTooShort || Boolean(deciding)}
        onConfirm={() => rejectApplication()}
        onClose={() => {
          setRejectOpen(false)
          setRejectReason('')
        }}
      >
        <div className="space-y-2">
          <p className="text-[13px] text-neutral-500">
            {t('applicationFeedback.flaggedHint', 'Fields ticked as incorrect in the review: {{count}}. The client will see them in red.', { count: flagged.size })}
          </p>
          <FormLabel htmlFor="reject-reason" required>
            {t('cab.applications.review.reviewActions.rejectReasonLabel')}
          </FormLabel>
          <Textarea
            id="reject-reason"
            rows={4}
            maxLength={MAX_COMMENT}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder={t('cab.applications.review.reviewActions.rejectReasonPlaceholder')}
          />
          {rejectReason.length > 0 && rejectReasonTooShort && (
            <p className="text-small-light text-error-500">
              {t('cab.applications.review.reviewActions.rejectReasonRequired', { count: REJECT_REASON_MIN_LENGTH })}
            </p>
          )}
        </div>
      </ConfirmDialog>
    </FlagContext.Provider>
  )
}

export function CabApplicationReviewPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { applicationId } = useParams()
  const tourSteps = useApplicationReviewTourSteps()

  return (
    <CabLayout
      className="bg-white"
      tourId="cab-application-review"
      tourSteps={tourSteps}
    >
      {applicationId ? (
        <ReviewFlow key={applicationId} applicationId={applicationId} />
      ) : (
        <>
          <CabHeader title={stripNumberedTitle(t('cab.applications.review.title'))} notificationCount={2} />
          <div className="flex flex-1 flex-col gap-5 overflow-auto p-6">
            <ApplicationPicker
              title={t('cab.applications.review.selectApplication')}
              hint={t('cab.applications.review.selectApplicationHint')}
              actionLabel={t('cab.applications.review.openSelected')}
              allowedStatuses={['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED']}
              onSelect={(application) => navigate(cabApplicationReviewPath(application.id))}
            />
          </div>
        </>
      )}
    </CabLayout>
  )
}
