import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CabLayout } from '@/components/layout/CabLayout'
import { CabHeader } from '@/components/dashboard/cab/CabHeader'
import { CabTourStep } from '@/components/dashboard/cab/CabDashboardTourStep'
import { InvoiceEntryDialog, type InvoiceEntryKind } from '@/components/dashboard/cab/InvoiceEntryDialog'
import { InvoiceStatusBadge } from '@/components/dashboard/cab/InvoiceStatusBadge'
import { ErrorState, Textarea, TextField } from '@/components/ui'
import { ActionMenu } from '@/components/ui/ActionMenu'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useInvoiceDetailsTourSteps } from '@/config/invoiceDetailsTourSteps'
import { downloadInvoicePdf } from '@/lib/api/agreementPdfGenerator'
import { getCabInvoice, invoiceError, invoiceMoney, issueInvoice, saveInvoiceDraft, type CabInvoice, type InvoiceEntry, type InvoiceLine } from '@/lib/api/cabInvoiceRegisterApi'
import { localizedCountry } from '@/lib/countries'
import { cabApplicationQuotationPath, ROUTES } from '@/lib/routes'
import { useMay } from '@/lib/subscription/store'
import { isoToday } from '@/lib/timeZone'
import { toast } from '@/lib/toast'
import { keepMine } from '@/lib/keepMine'
import { useLive } from '@/lib/live'
import { cn } from '@/lib/utils'

const card = 'rounded-[12px] border border-[#ececec] bg-white p-5'
const cardTitle = 'text-[16px] font-bold text-neutral-900'
const th = 'p-3.5 text-[13px] font-medium'

/** What the page edits, as the server has it. */
const formOf = (invoice: CabInvoice) => ({
  dueDate: invoice.dueDate ?? '',
  poReference: invoice.poReference ?? '',
  billTo: invoice.client.address,
  tax: String(Number((invoice.totals.taxRate * 100).toFixed(2))),
})

