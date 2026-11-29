import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { QuotationComments } from '@/components/dashboard/QuotationComments'
import { QuotationProgrammeCards } from '@/components/dashboard/QuotationProgrammeCards'
import { Button } from '@/components/ui/Button'
import { FormField, TextField, Textarea } from '@/components/ui'
import { DatePicker } from '@/components/ui/DatePicker'
import { toIsoDate } from '@/components/dashboard/companyProfile/mappers'
import { ApiError } from '@/lib/api/client'
import {
  getQuotation,
  overrideEventDays,
  transitionQuotation,
  updateQuotation,
  type Quotation,
  type QuotationStatus,
  type QuotationTransition,
} from '@/lib/api/cabQuotationApi'
import { cn } from '@/lib/utils'

const card = 'rounded-[10px] border border-[#ececec] bg-white p-5'

const STATUS_STYLE: Record<QuotationStatus, string> = {
  CREATED: 'bg-[#e8edfc] text-primary',
  DRAFT: 'bg-[#f3f4f6] text-neutral-600',
  ISSUED: 'bg-[#fff7e6] text-[#92400e]',
  ACCEPTED: 'bg-[#eafaf1] text-[#16a34a]',
  REJECTED: 'bg-[#fde8e8] text-[#e74c3c]',
  CANCELLED: 'bg-[#f3f4f6] text-neutral-500',
}

const asDate = (iso: string | null) => (iso ? new Date(`${iso.slice(0, 10)}T00:00:00`) : undefined)

export function QuotationStatusBadge({ status }: { status: QuotationStatus }) {
  const { t } = useTranslation()
  return (
    <span className={cn('rounded px-2 py-1 text-[11px] font-semibold', STATUS_STYLE[status])}>
      {t(`cab.quotationFlow.status.${status}`)}
    </span>
  )
}

