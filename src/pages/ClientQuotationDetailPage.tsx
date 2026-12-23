import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import { AccreditationHeader } from '@/components/dashboard/AccreditationHeader'
import {
  ClientQuotationDecisionDialog,
  type ClientQuotationDecisionMode,
} from '@/components/dashboard/ClientQuotationDecisionDialog'
import { ClientQuotationStatusBadge } from '@/components/dashboard/ClientQuotationStatusBadge'
import { AppIcon, DocumentTextOutlineIcon, DownloadTrayIcon, EyeIcon } from '@/components/icons'
import { downloadRemoteFile, sameOriginUploadUrl } from '@/lib/downloadRemoteFile'
import { QuotationComments } from '@/components/dashboard/QuotationComments'
import { QuotationProgrammeCards } from '@/components/dashboard/QuotationProgrammeCards'
import { AppLayout } from '@/components/layout/AppLayout'
import type { PaymentReceiptStatus } from '@/lib/api/cabQuotationApi'
import {
  acceptClientQuotation,
  getClientQuotation,
  getClientQuotationState,
  quotationReference,
  quotationVersion,
  rejectClientQuotation,
  uploadClientPaymentReceipt,
  type ClientQuotationRecord,
} from '@/lib/api/clientQuotationsApi'
import { formatQuotationDate, formatQuotationDateTime, formatQuotationMoney } from '@/lib/clientQuotationFormat'
import { exportQuotationPdf } from '@/lib/export/exportQuotationPdf'
import { getUserErrorMessage } from '@/lib/errorMessages'
import { ROUTES } from '@/lib/routes'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[12px] text-neutral-500">{label}</dt>
      <dd className="mt-0.5 text-start text-[14px] font-medium text-neutral-900">{value}</dd>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-[16px] border border-[#ececec] bg-white p-5">
      <h2 className="text-[16px] font-semibold text-neutral-900">{title}</h2>
      {children}
    </section>
  )
}

const RECEIPT_BADGE_STYLE: Record<PaymentReceiptStatus, string> = {
  NONE: 'border-[#e5e7eb] bg-[#f3f4f6] text-[#4b5563]',
  PENDING_REVIEW: 'border-[#fde68a] bg-[#fffbeb] text-[#92400e]',
  APPROVED: 'border-[#bbe5c8] bg-[#e7f6ec] text-[#1e7e34]',
  REJECTED: 'border-[#fecaca] bg-[#fef2f2] text-[#b91c1c]',
}