export function CabInvoiceDetailsPage() {
  const { invoiceId = '' } = useParams()
  const { t, i18n } = useTranslation()
  const tourSteps = useInvoiceDetailsTourSteps()
  const may = useMay()
  const mayWrite = may('INVOICES')
  const [invoice, setInvoice] = useState<CabInvoice | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState({ dueDate: '', poReference: '', billTo: '', tax: '' })
  const [dialog, setDialog] = useState<'tax' | 'issue' | InvoiceEntryKind | null>(null)
  const [taxInput, setTaxInput] = useState('')

  const show = useCallback((next: CabInvoice) => {
    setInvoice(next)
    setForm(formOf(next))
  }, [])
  const load = useCallback(async () => {
    setLoadError(null)
    try {
      show(await getCabInvoice(invoiceId))
    } catch (err) {
      setLoadError(invoiceError(err, t))
    }
  }, [invoiceId, show, t])
  useEffect(() => void load(), [load])
  // A colleague's save shows at once; what is being typed here stays.
  useLive(async () => {
    if (!invoice || busy) return
    const now = await getCabInvoice(invoiceId)
    setInvoice(now)
    setForm((mine) => keepMine(formOf(invoice), mine, formOf(now)))
  })

  const back = (
    <Link to={ROUTES.cabInvoices} className="font-medium text-neutral-500 hover:underline">{t('cab.invoices.details.breadcrumb')}</Link>
  )
  if (!invoice) {
    return (
      <CabLayout>
        <CabHeader title={t('cab.invoices.details.breadcrumb')} />
        <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-[14px] text-neutral-500">
          {loadError ? <><ErrorState title={loadError} onRetry={() => void load()} />{back}</> : t('common.loading')}
        </main>
      </CabLayout>
    )
  }

  const { totals, currency } = invoice
  const isDraft = invoice.status === 'DRAFT'
  const isOpen = !isDraft && invoice.status !== 'CANCELLED'
  const mayEdit = isDraft && mayWrite
  const name = invoice.number ?? t('cab.invoices.details.draftOf', { order: invoice.orderNumber })
  const draft = { dueDate: form.dueDate || null, poReference: form.poReference, billTo: form.billTo, taxRate: Number(form.tax) / 100 }
  const dueProblem = form.dueDate && form.dueDate < isoToday() ? t('cab.invoices.errors.DUE_DATE_REQUIRED') : undefined
  const missing = !form.dueDate || dueProblem ? 'DUE_DATE_REQUIRED' : !form.billTo.trim() ? 'BILLING_REQUIRED' : invoice.needsVatNumber ? 'VAT_NUMBER_REQUIRED' : invoice.needsBankAccount && totals.total > 0 && invoice.receipt !== 'APPROVED' ? 'BANK_ACCOUNT_REQUIRED' : null

  /** Runs a change and shows what the server made of it. */
  const run = async (work: () => Promise<CabInvoice>, message: string) => {
    setError(null)
    setBusy(true)
    try {
      show(await work())
      toast.success(t(message))
    } catch (err) {
      setError(invoiceError(err, t))
    } finally {
      setBusy(false)
      setDialog(null)
    }
  }
  const askToIssue = () => {
    setError(missing && t(`cab.invoices.errors.${missing}`))
    if (!missing) setDialog('issue')
  }
  const download = (lang: 'en' | 'ar', entry?: string) => downloadInvoicePdf(invoice, lang, entry).catch((err) => toast.error(invoiceError(err, t)))
  const pdfItems = (entry?: string) => [
    { key: 'en', label: t('cab.invoices.register.pdfEnglish'), onSelect: () => void download('en', entry) },
    { key: 'ar', label: t('cab.invoices.register.pdfArabic'), onSelect: () => void download('ar', entry) },
  ]
  const lineName = (line: InvoiceLine) => (line.type === 'AUDIT' ? `${line.standard} · ${t(line.event === 'INITIAL' || line.event === 'ALL' ? `cab.invoices.details.audits.${line.event}` : `memberAccess.stages.${line.event}`)}` : line.type === 'TRAVEL' ? t('cab.invoices.details.travel') : line.name)

  const fact = (label: string, value: React.ReactNode) => (
    <div className="flex items-start justify-between gap-3">
      <dt className="font-medium text-neutral-500">{label}</dt>
      <dd className="text-end font-semibold text-neutral-900">{value || '—'}</dd>
    </div>
  )
  const sum = (label: string, value: number, className = 'text-neutral-600') => (
    <div className={cn('flex items-center justify-between gap-3 text-[13px]', className)}>
      <span>{label}</span>
      <bdi className="font-semibold">{invoiceMoney(value)}</bdi>
    </div>
  )
  const entryTable = (rows: InvoiceEntry[], isCredit: boolean) => (
    <div className="overflow-x-auto rounded-[8px] border border-[#ececec]">
      <table className="w-full border-collapse text-start text-[13px]">
        <thead>
          <tr className="bg-[#1236a3] text-white">
            <th className={cn(th, 'text-start')}>{t(isCredit ? 'cab.invoices.details.creditNumber' : 'cab.invoices.details.receiptNumber')}</th>
            <th className={cn(th, 'text-start')}>{t(isCredit ? 'cab.invoices.register.creditReasonLabel' : 'cab.invoices.register.paymentMethodLabel')}</th>
            <th className={cn(th, 'text-end')}>{t('cab.invoices.details.colAmount')} (<bdi>{currency}</bdi>)</th>
            <th className={th}><span className="sr-only">{t('common.actions')}</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((e) => (
            <tr key={e.id} className="border-t border-[#ececec] align-top">
              <td className="whitespace-nowrap px-3.5 py-3 font-medium text-neutral-900"><bdi className="block">{e.number}</bdi><span className="text-neutral-500">{e.date}</span></td>
              <td className="px-3.5 py-3 text-neutral-700">
                <span dir="auto" className="block text-start">{isCredit ? e.reason : e.method ? t(`cab.invoices.methods.${e.method}`) : (e.reason ?? '—')}</span>
                {!isCredit && e.reference && <bdi className="block text-neutral-500">{e.reference}</bdi>}
                {e.by && <span className="block text-[12px] text-neutral-500">{t('cab.invoices.details.by')} <bdi>{e.by}</bdi></span>}
              </td>
              <td className="whitespace-nowrap px-3.5 py-3 text-end font-bold text-neutral-900"><bdi>{invoiceMoney(e.amount)}</bdi></td>
              <td className="px-2 py-2"><ActionMenu ariaLabel={`${t('cab.invoices.register.downloadPdf')} ${e.number}`} items={pdfItems(e.number ?? undefined)} /></td>
            </tr>
          ))}
          {!rows.length && <tr><td colSpan={4} className="px-3.5 py-5 text-center text-neutral-500">{t(isCredit ? 'cab.invoices.details.noCredits' : 'cab.invoices.details.noPayments')}</td></tr>}
        </tbody>
      </table>
    </div>
  )

  return (
    <CabLayout tourId="invoice-details-tour" tourSteps={tourSteps}>
      <CabHeader title={name} subtitle={`${t('cab.invoices.details.client')} ${invoice.client.name}`} />
      <main className="flex flex-1 flex-col gap-5 overflow-auto p-3 pb-24 sm:p-5 md:pb-5">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <CabTourStep steps={tourSteps} stepId="inv-details-header">
            <div>
              <nav className="mb-1 flex items-center gap-2 text-[13px] text-neutral-400">{back}<span className="rtl:rotate-180">›</span><bdi className="font-semibold text-primary">{name}</bdi></nav>
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-[20px] font-bold tracking-tight text-neutral-900"><bdi>{name}</bdi></h1>
                <InvoiceStatusBadge status={invoice.status} />
                {invoice.overdue && <span className="text-[13px] font-semibold text-error-600">{t('cab.invoices.overdue')}</span>}
              </div>
            </div>
          </CabTourStep>
          <CabTourStep steps={tourSteps} stepId="inv-details-actions">
            <div className="flex flex-wrap items-center gap-3">
              <ActionMenu label={t('cab.invoices.register.downloadPdf')} items={pdfItems()} />
              {mayEdit && (
                <>
                  <Button type="button" variant="outline" disabled={busy} onClick={() => void run(() => saveInvoiceDraft(invoice.id, draft), 'cab.invoices.details.draftSavedToast')}>{t('cab.invoices.details.saveDraft')}</Button>
                  <Button type="button" variant="outline" disabled={busy} onClick={() => { setTaxInput(form.tax); setDialog('tax') }}>{t('cab.invoices.details.configureTax')}</Button>
                  <Button type="button" disabled={busy} onClick={askToIssue}>{t('cab.invoices.details.issueInvoice')}</Button>
                </>
              )}
              {isOpen && mayWrite && (
                <>
                  <Button type="button" variant="outline" onClick={() => setDialog('credit')}>{t('cab.invoices.register.createCreditNote')}</Button>
                  {invoice.balance > 0 && may('recordPayment') && <Button type="button" onClick={() => setDialog('payment')}>{t('cab.invoices.register.recordPayment')}</Button>}
                </>
              )}
            </div>
          </CabTourStep>
        </div>

        {error && <p role="alert" className="rounded-[8px] border border-error-200 bg-error-50 p-3.5 text-[13px] font-medium text-error-700">{error}</p>}
        <p className="rounded-[8px] border border-[#c5d7fa] bg-[#e8edfc] p-3.5 text-[13px] font-medium text-primary">
          {isDraft && invoice.receipt === 'APPROVED' && <>{t('cab.invoices.details.alreadyPaid')} </>}
          {t(isDraft ? 'cab.invoices.details.draftHint' : invoice.status === 'CANCELLED' ? 'cab.invoices.details.cancelledHint' : 'cab.invoices.details.immutableHint')}
        </p>

        <CabTourStep steps={tourSteps} stepId="inv-details-info-grid">
          <dl className={cn(card, 'grid grid-cols-1 gap-x-10 gap-y-3 text-[13px] md:grid-cols-2 xl:grid-cols-3')}>
            <div className="space-y-3">
              {fact(t('cab.invoices.details.invoiceNumber'), invoice.number && <bdi>{invoice.number}</bdi>)}
              {fact(t('cab.invoices.details.issueDate'), invoice.issueDate)}
              {mayEdit
                ? <TextField id="due-date" label={t('cab.invoices.details.dueDate')} required type="date" min={isoToday()} value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} error={dueProblem} />
                : fact(t('cab.invoices.details.dueDate'), invoice.dueDate)}
            </div>
            <div className="space-y-3">
              {fact(t('cab.invoices.details.clientLabel'), <bdi>{invoice.client.name}</bdi>)}
              {fact(t('cab.invoices.details.country'), invoice.client.country && localizedCountry(invoice.client.country, i18n.language))}
              {fact(t('cab.invoices.details.primaryContact'), invoice.client.contact && <bdi>{invoice.client.contact}</bdi>)}
              {fact(t('cab.invoices.details.email'), invoice.client.email && <bdi className="break-all">{invoice.client.email}</bdi>)}
            </div>
            <div className="space-y-3">
              {fact(t('cab.invoices.details.relatedOrder'), invoice.applicationId
                ? <Link to={cabApplicationQuotationPath(invoice.applicationId)} className="text-primary hover:underline"><bdi>{invoice.orderNumber}</bdi></Link>
                : <bdi>{invoice.orderNumber}</bdi>)}
              {fact(t('cab.invoices.details.currency'), currency)}
              {mayEdit
                ? <TextField id="po-reference" label={t('cab.invoices.details.poReference')} maxLength={100} value={form.poReference} onChange={(e) => setForm({ ...form, poReference: e.target.value })} />
                : fact(t('cab.invoices.details.poReference'), invoice.poReference && <bdi>{invoice.poReference}</bdi>)}
            </div>
          </dl>
        </CabTourStep>

        <CabTourStep steps={tourSteps} stepId="inv-details-amounts">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <section className={cn(card, 'space-y-4 lg:col-span-7')}>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ececec] pb-3">
                <h2 className={cardTitle}><label htmlFor="bill-to">{t('cab.invoices.details.billTo')}</label></h2>
                {mayEdit && invoice.clientAddress && form.billTo !== invoice.clientAddress && (
                  <Button type="button" variant="outline" size="sm" onClick={() => setForm({ ...form, billTo: invoice.clientAddress })}>{t('cab.invoices.details.useClientAddress')}</Button>
                )}
              </div>
              <p className="text-[14px] font-bold text-neutral-900"><bdi>{invoice.client.name}</bdi></p>
              {mayEdit
                ? <Textarea id="bill-to" rows={4} dir="auto" maxLength={500} placeholder={t('cab.invoices.details.billToPlaceholder')} value={form.billTo} onChange={(e) => setForm({ ...form, billTo: e.target.value })} />
                : <p dir="auto" className="whitespace-pre-line text-start text-[13px] text-neutral-700">{invoice.client.address || '—'}</p>}
              {mayEdit && <p className="text-[13px] text-neutral-500">{t('cab.invoices.details.snapshotNote')}</p>}
            </section>
            <section className={cn(card, 'space-y-3 lg:col-span-5')}>
              <h2 className={cn(cardTitle, 'border-b border-[#ececec] pb-3')}>{t('cab.invoices.details.amounts')} (<bdi>{currency}</bdi>)</h2>
              {sum(t('cab.invoices.details.subtotal'), totals.subtotal)}
              {totals.discount > 0 && sum(`${t('cab.invoices.details.colDiscount')} ${totals.discountPercent}%`, -totals.discount)}
              {totals.taxRate > 0 ? sum(t('cab.invoices.details.taxLabel', { label: `${Number((totals.taxRate * 100).toFixed(2))}%` }), totals.tax) : <p className="text-[13px] text-neutral-500">{t('cab.invoices.details.noTax')}</p>}
              {sum(t('cab.invoices.details.total'), totals.total, 'border-t border-[#ececec] pt-3 text-[15px] font-bold text-neutral-900')}
              {invoice.credited > 0 && sum(t('cab.invoices.details.credited'), -invoice.credited)}
              {sum(t('cab.invoices.details.amountPaid'), invoice.paid)}
              {invoice.refund > 0 && sum(t('cab.invoices.details.refund'), invoice.refund, 'font-semibold text-error-600')}
              {sum(t('cab.invoices.details.balanceDue'), invoice.balance, 'border-t border-[#ececec] pt-3 text-[17px] font-bold text-primary')}
            </section>
          </div>
        </CabTourStep>

        <CabTourStep steps={tourSteps} stepId="inv-details-tabs-breakdown">
          <div className="space-y-5">
            <section className="space-y-3">
              <h2 className={cardTitle}>{t('cab.invoices.details.tabItems')}</h2>
              <div className="overflow-x-auto rounded-[8px] border border-[#ececec] bg-white">
                <table className="w-full min-w-[560px] border-collapse text-start text-[14px]">
                  <thead>
                    <tr className="bg-[#1236a3] text-white">
                      <th className={cn(th, 'w-12 text-center')}>#</th>
                      <th className={cn(th, 'text-start')}>{t('cab.invoices.details.colItem')}</th>
                      <th className={cn(th, 'text-end')}>{t('cab.invoices.details.colQty')}</th>
                      <th className={cn(th, 'text-end')}>{t('cab.invoices.details.colUnit')} (<bdi>{currency}</bdi>)</th>
                      <th className={cn(th, 'text-end')}>{t('cab.invoices.details.colAmount')} (<bdi>{currency}</bdi>)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoice.items.map((line, index) => (
                      <tr key={index} className={cn(index % 2 === 1 && 'bg-[#f9fafc]')}>
                        <td className="px-3.5 py-3 text-center text-neutral-500">{index + 1}</td>
                        <td className="px-3.5 py-3 font-medium text-neutral-900"><bdi>{lineName(line)}</bdi></td>
                        <td className="px-3.5 py-3 text-end">{line.type === 'AUDIT' ? t('cab.invoices.details.days', { days: line.days }) : line.qty}</td>
                        <td className="px-3.5 py-3 text-end"><bdi>{invoiceMoney(line.unitPrice)}</bdi></td>
                        <td className="px-3.5 py-3 text-end font-bold text-neutral-900"><bdi>{invoiceMoney(line.amount)}</bdi></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            {!isDraft && (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <section className={cn(card, 'space-y-3')}><h2 className={cardTitle}>{t('cab.invoices.details.payments')}</h2>{entryTable(invoice.payments, false)}</section>
                <section className={cn(card, 'space-y-3')}><h2 className={cardTitle}>{t('cab.invoices.details.credited')}</h2>{entryTable(invoice.creditNotes, true)}</section>
              </div>
            )}
          </div>
        </CabTourStep>
      </main>

      {(dialog === 'payment' || dialog === 'credit') && <InvoiceEntryDialog kind={dialog} invoice={invoice} onClose={() => setDialog(null)} onSaved={() => void load()} />}
      <ConfirmDialog
        open={dialog === 'tax'} title={t('cab.invoices.details.taxModalTitle')} description={t('cab.invoices.details.taxModalSubtitle')} confirmLabel={t('cab.invoices.details.applyTax')}
        confirmDisabled={taxInput === '' || !(Number(taxInput) >= 0 && Number(taxInput) <= 100)} onClose={() => setDialog(null)}
        onConfirm={() => run(() => saveInvoiceDraft(invoice.id, { ...draft, taxRate: Number(taxInput) / 100 }), 'cab.invoices.details.taxSuccessToast')}
      >
        <TextField id="tax-rate" label={t('cab.invoices.details.taxPercent')} type="number" min="0" max="100" step="0.01" dir="ltr" value={taxInput} onChange={(e) => setTaxInput(e.target.value)} />
      </ConfirmDialog>
      <ConfirmDialog
        open={dialog === 'issue'} title={t('cab.invoices.details.issueInvoice')} confirmLabel={t('cab.invoices.details.issueInvoice')} onClose={() => setDialog(null)}
        description={t('cab.invoices.details.issueConfirm', { client: invoice.client.name, amount: `${invoiceMoney(totals.total)} ${currency}` })}
        onConfirm={() => run(() => issueInvoice(invoice.id, draft), 'cab.invoices.details.issuedToast')}
      />
    </CabLayout>
  )
}
