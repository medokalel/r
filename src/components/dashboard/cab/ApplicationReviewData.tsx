import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { answerText } from '@/lib/applicationAnswers'
import { distinctDocuments } from '@/lib/documentSlots'
import { Button } from '@/components/ui/Button'
import { FlagToggle } from '@/components/dashboard/ApplicationFeedbackChat'
import { AppIcon, DownloadIcon, EyeIcon, FileTextIcon } from '@/components/icons'
import { displaySpecAnswer } from '@/components/dashboard/entityData/applicationSampleFill'
import type { ApplicationDocument } from '@/lib/api/certificationApplicationApi'
import type { ReviewSectionKey } from '@/lib/api/cabApplicationReviewApi'
import { cn } from '@/lib/utils'
import { ScrollLock } from '@/components/ui/ScrollLock'
import { HIDDEN_REVIEW_KEYS, fieldLabel, formatScalar, isRecord, formatFileSize, documentName, documentLabel, resolveFileUrl, isPreviewable, asDocuments, openDocument, fetchDocumentBlob, hasVisibleReviewFields } from '@/lib/applicationReviewFields'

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
  const { t, i18n } = useTranslation()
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
      return <span>{answerText(fieldKey ?? '', value, t, i18n.language) || '—'}</span>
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
  return <span>{answerText(fieldKey ?? '', value, t, i18n.language) || '—'}</span>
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
        const wide = key === 'sectors' || key === 'answers' || key === 'currentSystems' || (Array.isArray(value) && value.some((item) => typeof item === 'object')) || isRecord(value) || String(value).includes('/uploads/')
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

export function DocumentFileList({ documents }: { documents: ApplicationDocument[] }) {
  const { t, i18n } = useTranslation()
  const [preview, setPreview] = useState<ApplicationDocument | null>(null)
  const [blobUrl, setBlobUrl] = useState('')

  useEffect(() => {
    if (!preview?.fileUrl) return
    let objectUrl = ''
    let cancelled = false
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
    return () => {
      cancelled = true
      setBlobUrl('')
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [preview])

  if (documents.length === 0) {
    return <p className="text-[13px] text-neutral-500">{t('cab.applications.review.flow.noSectionData')}</p>
  }

  const previewUrl = blobUrl
  const previewLoading = Boolean(preview?.fileUrl) && !blobUrl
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

export function SectionData({ value, section }: { value: unknown; section?: ReviewSectionKey }) {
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
