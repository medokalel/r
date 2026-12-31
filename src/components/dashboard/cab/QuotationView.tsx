import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { InPlan } from '@/components/auth/InPlan'
import { useMay } from '@/lib/subscription/store'
import { keepMine } from '@/lib/keepMine'
import { ApprovalPanel } from '@/components/dashboard/cab/ApprovalPanel'
import { SentPayment } from '@/components/dashboard/PaymentReceipt'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { QuotationComments } from '@/components/dashboard/QuotationComments'
import { QuotationProgrammeCards } from '@/components/dashboard/QuotationProgrammeCards'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { FormField, TextField, Textarea } from '@/components/ui'
import { DatePicker } from '@/components/ui/DatePicker'
import { toIsoDate } from '@/components/dashboard/companyProfile/mappers'
import { ApiError } from '@/lib/api/client'
import { formatHalfDayTrace } from '@/lib/api/workbookEngineApi'
import {
  answerAuditDays,
  getQuotation,
  overrideEventDays,
  reviewPaymentReceipt,
  transitionQuotation,
  updateQuotation,
  type PaymentReceiptStatus,
  type Quotation,
  type QuotationStatus,
  type QuotationTransition,
} from '@/lib/api/cabQuotationApi'
import { ROUTES } from '@/lib/routes'
import { cn } from '@/lib/utils'

const card = 'rounded-[10px] border border-[#ececec] bg-white p-5'

const STATUS_STYLE: Record<QuotationStatus, string> = {
  CREATED: 'bg-[#e8edfc] text-primary',
  DRAFT: 'bg-[#e8edfc] text-primary',
  ISSUED: 'bg-[#fff7e6] text-[#92400e]',
  ACCEPTED: 'bg-[#eafaf1] text-[#16a34a]',
  REJECTED: 'bg-white text-[#b91c1c] ring-1 ring-inset ring-[#fecaca]',
  CANCELLED: 'bg-[#f3f4f6] text-neutral-500',
}

const RECEIPT_TONE = { NONE: 'neutral', PENDING_REVIEW: 'warning', APPROVED: 'success', REJECTED: 'error' } as const

const asDate = (iso: string | null) => (iso ? new Date(`${iso.slice(0, 10)}T00:00:00`) : undefined)

export function QuotationStatusBadge({ status }: { status: QuotationStatus }) {
  const { t } = useTranslation()
  return (
    <span className={cn('inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold', STATUS_STYLE[status])}>
      {t(`cab.quotationFlow.status.${status}`)}
    </span>
  )
}

const PAYMENT_BADGE_STYLE: Record<PaymentReceiptStatus, string> = {
  NONE: 'border border-[#e2e8f0] bg-[#f8fafc] text-[#475569]',
  PENDING_REVIEW: 'border border-[#fde68a] bg-[#fffbeb] text-[#b45309]',
  APPROVED: 'border border-[#bbf7d0] bg-[#dcfce7] text-[#15803d]',
  REJECTED: 'border border-[#fecaca] bg-[#fef2f2] text-[#b91c1c]',
}

export function getQuotationReceiptStatus(quotation: Pick<Quotation, 'paymentReceipt' | 'receiptStatus'>): PaymentReceiptStatus {
  return quotation.paymentReceipt?.status ?? quotation.receiptStatus ?? 'NONE'
}

export function QuotationPaymentBadge({ quotation }: { quotation: Pick<Quotation, 'status' | 'paymentReceipt' | 'receiptStatus'> }) {
  const { t } = useTranslation()
  if (quotation.status !== 'ACCEPTED') return null
  const receiptStatus = getQuotationReceiptStatus(quotation)
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold', PAYMENT_BADGE_STYLE[receiptStatus])}>
      {receiptStatus === 'APPROVED' && <span aria-hidden>✓</span>}
      {t(`cab.quotationFlow.paymentBadge.${receiptStatus}`)}
    </span>
  )
}

const moneyIn = (language: string, currency: string) => (value: string | number) =>
  new Intl.NumberFormat(language, { style: 'currency', currency, currencyDisplay: 'code' }).format(Number(value))