export function ClientQuotationDetailPage() {
  const { t, i18n } = useTranslation()
  const { quotationId } = useParams<{ quotationId: string }>()
  const [record, setRecord] = useState<ClientQuotationRecord | null>(null)
  const [loading, setLoading] = useState(true)
  const [decisionMode, setDecisionMode] = useState<ClientQuotationDecisionMode | null>(null)
  const [selectedReceipt, setSelectedReceipt] = useState<File | null>(null)
  const [uploadingReceipt, setUploadingReceipt] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    let cancelled = false
    getClientQuotation(quotationId ?? '')
      .then((result) => {
        if (!cancelled) setRecord(result)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [quotationId])

  const state = record ? getClientQuotationState(record) : null
  const quotation = record?.quotation
  const version = record ? quotationVersion(record) : 1
  const receiptStatus: PaymentReceiptStatus =
    quotation?.paymentReceipt?.status ?? quotation?.receiptStatus ?? 'NONE'
  const receiptFileUrl = quotation?.paymentReceipt?.fileUrl ?? quotation?.receiptFileUrl ?? null
  const receiptFileName =
    quotation?.paymentReceipt?.originalName ?? quotation?.receiptFileName ?? null
  const receiptUploadedAt =
    quotation?.paymentReceipt?.uploadedAt ?? quotation?.receiptUploadedAt ?? null
  const receiptReviewNote =
    quotation?.paymentReceipt?.reviewNote ?? quotation?.receiptReviewNote ?? null
  const receiptReviewedAt =
    quotation?.paymentReceipt?.reviewedAt ?? quotation?.receiptReviewedAt ?? null

  const money = (value: string | number) =>
    formatQuotationMoney(value, quotation?.currency ?? 'USD', i18n.language)
  const date = (value: string | null | undefined) => formatQuotationDate(value, i18n.language)
  const dateTime = (value: string | null | undefined) => formatQuotationDateTime(value, i18n.language)

  /** Runs the decision; on failure the dialog stays open and the reason is shown. */
  const decide = async (action: () => Promise<ClientQuotationRecord>) => {
    try {
      setRecord(await action())
      setDecisionMode(null)
    } catch (error) {
      toast.error(getUserErrorMessage(error, t))
    }
  }

  const handleReceiptUpload = async () => {
    if (!record || !selectedReceipt) return
    setUploadingReceipt(true)
    try {
      const updated = await uploadClientPaymentReceipt(record.quotationId, selectedReceipt)
      setRecord(updated)
      setSelectedReceipt(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
      toast.success(t('clientQuotations.receipt.uploadSuccess'))
    } catch (error) {
      toast.error(getUserErrorMessage(error, t))
    } finally {
      setUploadingReceipt(false)
    }
  }

  return (
    <AppLayout>
      <AccreditationHeader titleKey="clientQuotations.detail.pageTitle" />
      <div className="flex min-w-0 flex-1 flex-col gap-5 overflow-x-hidden overflow-y-auto p-3 pb-28 sm:p-5 sm:pb-28 md:pb-5">
        <Link
          to={ROUTES.quotations}
          className="self-start text-[14px] font-medium text-primary hover:underline"
        >
          {t('clientQuotations.detail.backToList')}
        </Link>

        {loading ? (
          <div className="flex flex-col gap-4">
            {[0, 1, 2].map((key) => (
              <div key={key} className="h-[160px] animate-pulse rounded-[16px] border border-[#ececec] bg-white" />
            ))}
          </div>
        ) : !record || !quotation || !state ? (
          <div className="flex flex-col items-center gap-2 rounded-[16px] border border-dashed border-[#d7dce5] bg-white px-6 py-16 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-[#eef2fd] text-primary">
              <AppIcon icon={DocumentTextOutlineIcon} size={26} />
            </span>
            <p className="text-[16px] font-semibold text-neutral-900">
              {t('clientQuotations.detail.notFoundTitle')}
            </p>
            <p className="max-w-md text-[13px] text-neutral-500">
              {t('clientQuotations.detail.notFoundSubtitle')}
            </p>
          </div>
        ) : (
          <>
            <div
              className={cn(
                'rounded-[12px] border px-4 py-3 text-[13px] font-medium',
                state === 'accepted' && 'border-[#bbe5c8] bg-[#e7f6ec] text-[#1e7e34]',
                state === 'rejected' && 'border-[#fecaca] bg-[#fef2f2] text-[#b91c1c]',
                state === 'pending' && 'border-[#fde68a] bg-[#fffbeb] text-[#92400e]',
                state === 'expired' && 'border-[#e5e7eb] bg-[#f3f4f6] text-[#4b5563]',
              )}
            >
              {t(`clientQuotations.detail.banner.${state}`)}
              {state === 'rejected' && record.decision?.reason && (
                <span dir="auto" className="mt-1 block text-start text-[12px] font-normal">
                  {t('clientQuotations.detail.rejectionReason')}: {record.decision.reason}
                </span>
              )}
              {record.decision && (
                <span className="mt-1 block text-[12px] font-normal">
                  {t('clientQuotations.detail.decidedOn')}:{' '}
                  <bdi>{date(record.decision.at)}</bdi>
                </span>
              )}
            </div>

            {state === 'pending' && (
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setDecisionMode('accept')}
                  className="h-10 rounded-[8px] bg-primary px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0f2d8a]"
                >
                  {t('clientQuotations.detail.acceptButton')}
                </button>
                <button
                  type="button"
                  onClick={() => setDecisionMode('reject')}
                  className="h-10 rounded-[8px] border border-[#e2e2e2] bg-white px-5 text-[13px] font-semibold text-[#b91c1c] transition-colors hover:bg-[#fef2f2]"
                >
                  {t('clientQuotations.detail.rejectButton')}
                </button>
              </div>
            )}

            {quotation.notes && (
              <div className="rounded-[12px] border border-[#d6e2ff] bg-[#f4f7ff] px-4 py-3 text-[13px]">
                <p className="font-semibold text-neutral-900">{t('clientQuotations.detail.cabNote', 'Note from your certification body')}</p>
                <p dir="auto" className="mt-1 whitespace-pre-line text-start leading-[1.6] text-neutral-800">{quotation.notes}</p>
              </div>
            )}

            <Section title={t('clientQuotations.detail.sections.summary')}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[18px] font-bold text-neutral-900">
                    <bdi>{quotationReference(record)}</bdi>
                  </span>
                  <span className="rounded-[6px] bg-[#e8edfc] px-2 py-0.5 text-[12px] font-semibold text-primary">
                    <bdi>v{version}</bdi>
                  </span>
                  <ClientQuotationStatusBadge state={state} />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void exportQuotationPdf({
                      quotation,
                      t,
                      language: i18n.language,
                      reference: quotationReference(record),
                      applicationNumber: record.applicationNumber,
                      cabName: quotation.cabName || undefined,
                      statusLabel: t(`clientQuotations.status.${state}`),
                      issuedOn: record.publishedAt,
                      isClientView: true,
                    })
                  }
                  className="inline-flex h-10 items-center gap-2 rounded-[8px] border border-[#1236a3] bg-white px-4 text-[13px] font-semibold text-primary transition-colors hover:bg-[#f3f6fd]"
                >
                  <AppIcon icon={DownloadTrayIcon} size={18} />
                  <span>{i18n.language?.startsWith('ar') ? 'تحميل عرض السعر PDF' : 'Download Offer PDF'}</span>
                </button>
              </div>
              <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Fact label={t('clientQuotations.fields.request')} value={<bdi>{record.applicationNumber}</bdi>} />
                {quotation.cabName && (
                  <Fact label={t('clientQuotations.fields.certificationBody')} value={<bdi dir="auto">{quotation.cabName}</bdi>} />
                )}
                <Fact
                  label={t('clientQuotations.fields.standards')}
                  value={<bdi dir="auto">{quotation.standardCodesUsed.map((code) => code.replaceAll('_', ' ')).join(', ')}</bdi>}
                />
                <Fact label={t('clientQuotations.fields.issuedOn')} value={<bdi>{date(record.publishedAt)}</bdi>} />
                <Fact label={t('clientQuotations.fields.startDate')} value={<bdi>{date(quotation.startDate)}</bdi>} />
                <Fact label={t('clientQuotations.fields.validUntil')} value={<bdi>{date(quotation.offerEndDate)}</bdi>} />
              </dl>
              {quotation.isProvisional && (
                <p role="alert" dir="auto" className="rounded-[8px] bg-[#fff7e6] p-3 text-[13px] text-[#92400e]">
                  {quotation.provisionalDisclaimer ?? t('clientQuotations.detail.provisional')}
                </p>
              )}
            </Section>

            {quotation.events.length > 0 && (
              <Section title={t('clientQuotations.detail.sections.programme')}>
                <div className="space-y-5">
                  <QuotationProgrammeCards quotation={quotation} money={money} />
                </div>
              </Section>
            )}

            <Section title={t('clientQuotations.detail.sections.costs')}>
              <dl className="flex flex-col gap-3 text-[14px]">
                <div className="flex justify-between gap-3">
                  <dt>
                    {t('cab.quotationEditor.auditFee')} (<bdi>{Number(quotation.totalAuditDays)}</bdi>{' '}
                    {t('cab.quotationEditor.auditDays')})
                  </dt>
                  <dd className="font-semibold"><bdi>{money(quotation.totalAuditFee)}</bdi></dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt>{t('cab.quotationEditor.travelExpenses')}</dt>
                  <dd className="font-semibold"><bdi>{money(quotation.travelExpenses)}</bdi></dd>
                </div>
                {quotation.additionalItems.map((item, index) => (
                  <div key={index} className="flex justify-between gap-3">
                    <dt dir="auto">{item.name}</dt>
                    <dd className="font-semibold"><bdi>{money(item.cost)}</bdi></dd>
                  </div>
                ))}
                {quotation.hasDiscount ? (
                  // Discounted offer: only the totals before and after the discount are shown.
                  <>
                    <div className="flex justify-between gap-3 border-t border-[#ececec] pt-3 text-neutral-500">
                      <dt>{t('cab.quotationDiscount.totalBefore')}</dt>
                      <dd className="font-semibold line-through"><bdi>{money(quotation.totalBeforeDiscount ?? 0)}</bdi></dd>
                    </div>
                    <div className="flex justify-between gap-3 rounded-[8px] bg-[#e8edfc] px-3 py-3 text-[18px] font-bold text-primary">
                      <dt>{t('cab.quotationDiscount.totalAfter')}</dt>
                      <dd><bdi>{money(quotation.totalAmount)}</bdi></dd>
                    </div>
                    <p className="text-[12px] text-neutral-500">
                      {t('cab.quotationDiscount.inclusiveTax', { rate: Math.round(Number(quotation.taxRate) * 10000) / 100 })}
                    </p>
                  </>
                ) : (
                  <>
                    <div className="flex justify-between gap-3">
                      <dt>
                        {t('cab.quotationEditor.taxes')} (<bdi>{Math.round(Number(quotation.taxRate) * 10000) / 100}%</bdi>)
                      </dt>
                      <dd className="font-semibold"><bdi>{money(quotation.taxAmount)}</bdi></dd>
                    </div>
                    <div className="flex justify-between gap-3 border-t border-[#ececec] pt-3 text-[18px] font-bold text-primary">
                      <dt>{t('cab.quotationEditor.total')}</dt>
                      <dd><bdi>{money(quotation.totalAmount)}</bdi></dd>
                    </div>
                  </>
                )}
              </dl>
            </Section>

            {state === 'accepted' && (
              <Section title={t('clientQuotations.receipt.title')}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={cn(
                      'inline-flex items-center rounded-[8px] border px-3 py-1 text-[12px] font-semibold',
                      RECEIPT_BADGE_STYLE[receiptStatus],
                    )}
                  >
                    {t(`clientQuotations.receipt.status.${receiptStatus}`)}
                  </span>
                  {receiptReviewedAt && (receiptStatus === 'APPROVED' || receiptStatus === 'REJECTED') && (
                    <span className="text-[12px] text-neutral-500">
                      {t('clientQuotations.receipt.reviewedAt')}:{' '}
                      <bdi>{dateTime(receiptReviewedAt)}</bdi>
                    </span>
                  )}
                </div>

                <p
                  className={cn(
                    'rounded-[12px] border px-4 py-3 text-[13px]',
                    receiptStatus === 'APPROVED' && 'border-[#bbe5c8] bg-[#e7f6ec] text-[#1e7e34]',
                    receiptStatus === 'PENDING_REVIEW' && 'border-[#fde68a] bg-[#fffbeb] text-[#92400e]',
                    receiptStatus === 'REJECTED' && 'border-[#fecaca] bg-[#fef2f2] text-[#b91c1c]',
                    receiptStatus === 'NONE' && 'border-[#d6e2ff] bg-[#f4f7ff] text-neutral-800',
                  )}
                >
                  {t(`clientQuotations.receipt.banner.${receiptStatus}`)}
                </p>

                {receiptStatus === 'REJECTED' && receiptReviewNote && (
                  <div className="rounded-[12px] border border-[#fecaca] bg-[#fef2f2] px-4 py-3 text-[13px] text-[#b91c1c]">
                    <p className="font-semibold">{t('clientQuotations.receipt.rejectionReason')}:</p>
                    <p dir="auto" className="mt-1 whitespace-pre-line text-start text-[#7f1d1d]">{receiptReviewNote}</p>
                  </div>
                )}

                {receiptFileUrl && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#ececec] bg-[#fafbfd] px-4 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-[#eef2fd] text-primary">
                        <AppIcon icon={DocumentTextOutlineIcon} size={20} />
                      </span>
                      <div className="min-w-0">
                        <p dir="auto" className="truncate text-[14px] font-semibold text-neutral-900">
                          {receiptFileName ?? t('clientQuotations.receipt.defaultFileName')}
                        </p>
                        {receiptUploadedAt && (
                          <p className="text-[12px] text-neutral-500">
                            {t('clientQuotations.receipt.uploadedAt')}:{' '}
                            <bdi>{dateTime(receiptUploadedAt)}</bdi>
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={sameOriginUploadUrl(receiptFileUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[#e2e2e2] bg-white px-3.5 text-[13px] font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
                      >
                        <AppIcon icon={EyeIcon} size={16} />
                        <span>{t('cab.quotationFlow.receipt.previewFile', 'Preview')}</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => void downloadRemoteFile(receiptFileUrl, receiptFileName ?? 'payment-receipt')}
                        className="inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-[#f3f6fd] px-3.5 text-[13px] font-semibold text-primary transition-colors hover:bg-[#e8edfc]"
                      >
                        <AppIcon icon={DownloadTrayIcon} size={16} />
                        <span>{t('cab.quotationFlow.receipt.downloadFile', 'Download')}</span>
                      </button>
                    </div>
                  </div>
                )}

                {receiptStatus !== 'APPROVED' && (
                  <div className="flex flex-col gap-3 rounded-[12px] border border-dashed border-[#c7d4f7] bg-[#f8faff] p-4">
                    <label
                      htmlFor="payment-receipt-input"
                      className="text-[13px] font-medium text-neutral-800"
                    >
                      {t('clientQuotations.receipt.selectFile')}
                    </label>
                    <input
                      ref={fileInputRef}
                      id="payment-receipt-input"
                      type="file"
                      accept="application/pdf,image/png,image/jpeg,image/webp"
                      disabled={uploadingReceipt}
                      onChange={(e) => setSelectedReceipt(e.target.files?.[0] ?? null)}
                      className="block w-full text-[13px] text-neutral-700 file:me-3 file:cursor-pointer file:rounded-[8px] file:border-0 file:bg-[#e8edfc] file:px-4 file:py-2 file:text-[13px] file:font-semibold file:text-primary hover:file:bg-[#dbe4fb]"
                    />
                    {selectedReceipt && (
                      <p dir="auto" className="text-start text-[12px] text-neutral-600">
                        {t('clientQuotations.receipt.selectedFile')}: <span className="font-semibold text-neutral-900">{selectedReceipt.name}</span>
                      </p>
                    )}
                    <div>
                      <button
                        type="button"
                        disabled={!selectedReceipt || uploadingReceipt}
                        onClick={() => void handleReceiptUpload()}
                        className="h-10 rounded-[8px] bg-primary px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0f2d8a] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {uploadingReceipt
                          ? t('clientQuotations.receipt.uploading')
                          : receiptStatus === 'NONE'
                            ? t('clientQuotations.receipt.uploadButton')
                            : t('clientQuotations.receipt.reuploadButton')}
                      </button>
                    </div>
                  </div>
                )}
              </Section>
            )}

            <QuotationComments
              key={record.quotationId}
              scope="client"
              quotationId={record.quotationId}
              canPost={state === 'pending' || state === 'accepted' || state === 'expired'}
              cabName={quotation.cabName}
              clientName={record.clientName}
            />
          </>
        )}
      </div>

      {record && decisionMode && (
        <ClientQuotationDecisionDialog
          mode={decisionMode}
          quotationNumber={quotationReference(record)}
          onClose={() => setDecisionMode(null)}
          onAccept={() => decide(() => acceptClientQuotation(record.quotationId))}
          onReject={(reason) => decide(() => rejectClientQuotation(record.quotationId, reason))}
        />
      )}
    </AppLayout>
  )
}