export function QuotationView({
  quotation,
  onChange,
}: {
  quotation: Quotation
  onChange: (next: Quotation) => void
}) {
  const { t, i18n } = useTranslation()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [days, setDays] = useState<Record<string, string>>({})
  const [travel, setTravel] = useState(String(Number(quotation.travelExpenses)))
  const [items, setItems] = useState<Array<{ key: string; name: string; cost: string }>>(
    quotation.additionalItems.map((item) => ({ key: crypto.randomUUID(), name: item.name, cost: String(item.cost) })),
  )
  const [offerEnd, setOfferEnd] = useState(quotation.offerEndDate?.slice(0, 10) ?? '')
  const [notes, setNotes] = useState('')

  // An issued quotation is already in the client's Offers page; their decision is the quotation's status.
  const decision =
    quotation.status === 'ACCEPTED' || quotation.status === 'REJECTED'
      ? { decision: quotation.status === 'ACCEPTED' ? ('accepted' as const) : ('rejected' as const), at: quotation.updatedAt }
      : null
  const editable = quotation.status === 'CREATED'
  const money = (value: string | number) =>
    new Intl.NumberFormat(i18n.language, { style: 'currency', currency: quotation.currency, currencyDisplay: 'code' }).format(Number(value))
  const date = (value: string | null) =>
    value ? new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString(i18n.language) : '—'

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
  const save = () =>
    run(() =>
      updateQuotation(quotation.id, {
        travelExpenses: Number(travel),
        additionalItems: items.map((item) => ({ name: item.name.trim(), cost: Number(item.cost) })),
        offerEndDate: offerEnd || null,
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      }),
    )

  const commitDays = (eventId: string, current: string) => {
    const value = days[eventId]
    if (value === undefined || value.trim() === '' || !Number.isFinite(Number(value)) || Number(value) === Number(current) || Number(value) < 0) return
    void run(() => overrideEventDays(quotation.id, eventId, Number(value)))
  }

  const transition = (action: QuotationTransition) => {
    if (action !== 'issue' && !window.confirm(t(`cab.quotationFlow.confirm.${action}`))) return
    void run(() => transitionQuotation(quotation.id, action, note))
    setNote('')
  }

  const actions: QuotationTransition[] =
    quotation.status === 'CREATED' ? ['issue', 'cancel'] : quotation.status === 'ISSUED' && !decision ? ['cancel'] : []

  return (
    <div className="space-y-5">
      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[18px] font-bold text-primary">
              {t('cab.quotationFlow.quotationNo')} {quotation.quotationNumber ?? quotation.id.slice(0, 8).toUpperCase()}
            </h2>
            <p className="mt-1 text-[13px] text-neutral-500">
              {t('cab.quotationFlow.startDate')}: {date(quotation.startDate)} · {t('cab.quotationFlow.offerEnd')}: {date(quotation.offerEndDate)} ·{' '}
              {quotation.standardCodesUsed.join(', ')}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button type="button" disabled={busy} onClick={() => void run(() => getQuotation(quotation.id))} className="text-[12px] font-semibold text-primary hover:underline">
              {t('cab.quotationFlow.refresh')}
            </button>
            <QuotationStatusBadge status={quotation.status} />
          </div>
        </div>
        {quotation.isProvisional && (
          <p role="alert" className="mt-4 rounded-[8px] bg-[#fff7e6] p-3 text-[13px] text-[#92400e]">
            {quotation.provisionalDisclaimer ?? t('cab.quotationFlow.provisional')}
          </p>
        )}
      </section>

      {quotation.status !== 'CREATED' && quotation.status !== 'CANCELLED' && (
        <section className={card} aria-live="polite">
          <h2 className="text-[16px] font-bold text-primary">{t('cab.quotationFlow.clientDecision.title')}</h2>
          <p
            className={cn(
              'mt-3 rounded-[8px] px-3 py-2 text-[13px] font-medium',
              decision?.decision === 'accepted' && 'bg-[#eafaf1] text-[#16a34a]',
              decision?.decision === 'rejected' && 'bg-[#fde8e8] text-[#e74c3c]',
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
            </dl>
          )}
        </section>
      )}

      {quotation.status !== 'CREATED' && quotation.status !== 'CANCELLED' && (
        <QuotationComments scope="cab" quotationId={quotation.id} canPost />
      )}

      <section className="overflow-hidden rounded-[16px] border border-[#ececec] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ececec] px-5 py-4">
          <h2 className="text-[16px] font-bold leading-5 text-primary">{t('cab.quotationFlow.programme', 'Audit programme by standard (3-year certification cycle)')}</h2>
          <span className="text-[12px] font-normal text-neutral-600">{quotation.standardCodesUsed.length} {t('cab.quotationFlow.standardCount', { count: quotation.standardCodesUsed.length, defaultValue: quotation.standardCodesUsed.length === 1 ? 'standard' : 'standards' })} · {Number(quotation.totalAuditDays)} {t('cab.quotationFlow.dayUnit', 'days')} · {money(quotation.totalAuditFee)}</span>
        </div>
        <div className="space-y-5 p-5">
          {editable && <p className="text-[12px] text-neutral-500">{t('cab.quotationFlow.daysSaveHint', 'Edit surveillance days, then leave the field to save and recalculate the quotation totals. Stage 1 and Stage 2 use the combined initial-audit duration.')}</p>}
          <QuotationProgrammeCards
            quotation={quotation}
            money={money}
            renderDays={({ event, included, code, phaseTitle }) =>
              editable && !included ? (
                <input type="number" min="0" step="0.5" disabled={busy} aria-label={`${code} ${phaseTitle} ${t('cab.quotationFlow.dayUnit', 'days')}`} className="h-6 w-12 rounded border border-transparent bg-transparent px-1 text-end font-semibold hover:border-neutral-200 focus:border-primary focus:outline-none" value={days[event.id] ?? String(Number(event.auditDays))} onChange={(e) => setDays((prev) => ({ ...prev, [event.id]: e.target.value }))} onBlur={() => commitDays(event.id, event.auditDays)} />
              ) : null
            }
          />
        </div>
      </section>

      <section className={card}>
        <h2 className="text-[16px] font-bold text-primary">{t('cab.quotationEditor.summary')}</h2>
        <dl className="mt-4 space-y-3 text-[14px]">
          <div className="flex justify-between gap-3">
            <dt>{t('cab.quotationEditor.auditFee')} ({Number(quotation.totalAuditDays)} {t('cab.quotationEditor.auditDays')})</dt>
            <dd className="font-semibold">{money(quotation.totalAuditFee)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt>{t('cab.quotationEditor.travelExpenses')}</dt><dd className="font-semibold">{money(quotation.travelExpenses)}</dd>
          </div>
          {quotation.additionalItems.map((item, index) => (
            <div key={index} className="flex justify-between gap-3">
              <dt>{item.name}</dt><dd className="font-semibold">{money(item.cost)}</dd>
            </div>
          ))}
          <div className="flex justify-between gap-3">
            <dt>{t('cab.quotationEditor.taxes')} ({Math.round(Number(quotation.taxRate) * 10000) / 100}%)</dt>
            <dd className="font-semibold">{money(quotation.taxAmount)}</dd>
          </div>
          <div className="flex justify-between gap-3 border-t border-[#ececec] pt-3 text-[18px] font-bold text-primary">
            <dt>{t('cab.quotationEditor.total')}</dt><dd>{money(quotation.totalAmount)}</dd>
          </div>
        </dl>
      </section>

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
          <Button type="button" className="mt-5" disabled={busy || !travelValid || !itemsValid} onClick={() => void save()}>
            {t('cab.quotationFlow.saveChanges')}
          </Button>
        </section>
      )}

      {actions.length > 0 && (
        <section className={card}>
          <h2 className="text-[16px] font-bold text-primary">{t('cab.quotationFlow.actionsTitle')}</h2>
          <p className="mt-2 text-[13px] text-neutral-500">{t(`cab.quotationFlow.hint.${quotation.status}`)}</p>
          <div className="mt-4 space-y-2">
            <label htmlFor="transition-note" className="text-[14px] font-medium">{t('cab.quotationFlow.note')}</label>
            <Textarea id="transition-note" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            {actions.map((action) => (
              <Button
                key={action}
                type="button"
                variant={action === 'issue' || action === 'accept' ? 'primary' : 'outline'}
                disabled={busy}
                onClick={() => transition(action)}
              >
                {t(`cab.quotationFlow.action.${action}`)}
              </Button>
            ))}
          </div>
        </section>
      )}

      {error && <p role="alert" className="text-[13px] text-error-500">{error}</p>}
    </div>
  )
}