/** The price of a quotation: fees, discount, taxes and the total. */
export function QuotationTotals({ quotation, className }: { quotation: Quotation; className?: string }) {
  const { t, i18n } = useTranslation()
  const money = moneyIn(i18n.language, quotation.currency)
  const hasDiscount = Number(quotation.discountPercent ?? 0) > 0
  return (
    <section className={cn(card, className)}>
      <h2 className="text-[16px] font-bold text-primary">{t('cab.quotationEditor.summary')}</h2>
      <dl className="mt-3 space-y-2 text-[13px]">
        <div className="flex justify-between gap-3">
          <dt>{t('cab.quotationEditor.auditFee')} ({Number(quotation.totalAuditDays)} {t('cab.quotationEditor.auditDays')})</dt>
          <dd className="shrink-0 font-semibold">{money(quotation.totalAuditFee)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt>{t('cab.quotationEditor.travelExpenses')}</dt><dd className="shrink-0 font-semibold">{money(quotation.travelExpenses)}</dd>
        </div>
        {quotation.additionalItems.map((item, index) => (
          <div key={index} className="flex justify-between gap-3">
            <dt>{item.name}</dt><dd className="shrink-0 font-semibold">{money(item.cost)}</dd>
          </div>
        ))}
        {hasDiscount && (
          <>
            <div className="flex justify-between gap-3 border-t border-[#ececec] pt-3">
              <dt>{t('cab.quotationDiscount.subtotalBefore')}</dt>
              <dd className="shrink-0 font-semibold">{money(quotation.subtotalBeforeDiscount ?? 0)}</dd>
            </div>
            <div className="flex justify-between gap-3 text-[#e74c3c]">
              <dt>{t('cab.quotationDiscount.discount')} ({Number(quotation.discountPercent)}%)</dt>
              <dd className="shrink-0 font-semibold">- {money(quotation.discountAmount ?? 0)}</dd>
            </div>
          </>
        )}
        <div className="flex justify-between gap-3">
          <dt>{t('cab.quotationEditor.taxes')} ({Math.round(Number(quotation.taxRate) * 10000) / 100}%)</dt>
          <dd className="shrink-0 font-semibold">{money(quotation.taxAmount)}</dd>
        </div>
        {hasDiscount && (
          <div className="flex justify-between gap-3 border-t border-[#ececec] pt-3 text-neutral-500">
            <dt>{t('cab.quotationDiscount.totalBefore')}</dt>
            <dd className="shrink-0 font-semibold line-through">{money(quotation.totalBeforeDiscount ?? 0)}</dd>
          </div>
        )}
        <div className="flex justify-between gap-3 border-t border-[#ececec] pt-3 text-[16px] font-bold text-primary">
          <dt>{hasDiscount ? t('cab.quotationDiscount.totalAfter') : t('cab.quotationEditor.total')}</dt><dd className="shrink-0">{money(quotation.totalAmount)}</dd>
        </div>
      </dl>
    </section>
  )
}

/** What the draft edits, as the server has it. */
const formOf = (quotation: Quotation) => ({
  travel: String(Number(quotation.travelExpenses)),
  discount: Number(quotation.discountPercent ?? 0) > 0 ? String(Number(quotation.discountPercent)) : '',
  items: quotation.additionalItems.map((item, index) => ({ key: `saved-${index}`, name: item.name, cost: String(item.cost) })),
  offerEnd: quotation.offerEndDate?.slice(0, 10) ?? '',
  notes: quotation.notes ?? '',
})

export function QuotationView({
  quotation,
  onChange,
  onCreateNew,
}: {
  quotation: Quotation
  onChange: (next: Quotation) => void
  onCreateNew?: () => void
}) {
  const { t, i18n } = useTranslation()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [receiptNote, setReceiptNote] = useState('')
  const [receiptError, setReceiptError] = useState<string | null>(null)
  const [days, setDays] = useState<Record<string, string>>({})
  const [travel, setTravel] = useState(formOf(quotation).travel)
  const [discount, setDiscount] = useState(formOf(quotation).discount)
  const [finalTotal, setFinalTotal] = useState('')
  const [discountMode, setDiscountMode] = useState<'percent' | 'total'>('percent')
  const [items, setItems] = useState<Array<{ key: string; name: string; cost: string }>>(
    formOf(quotation).items,
  )
  const [offerEnd, setOfferEnd] = useState(formOf(quotation).offerEnd)
  const [notes, setNotes] = useState(formOf(quotation).notes)
  // The quotation was read again: a colleague's save shows, what is being typed here stays.
  const [shown, setShown] = useState(quotation)
  if (shown !== quotation) {
    const [was, now] = [formOf(shown), formOf(quotation)]
    setShown(quotation)
    setTravel(keepMine(was.travel, travel, now.travel))
    setItems(keepMine(was.items, items, now.items))
    setOfferEnd(keepMine(was.offerEnd, offerEnd, now.offerEnd))
    setNotes(keepMine(was.notes, notes, now.notes))
    if (now.discount !== was.discount) {
      setDiscount(now.discount)
      setFinalTotal('')
      setDiscountMode('percent')
    }
    // Days already saved from here are shown as the server has them.
    const saved = new Map(shown.events.map((event) => [event.id, Number(event.auditDays)]))
    setDays(Object.fromEntries(Object.entries(days).filter(([id, value]) => quotation.events.some((e) => e.id === id && Number(e.auditDays) !== Number(value)) && saved.get(id) !== Number(value))))
  }
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false)
  const [issueDialogOpen, setIssueDialogOpen] = useState(false)

  const version = quotation.version ?? 1
  const rejectionReason = quotation.rejectionReason ?? quotation.lastRejection?.reason ?? null
  const rejectionAt = quotation.rejectedAt ?? quotation.lastRejection?.at ?? quotation.updatedAt
  const receiptStatus: PaymentReceiptStatus = quotation.paymentReceipt?.status ?? quotation.receiptStatus ?? 'NONE'
  const receiptUrl = quotation.paymentReceipt?.fileUrl ?? quotation.receiptFileUrl ?? null
  const receiptName = quotation.paymentReceipt?.originalName ?? quotation.receiptFileName ?? null
  const receiptUploadedAt = quotation.paymentReceipt?.uploadedAt ?? quotation.receiptUploadedAt ?? null
  const receiptReviewNote = quotation.paymentReceipt?.reviewNote ?? quotation.receiptReviewNote ?? null
  const receiptReviewedAt = quotation.paymentReceipt?.reviewedAt ?? quotation.receiptReviewedAt ?? null

  // An issued quotation is already in the client's Offers page; their decision is the quotation's status.
  const decision =
    quotation.status === 'ACCEPTED' || quotation.status === 'REJECTED'
      ? {
          decision: quotation.status === 'ACCEPTED' ? ('accepted' as const) : ('rejected' as const),
          at: quotation.status === 'REJECTED' ? rejectionAt : quotation.acceptedAt ?? quotation.updatedAt,
          reason: quotation.status === 'REJECTED' ? rejectionReason : null,
        }
      : null
  const may = useMay()
  const mayQuote = may('QUOTATIONS')
  const maySend = may('sendQuotation')
  const daysReady = quotation.daysApproval?.status === 'APPROVED' || may('approveDays') // who may approve them does so by sending
  const editable = mayQuote && (quotation.status === 'CREATED' || quotation.status === 'DRAFT')
  const money = moneyIn(i18n.language, quotation.currency)
  const date = (value: string | null) =>
    value ? new Date(value).toLocaleDateString(i18n.language) : '—'

  const run = async (action: () => Promise<Quotation>) => {
    setBusy(true)
    setError(null)
    try {
      const next = await action()
      onChange(next)
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : t('errors.generic'))
    } finally {
      setBusy(false)
    }
  }

  const itemsValid = items.every((item) => item.name.trim() && Number(item.cost) >= 0 && item.cost.trim() !== '')
  const travelValid = travel.trim() !== '' && Number(travel) >= 0
  // The discount is optional: an empty field means no discount.
  // The CAB can type either the percentage or the final total; the other value is derived.
  const round2 = (value: number) => Math.round(value * 100) / 100
  const taxFactor = 1 + Number(quotation.taxRate)
  const baseSubtotal =
    Number(quotation.totalAuditFee) + (Number(travel) || 0) + items.reduce((sum, item) => sum + (Number(item.cost) || 0), 0)
  const totalBeforeDiscount = round2(baseSubtotal * taxFactor)
  const discountNumber =
    discountMode === 'total'
      ? finalTotal.trim() === '' || totalBeforeDiscount === 0
        ? 0
        : round2(100 - (Number(finalTotal) / totalBeforeDiscount) * 100)
      : discount.trim() === '' ? 0 : Number(discount)
  const finalTotalNumber =
    discountMode === 'total' && finalTotal.trim() !== ''
      ? Number(finalTotal)
      : round2(baseSubtotal * (1 - discountNumber / 100) * taxFactor)
  const discountValid = Number.isFinite(discountNumber) && discountNumber >= 0 && discountNumber <= 100
  const discountInputValue = discountMode === 'total' ? (discountNumber > 0 ? String(discountNumber) : '') : discount
  const totalInputValue = discountMode === 'percent' ? (discount.trim() === '' ? '' : String(finalTotalNumber)) : finalTotal
  const formValid = travelValid && itemsValid && discountValid
  const editPayload = () => ({
    travelExpenses: Number(travel),
    discountPercent: discountNumber,
    additionalItems: items.map((item) => ({ name: item.name.trim(), cost: Number(item.cost) })),
    offerEndDate: offerEnd || null,
    notes: notes.trim() || null,
  })
  const save = () => run(() => updateQuotation(quotation.id, editPayload()))

  const commitDays = (eventId: string, current: string) => {
    const value = days[eventId]
    if (value === undefined || value.trim() === '' || !Number.isFinite(Number(value)) || Number(value) === Number(current) || Number(value) < 0) return
    void run(() => overrideEventDays(quotation.id, eventId, Number(value)))
  }

  const transition = (action: QuotationTransition) => {
    if (action === 'cancel') {
      setCancelDialogOpen(true)
      return
    }
    if (action === 'issue' && !issueDialogOpen) {
      setIssueDialogOpen(true)
      return
    }
    setIssueDialogOpen(false)
    if (action !== 'issue' && action !== 'reopen' && !window.confirm(t(`cab.quotationFlow.confirm.${action}`))) return
    void run(async () => {
      if (action === 'issue' && editable && formValid) {
        await updateQuotation(quotation.id, editPayload())
      }
      return transitionQuotation(quotation.id, action, note)
    })
    setNote('')
  }

  const confirmCancelQuotation = () => {
    setCancelDialogOpen(false)
    void run(() => transitionQuotation(quotation.id, 'cancel', note))
    setNote('')
  }

  const handleReceiptReview = (status: 'APPROVED' | 'REJECTED') => {
    setReceiptError(null)
    if (status === 'REJECTED' && receiptNote.trim().length < 3) {
      setReceiptError(t('cab.quotationFlow.receipt.rejectNoteRequired'))
      return
    }
    void run(async () => {
      const next = await reviewPaymentReceipt(quotation.id, { status, note: receiptNote })
      setReceiptNote('')
      return next
    })
  }

  const actions: QuotationTransition[] =
    !maySend ? [] : editable ? ['issue', 'cancel'] : quotation.status === 'ISSUED' && !decision ? ['cancel'] : []

  return (
    <div className="space-y-5">
      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[18px] font-bold text-primary">
                {t('cab.quotationFlow.quotationNo')} {quotation.quotationNumber ?? quotation.id.slice(0, 8).toUpperCase()}
              </h2>
              <span className="inline-flex items-center rounded bg-[#e8edfc] px-2 py-0.5 text-[12px] font-semibold text-primary">
                <bdi>v{version}</bdi>
              </span>
            </div>
            <p className="mt-1 text-[13px] text-neutral-500">
              {t('cab.quotationFlow.startDate')}: {date(quotation.startDate)} · {t('cab.quotationFlow.offerEnd')}: {date(quotation.offerEndDate)} ·{' '}
              {quotation.standardCodesUsed.join(', ')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button type="button" disabled={busy} onClick={() => void run(() => getQuotation(quotation.id))} className="text-[12px] font-semibold text-primary hover:underline">
              {t('cab.quotationFlow.refresh')}
            </button>
            <QuotationStatusBadge status={quotation.status} />
            <QuotationPaymentBadge quotation={quotation} />
          </div>
        </div>
        {quotation.status === 'DRAFT' && version > 1 && (
          <div className="mt-4 rounded-[8px] border border-[#d6e2ff] bg-[#f4f7ff] p-3 text-[13px] text-neutral-800">
            <p className="font-semibold text-primary">
              {t('cab.quotationFlow.editingNewVersionBanner', { version })}
            </p>
            {rejectionReason && (
              <p dir="auto" className="mt-1 text-start text-[12px] text-neutral-600">
                <span className="font-semibold text-[#b91c1c]">{t('cab.quotationFlow.previousRejectionReason')}:</span>{' '}
                {rejectionReason}
              </p>
            )}
          </div>
        )}
        {quotation.isProvisional && (
          <p role="alert" className="mt-4 rounded-[8px] bg-[#fff7e6] p-3 text-[13px] text-[#92400e]">
            {quotation.provisionalDisclaimer ?? t('cab.quotationFlow.provisional')}
          </p>
        )}
      </section>

      {quotation.status !== 'CREATED' && quotation.status !== 'DRAFT' && quotation.status !== 'CANCELLED' && (
        <section className={card} aria-live="polite">
          <h2 className="text-[16px] font-bold text-primary">{t('cab.quotationFlow.clientDecision.title')}</h2>
          <p
            className={cn(
              'mt-3 rounded-[8px] px-3 py-2 text-[13px] font-medium',
              decision?.decision === 'accepted' && 'bg-[#eafaf1] text-[#16a34a]',
              decision?.decision === 'rejected' && 'border-s-[3px] border-[#dc2626] bg-[#fef2f2] font-semibold text-[#991b1b]',
              !decision && 'bg-[#fff7e6] text-[#92400e]',
            )}
          >
            {decision
              ? t(`cab.quotationFlow.clientDecision.${decision.decision}`)
              : t('cab.quotationFlow.clientDecision.awaiting')}
          </p>
          {decision && (
            <dl className="mt-3 space-y-2 text-[13px]">
              <div className="flex flex-wrap gap-2">
                <dt className="text-neutral-500">{t('cab.quotationFlow.clientDecision.at')}:</dt>
                <dd className="font-medium"><bdi>{new Date(decision.at).toLocaleString(i18n.language)}</bdi></dd>
              </div>
              {decision.reason && (
                <div className="rounded-[8px] border border-[#e5e7eb] bg-[#f9fafb] px-3 py-2.5">
                  <dt className="text-[12px] font-semibold text-neutral-700">{t('cab.quotationFlow.clientDecision.reason')}:</dt>
                  <dd dir="auto" className="mt-1 whitespace-pre-wrap text-start text-[13px] text-neutral-900 [overflow-wrap:anywhere]">{decision.reason}</dd>
                </div>
              )}
            </dl>
          )}
          {quotation.status === 'REJECTED' && maySend && (
            <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-[#ececec] pt-4">
              <Button
                type="button"
                variant="primary"
                disabled={busy}
                onClick={() => transition('reopen')}
              >
                {t('cab.quotationFlow.reopenForNewVersion', { version: version + 1 })}
              </Button>
              {onCreateNew && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={onCreateNew}
                >
                  + {t('cab.quotationFlow.createBrandNewQuotation')}
                </Button>
              )}
            </div>
          )}
        </section>
      )}

      {quotation.status === 'ACCEPTED' && (
        <section className={card} aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[16px] font-bold text-primary">{t('cab.quotationFlow.receipt.title')}</h2>
            <StatusBadge tone={RECEIPT_TONE[receiptStatus]}>{t(`cab.quotationFlow.receipt.status.${receiptStatus}`)}</StatusBadge>
          </div>

          {receiptStatus === 'NONE' ? (
            <>
              <p className="mt-3 rounded-[8px] bg-[#f8faff] px-3 py-2.5 text-[13px] text-neutral-600">
                {t('cab.quotationFlow.receipt.awaitingUpload')}
              </p>
              {may('reviewReceipt') && (
                <div className="mt-4 space-y-3 border-t border-[#ececec] pt-4">
                  <label htmlFor="paid-how" className="block text-[13px] font-medium text-neutral-800">{t('memberAccess.paidWithoutReceipt.label')}</label>
                  <Textarea id="paid-how" rows={2} maxLength={1000} placeholder={t('memberAccess.paidWithoutReceipt.placeholder')} value={receiptNote} onChange={(e) => setReceiptNote(e.target.value)} />
                  <Button type="button" variant="outline" disabled={busy || receiptNote.trim().length < 3} onClick={() => handleReceiptReview('APPROVED')}>{t('memberAccess.paidWithoutReceipt.confirm')}</Button>
                </div>
              )}
            </>
          ) : (
            <div className="mt-4 space-y-4">
              {receiptUrl && (
                <SentPayment
                  url={receiptUrl}
                  name={receiptName}
                  uploadedAt={receiptUploadedAt}
                  details={quotation.paymentReceipt?.bankDetails}
                />
              )}

              {receiptStatus === 'APPROVED' && (
                <div className="rounded-[8px] border border-[#bbe5c8] bg-[#eafaf1] px-3.5 py-2.5 text-[13px] text-[#16a34a]">
                  <p className="font-semibold">{t('cab.quotationFlow.receipt.approvedBanner')}</p>
                  {receiptReviewedAt && (
                    <p className="mt-0.5 text-[12px]">
                      <bdi>{new Date(receiptReviewedAt).toLocaleString(i18n.language)}</bdi>
                    </p>
                  )}
                  {receiptReviewNote && (
                    <p dir="auto" className="mt-1 text-start text-[12px] text-neutral-700">{receiptReviewNote}</p>
                  )}
                  <InPlan need="AGREEMENTS">
                    <Link className="mt-1.5 inline-block font-semibold text-primary underline" to={ROUTES.cabCertificationAgreements}>
                      {t('cab.certificationAgreements.ready.next')}
                    </Link>
                  </InPlan>
                </div>
              )}

              {receiptStatus === 'REJECTED' && (
                <div className="rounded-[8px] border border-[#fecaca] bg-[#fef2f2] px-3.5 py-2.5 text-[13px] text-[#b91c1c]">
                  <p className="font-semibold">{t('cab.quotationFlow.receipt.rejectedBanner')}</p>
                  {receiptReviewNote && (
                    <p dir="auto" className="mt-1 text-start text-[12px]">{receiptReviewNote}</p>
                  )}
                </div>
              )}

              {receiptStatus === 'PENDING_REVIEW' && !may('reviewReceipt') && (
                <p className="border-t border-[#ececec] pt-4 text-[13px] text-neutral-500">{t('memberAccess.who.reviewReceipt')}</p>
              )}
              {receiptStatus === 'PENDING_REVIEW' && may('reviewReceipt') && (
                <div className="space-y-3 border-t border-[#ececec] pt-4">
                  <div className="space-y-1.5">
                    <label htmlFor="receipt-review-note" className="text-[13px] font-medium text-neutral-800">
                      {t('cab.quotationFlow.receipt.noteLabel')}
                    </label>
                    <Textarea
                      id="receipt-review-note"
                      rows={2}
                      maxLength={1000}
                      placeholder={t('cab.quotationFlow.receipt.notePlaceholder')}
                      value={receiptNote}
                      onChange={(e) => {
                        setReceiptNote(e.target.value)
                        if (receiptError) setReceiptError(null)
                      }}
                    />
                    {receiptError && <p role="alert" className="text-[12px] text-[#e74c3c]">{receiptError}</p>}
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <Button
                      type="button"
                      variant="primary"
                      disabled={busy}
                      onClick={() => handleReceiptReview('APPROVED')}
                    >
                      {t('cab.quotationFlow.receipt.approveButton')}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy}
                      onClick={() => handleReceiptReview('REJECTED')}
                      className="border-[#fecaca] text-[#b91c1c] hover:bg-[#fef2f2]"
                    >
                      {t('cab.quotationFlow.receipt.rejectButton')}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {(quotation.status !== 'CREATED' || version > 1) && quotation.status !== 'CANCELLED' && (
        <QuotationComments
          key={quotation.id}
          scope="cab"
          quotationId={quotation.id}
          canPost={may('commentQuotation')}
          cabName={quotation.cabName}
        />
      )}

      <section className="overflow-hidden rounded-[16px] border border-[#ececec] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ececec] px-5 py-4">
          <h2 className="text-[16px] font-bold leading-5 text-primary">{t('cab.quotationFlow.programme')}</h2>
          <span className="text-[12px] font-normal text-neutral-600">{t('cab.quotationFlow.standardCount', { count: quotation.standardCodesUsed.length })} · {Number(quotation.totalAuditDays)} {t('cab.quotationFlow.dayUnit', { count: Number(quotation.totalAuditDays) })} · {money(quotation.totalAuditFee)}</span>
        </div>
        <div className="space-y-5 p-5">
          {editable && <p className="text-[12px] text-neutral-500">{t('cab.quotationFlow.daysSaveHint')}</p>}
          <QuotationProgrammeCards
            quotation={quotation}
            money={money}
            renderDays={({ event, included, code, phaseTitle }) =>
              editable && !included ? (
                <input type="number" min="0" step="0.5" disabled={busy} aria-label={`${code} ${phaseTitle} ${t('cab.quotationFlow.dayUnit')}`} className="h-6 w-12 rounded border border-transparent bg-transparent px-1 text-end font-semibold hover:border-neutral-200 focus:border-primary focus:outline-none" value={days[event.id] ?? String(Number(event.auditDays))} onChange={(e) => setDays((prev) => ({ ...prev, [event.id]: e.target.value }))} onBlur={() => commitDays(event.id, event.auditDays)} />
              ) : null
            }
          />
          {(() => {
            const trace = quotation.auditEngineTrace?.initial ?? quotation.auditEngineTrace?.primaryCalculation
            if (!trace) return null
            const split = formatHalfDayTrace(trace.output.S22_totalAuditDays, trace.output.S23_minOnsiteDays)
            return (
              <div className="rounded-[12px] border border-[#dbe6ff] bg-[#f4f7ff] px-4 py-3 text-[12px] text-neutral-800">
                <p className="font-bold text-primary">{t('cab.quotationFlow.workbook.traceBannerTitle')}</p>
                <div className="mt-1.5 flex flex-wrap gap-x-6 gap-y-1">
                  <span>{t('cab.quotationFlow.workbook.totalDays')}: <strong>{split.total}</strong></span>
                  <span>{t('cab.quotationFlow.workbook.minOnsiteDays')}: <strong>{split.minOnsite}</strong></span>
                  <span>{t('cab.quotationFlow.workbook.maxRemoteDays')}: <strong>{split.maxRemote}</strong></span>
                  {trace.multiSite.sitesCount > 1 && (
                    <span>{t('cab.quotationFlow.workbook.sampledSites')}: <strong>{trace.multiSite.S17_sitesToSample}</strong></span>
                  )}
                </div>
                {quotation.auditEngineTrace?.initial?.perStandard.some((s) => s.foodTrace) && (
                  <p className="mt-1.5 text-neutral-600">{t('cab.quotationFlow.workbook.foodOnsiteNote')}</p>
                )}
                {trace.output.S25_warnings.length > 0 && (
                  <p className="mt-1.5 text-[#92400e]">{trace.output.S25_warningText}</p>
                )}
              </div>
            )
          })()}
        </div>
      </section>

      {/* On wide screens the page shows it beside this view, under the workflow. */}
      <QuotationTotals quotation={quotation} className="xl:hidden" />

      {editable && (
        <section className={card}>
          <h2 className="text-[16px] font-bold text-primary">{t('cab.quotationFlow.editTitle')}</h2>
          <div className="mt-4 grid gap-5 sm:grid-cols-2">
            <TextField
              id="edit-travel"
              label={`${t('cab.quotationEditor.travelExpenses')} (${quotation.currency})`}
              type="number" min="0" step="0.01" required
              value={travel}
              onChange={(e) => setTravel(e.target.value)}
            />
            <FormField label={t('cab.quotationFlow.offerEnd')}>
              <DatePicker value={asDate(offerEnd || null)} onChange={(d) => setOfferEnd(toIsoDate(d))} />
            </FormField>
            <div className="space-y-1.5 sm:col-span-2">
              <div className="grid gap-5 sm:grid-cols-2">
                <TextField
                  id="edit-discount"
                  label={t('cab.quotationDiscount.label')}
                  type="number" min="0" max="100" step="0.01"
                  placeholder={t('cab.quotationDiscount.placeholder')}
                  value={discountInputValue}
                  onChange={(e) => { setDiscountMode('percent'); setDiscount(e.target.value) }}
                />
                <TextField
                  id="edit-final-total"
                  label={`${t('cab.quotationDiscount.finalTotalLabel')} (${quotation.currency})`}
                  type="number" min="0" step="0.01"
                  placeholder={String(totalBeforeDiscount)}
                  value={totalInputValue}
                  onChange={(e) => { setDiscountMode('total'); setFinalTotal(e.target.value) }}
                />
              </div>
              <p className={discountValid ? 'text-[12px] text-neutral-500' : 'text-[12px] text-[#e74c3c]'}>
                {discountValid
                  ? t('cab.quotationDiscount.hint', { total: money(totalBeforeDiscount) })
                  : t('cab.quotationDiscount.invalid', { total: money(totalBeforeDiscount) })}
              </p>
            </div>
          </div>
          <div className="mt-5 space-y-3">
            {items.map((item, index) => (
              <div key={item.key} className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_160px_auto]">
                <TextField
                  id={`edit-item-name-${item.key}`}
                  label={t('cab.quotationEditor.description', { number: index + 1 })}
                  maxLength={200}
                  value={item.name}
                  onChange={(e) => setItems((rows) => rows.map((row) => (row.key === item.key ? { ...row, name: e.target.value } : row)))}
                />
                <TextField
                  id={`edit-item-cost-${item.key}`}
                  label={`${t('cab.quotationEditor.amount')} (${quotation.currency})`}
                  type="number" min="0" step="0.01"
                  value={item.cost}
                  onChange={(e) => setItems((rows) => rows.map((row) => (row.key === item.key ? { ...row, cost: e.target.value } : row)))}
                />
                <Button type="button" variant="outline" onClick={() => setItems((rows) => rows.filter((row) => row.key !== item.key))}>
                  {t('cab.quotationEditor.remove')}
                </Button>
              </div>
            ))}
            <Button type="button" variant="outline" onClick={() => setItems((rows) => [...rows, { key: crypto.randomUUID(), name: '', cost: '' }])}>
              + {t('cab.quotationEditor.addCharge')}
            </Button>
          </div>
          <div className="mt-5 space-y-2">
            <label htmlFor="edit-notes" className="text-[14px] font-medium">{t('cab.quotationFlow.notes')}</label>
            <Textarea id="edit-notes" rows={3} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <Button type="button" className="mt-5" disabled={busy || !formValid} onClick={() => void save()}>
            {t('cab.quotationFlow.saveChanges')}
          </Button>
        </section>
      )}

      {(quotation.status === 'CREATED' || quotation.status === 'DRAFT') && (
        <ApprovalPanel
          kind="days"
          approval={quotation.daysApproval ?? null}
          mayAnswer={may('approveDays')}
          alsoBySending={maySend}
          busy={busy}
          onAnswer={(approved, text) => void run(() => answerAuditDays(quotation.id, approved, text))}
        />
      )}

      {actions.length > 0 && (
        <section className={card}>
          <h2 className="text-[16px] font-bold text-primary">{t('cab.quotationFlow.actionsTitle')}</h2>
          <p className="mt-2 text-[13px] text-neutral-500">{t(`cab.quotationFlow.hint.${quotation.status}`)}</p>
          <div className="mt-4 space-y-2">
            <label htmlFor="transition-note" className="text-[14px] font-medium">{t('cab.quotationFlow.note')}</label>
            <Textarea id="transition-note" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          {/* #13: Destructive Cancel pinned at start, primary Issue / Issued badge pinned at end (matching Next/Create buttons) so Cancel never jumps under the cursor. */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              {actions.includes('cancel') && (
                <Button
                  type="button"
                  variant="destructive"
                  disabled={busy}
                  onClick={() => setCancelDialogOpen(true)}
                >
                  {t('cab.quotationFlow.action.cancel')}
                </Button>
              )}
            </div>
            <div className="ms-auto flex flex-wrap items-center gap-3">
              {actions.includes('issue') && !daysReady && <span className="text-[13px] text-neutral-500">{t('memberAccess.blocked.DAYS_NOT_APPROVED')}</span>}
              {actions.includes('issue') ? (
                <Button
                  type="button"
                  variant="primary"
                  disabled={busy || !daysReady || !travelValid || !itemsValid}
                  onClick={() => transition('issue')}
                >
                  {version > 1
                    ? t('cab.quotationFlow.action.reissue', { version })
                    : t('cab.quotationFlow.action.issue')}
                </Button>
              ) : (
                <span className="inline-flex h-10 items-center gap-1.5 rounded-[8px] border border-[#bbf7d0] bg-[#f0fdf4] px-3.5 text-[13px] font-semibold text-[#15803d]">
                  <span aria-hidden>✓</span>
                  {t('cab.quotationFlow.status.ISSUED')}
                </span>
              )}
            </div>
          </div>
        </section>
      )}

      <ConfirmDialog
        open={issueDialogOpen}
        title={t('cab.quotationFlow.action.issue')}
        description={t('cab.quotationFlow.confirm.issue', { client: quotation.clientName ?? '', total: `${quotation.currency} ${quotation.totalAmount}` })}
        confirmLabel={t('cab.quotationFlow.action.issue')}
        confirmDisabled={busy}
        onConfirm={() => transition('issue')}
        onClose={() => setIssueDialogOpen(false)}
      />
      <ConfirmDialog
        open={cancelDialogOpen}
        title={t('cab.quotationFlow.action.cancel')}
        description={t('cab.quotationFlow.confirm.cancel')}
        confirmLabel={t('cab.quotationFlow.action.cancel')}
        destructive
        confirmDisabled={busy}
        onConfirm={confirmCancelQuotation}
        onClose={() => setCancelDialogOpen(false)}
      />

      {error && <p role="alert" className="text-[13px] text-error-500">{error}</p>}
    </div>
  )
}
