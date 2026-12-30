import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { May } from '@/components/auth/InPlan'
import { CabLayout } from '@/components/layout/CabLayout'
import { CabHeader } from '@/components/dashboard/cab/CabHeader'
import { InvoiceEntryDialog, type InvoiceEntryKind } from '@/components/dashboard/cab/InvoiceEntryDialog'
import { InvoiceStatusBadge } from '@/components/dashboard/cab/InvoiceStatusBadge'
import { TableFilterSelect } from '@/components/dashboard/TableFilterSelect'
import { TablePagination } from '@/components/dashboard/TablePagination'
import { CabTourStep } from '@/components/dashboard/cab/CabDashboardTourStep'
import { ErrorState, ExportMenuButton, SelectField } from '@/components/ui'
import { ActionMenu, type ActionMenuItem } from '@/components/ui/ActionMenu'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useInvoicesTourSteps } from '@/config/invoicesTourSteps'
import { AddCircleIcon, AppIcon, SearchIcon } from '@/components/icons'
import { downloadInvoicePdf } from '@/lib/api/agreementPdfGenerator'
import { getCabInvoices, invoiceError, invoiceMoney, type CabInvoiceItem } from '@/lib/api/cabInvoiceRegisterApi'
import { localizedCountry } from '@/lib/countries'
import { useMay } from '@/lib/subscription/store'
import { downloadExcelCsv, downloadPdfFromTable, matchesSearch, type TableColumn } from '@/lib/tableTools'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

const PAGE_SIZE = 10
const STATUSES = ['DRAFT', 'UNPAID', 'PARTIALLY_PAID', 'PAID', 'CANCELLED'] as const
const thClass = 'p-[18px] text-center text-[14px] font-medium'

export function CabInvoiceRegisterPage() {
  const navigate = useNavigate()
  const { t, i18n } = useTranslation()
  const tourSteps = useInvoicesTourSteps()
  const may = useMay()
  const mayWrite = may('INVOICES')
  const [invoices, setInvoices] = useState<CabInvoiceItem[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [checked, setChecked] = useState<Set<string>>(new Set())
  const [search, setSearch] = useState('')
  const [country, setCountry] = useState('all')
  const [status, setStatus] = useState('all')
  const [page, setPage] = useState(1)
  const [entry, setEntry] = useState<{ kind: InvoiceEntryKind; invoice: CabInvoiceItem } | null>(null)
  const [creating, setCreating] = useState(false)
  const [draftId, setDraftId] = useState('')

  const load = useCallback(async () => {
    setLoadError(null)
    try {
      setInvoices(await getCabInvoices())
    } catch (error) {
      setLoadError(invoiceError(error, t))
    } finally {
      setLoading(false)
    }
  }, [t])
  useEffect(() => void load(), [load])

  const countries = useMemo(() => [...new Set(invoices.map((i) => i.country).filter(Boolean))].sort(), [invoices])
  const shown = useMemo(
    () => invoices.filter((i) => (country === 'all' || i.country === country) && (status === 'all' || i.status === status) && matchesSearch([i.number, i.clientName, i.orderNumber], search)),
    [invoices, country, status, search],
  )
  const drafts = invoices.filter((i) => i.status === 'DRAFT')
  const totalPages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE))
  const current = Math.min(page, totalPages)
  const rows = shown.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)
  const filter = (set: (value: string) => void) => (value: string) => {
    set(value)
    setPage(1)
  }

  const numberOf = (i: CabInvoiceItem, tr = t) => i.number ?? tr('cab.invoices.status.DRAFT')
  const money = (i: CabInvoiceItem, value: number) => `${invoiceMoney(value)} ${i.currency}`
  const pathOf = (i: CabInvoiceItem) => `/cab/invoices/${i.id}`
  const download = (i: CabInvoiceItem, lang: 'en' | 'ar') => downloadInvoicePdf(i, lang).catch((error) => toast.error(invoiceError(error, t)))

  const actionsOf = (i: CabInvoiceItem): ActionMenuItem[] => {
    const issued = i.status !== 'DRAFT' && i.status !== 'CANCELLED'
    const hint = t(i.status === 'DRAFT' ? 'cab.invoices.errors.INVOICE_DRAFT' : i.status === 'CANCELLED' ? 'cab.invoices.errors.INVOICE_CANCELLED' : 'cab.invoices.register.settledError')
    return [
      { key: 'view', label: t('cab.invoices.register.viewInvoice'), onSelect: () => navigate(pathOf(i)) },
      ...(mayWrite
        ? [
            ...(may('recordPayment') ? [{ key: 'pay', label: t('cab.invoices.register.recordPayment'), disabled: !issued || !i.balance, hint, onSelect: () => setEntry({ kind: 'payment', invoice: i }) }] : []),
            { key: 'credit', label: t('cab.invoices.register.createCreditNote'), disabled: !issued, hint, onSelect: () => setEntry({ kind: 'credit', invoice: i }) },
          ]
        : []),
      { key: 'pdf-en', label: t('cab.invoices.register.pdfEnglish'), onSelect: () => void download(i, 'en') },
      { key: 'pdf-ar', label: t('cab.invoices.register.pdfArabic'), onSelect: () => void download(i, 'ar') },
    ]
  }

  const menuOf = (i: CabInvoiceItem) => <ActionMenu ariaLabel={`${t('common.actions')} ${numberOf(i)}`} items={actionsOf(i)} />

  const columnsIn = (t: TFunction): TableColumn<CabInvoiceItem>[] => [
    { header: t('cab.invoices.register.colInvoice'), value: (i) => numberOf(i, t) },
    { header: t('cab.invoices.details.relatedOrder'), value: (i) => i.orderNumber },
    { header: t('cab.invoices.register.colClient'), value: (i) => i.clientName },
    { header: t('cab.invoices.register.colIssued'), value: (i) => i.issueDate ?? '' },
    { header: t('cab.invoices.register.colDue'), value: (i) => i.dueDate ?? '' },
    { header: t('cab.invoices.register.colAmount'), value: (i) => money(i, i.total) },
    { header: t('cab.invoices.register.colPaid'), value: (i) => money(i, i.paid) },
    { header: t('cab.invoices.register.colBalance'), value: (i) => money(i, i.balance) },
    { header: t('cab.invoices.register.colStatus'), value: (i) => t(`cab.invoices.status.${i.status}`), badge: true },
  ]
  // the ticked ones, or everything the filters show
  const toExport = () => (checked.size ? shown.filter((i) => checked.has(i.id)) : shown)
  const title = t('cab.invoices.register.title')
  const toggle = (id: string) => setChecked((old) => new Set(old.has(id) ? [...old].filter((x) => x !== id) : [...old, id]))
  const allChecked = shown.length > 0 && shown.every((i) => checked.has(i.id))
  const empty = t(invoices.length ? 'cab.invoices.register.noMatch' : 'cab.invoices.register.empty')

  return (
    <CabLayout tourId="invoices-register-tour" tourSteps={tourSteps}>
      <CabTourStep steps={tourSteps} stepId="invoices-header">
        <CabHeader title={title} subtitle={t('cab.invoices.register.subtitle')} />
      </CabTourStep>
      <div className="flex min-w-0 flex-1 flex-col gap-5 overflow-x-hidden overflow-y-auto p-3 pb-24 sm:p-5 md:pb-5">
        <div className="flex min-w-0 flex-col gap-5 rounded-[16px] border border-[#ececec] bg-white p-3 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <CabTourStep steps={tourSteps} stepId="invoices-search-filters">
              <div className="flex min-w-0 w-full flex-col gap-3 sm:flex-1 sm:flex-row sm:flex-wrap sm:items-center">
                <div className="relative min-w-0 w-full sm:min-w-[240px] sm:max-w-[360px] sm:flex-1">
                  <span className="pointer-events-none absolute inset-y-0 start-3 flex items-center text-neutral-400">
                    <AppIcon icon={SearchIcon} size={18} />
                  </span>
                  <input
                    type="search" value={search} onChange={(e) => filter(setSearch)(e.target.value)}
                    placeholder={t('cab.invoices.register.searchPlaceholder')} aria-label={t('cab.invoices.register.searchLabel')}
                    className="h-11 w-full rounded-[8px] border border-[#e2e2e2] bg-white ps-10 pe-3 text-[14px] text-neutral-900 placeholder:text-neutral-400 focus:border-primary focus:outline-none"
                  />
                </div>
                <TableFilterSelect
                  label={t('cab.invoices.details.country')} value={country} onChange={filter(setCountry)}
                  options={[{ value: 'all', label: t('cab.invoices.register.allCountries') }, ...countries.map((c) => ({ value: c, label: localizedCountry(c, i18n.language) }))]}
                />
                <TableFilterSelect
                  label={t('cab.invoices.register.paymentStatusLabel')} value={status} onChange={filter(setStatus)}
                  options={[{ value: 'all', label: t('cab.invoices.register.allStatuses') }, ...STATUSES.map((s) => ({ value: s, label: t(`cab.invoices.status.${s}`) }))]}
                />
              </div>
            </CabTourStep>
            <CabTourStep steps={tourSteps} stepId="invoices-actions-btn">
              <div className="flex items-center gap-3">
                <ExportMenuButton
                  label={t('cab.invoices.register.export')} disabled={!shown.length} pdfLabel={t('cab.invoices.register.exportPdf')} excelLabel={t('cab.invoices.register.exportExcel')}
                  onExportPdf={() => downloadPdfFromTable('cab-invoices.pdf', ({ t }) => ({ title: t('cab.invoices.register.title'), columns: columnsIn(t), rows: toExport() }))}
                  onExportExcel={() => downloadExcelCsv('cab-invoices', columnsIn(t), toExport(), { title })}
                />
                <May do="INVOICES">
                  <Button type="button" icon={<AppIcon icon={AddCircleIcon} size={18} />} onClick={() => { setDraftId(drafts[0]?.id ?? ''); setCreating(true) }}>
                    {t('cab.invoices.register.createInvoice')}
                  </Button>
                </May>
              </div>
            </CabTourStep>
          </div>

          {loadError ? (
            <ErrorState title={loadError} onRetry={() => void load()} />
          ) : (
            <>
              <CabTourStep steps={tourSteps} stepId="invoices-table">
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[950px] border-collapse text-center">
                    <thead>
                      <tr className="bg-[#1236a3] text-white">
                        <th className="w-10 px-4 py-4">
                          <input type="checkbox" checked={allChecked} onChange={() => setChecked(allChecked ? new Set() : new Set(shown.map((i) => i.id)))} aria-label={t('common.selectAll')} className="size-4 accent-white" />
                        </th>
                        {['colInvoice', 'colClient', 'colIssued', 'colDue', 'colAmount', 'colPaid', 'colBalance', 'colStatus'].map((key) => (
                          <th key={key} className={thClass}>{t(`cab.invoices.register.${key}`)}</th>
                        ))}
                        <th className={thClass}>{t('common.actions')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {loading || !rows.length ? (
                        <tr><td colSpan={10} className="px-4 py-8 text-[14px] text-neutral-500">{loading ? t('common.loading') : empty}</td></tr>
                      ) : (
                        rows.map((i, index) => (
                          <tr key={i.id} className={cn('text-[14px] text-neutral-700', index % 2 === 1 && 'bg-[#f9fafc]')}>
                            <td className="px-4 py-4"><input type="checkbox" checked={checked.has(i.id)} onChange={() => toggle(i.id)} aria-label={numberOf(i)} className="size-4 accent-[#1236A3]" /></td>
                            <td className="px-4 py-4">
                              <Link to={pathOf(i)} className="text-[15px] font-semibold text-primary hover:underline"><bdi>{numberOf(i)}</bdi></Link>
                              <p className="text-[13px] text-neutral-500"><bdi>{i.orderNumber}</bdi></p>
                            </td>
                            <td className="px-4 py-4 text-[15px] font-medium text-neutral-900"><bdi>{i.clientName}</bdi></td>
                            <td className="whitespace-nowrap px-4 py-4">{i.issueDate ?? '—'}</td>
                            <td className={cn('whitespace-nowrap px-4 py-4', i.overdue && 'font-semibold text-error-600')}>
                              {i.dueDate ?? '—'}
                              {i.overdue && <span className="block text-[12px]">{t('cab.invoices.overdue')}</span>}
                            </td>
                            <td className="whitespace-nowrap px-4 py-4 font-medium text-neutral-900"><bdi>{money(i, i.total)}</bdi></td>
                            <td className="whitespace-nowrap px-4 py-4"><bdi>{money(i, i.paid)}</bdi></td>
                            <td className="whitespace-nowrap px-4 py-4 font-medium text-neutral-900"><bdi>{money(i, i.balance)}</bdi></td>
                            <td className="px-4 py-4"><InvoiceStatusBadge status={i.status} /></td>
                            <td className="px-4 py-4">
                              {index ? menuOf(i) : <CabTourStep steps={tourSteps} stepId="invoices-row-actions"><div>{menuOf(i)}</div></CabTourStep>}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </CabTourStep>

              <div className="space-y-3 md:hidden">
                {loading || !rows.length ? (
                  <p className="py-6 text-center text-[14px] text-neutral-500">{loading ? t('common.loading') : empty}</p>
                ) : (
                  rows.map((i) => (
                    <div key={i.id} className="space-y-2 rounded-[12px] border border-[#ececec] bg-white p-4">
                      <div className="flex items-center justify-between gap-2">
                        <Link to={pathOf(i)} className="text-[15px] font-bold text-primary"><bdi>{numberOf(i)}</bdi></Link>
                        <div className="flex items-center gap-1"><InvoiceStatusBadge status={i.status} />{menuOf(i)}</div>
                      </div>
                      <p className="text-[15px] font-semibold text-neutral-900"><bdi>{i.clientName}</bdi></p>
                      <p className="text-[13px] text-neutral-500"><bdi>{i.orderNumber}</bdi></p>
                      <div className="flex items-center justify-between border-t border-[#ececec] pt-2 text-[13px]">
                        <span className="text-neutral-500">{t('cab.invoices.register.colBalance')}: <bdi>{money(i, i.balance)}</bdi></span>
                        <span className="font-bold text-neutral-900"><bdi>{money(i, i.total)}</bdi></span>
                      </div>
                    </div>
                  ))
                )}
              </div>
              <TablePagination page={current} totalPages={totalPages} onPageChange={setPage} />
            </>
          )}
        </div>
      </div>

      {entry && <InvoiceEntryDialog kind={entry.kind} invoice={entry.invoice} onClose={() => setEntry(null)} onSaved={() => void load()} />}
      <ConfirmDialog
        open={creating} title={t('cab.invoices.register.createInvoiceTitle')} description={t(drafts.length ? 'cab.invoices.register.createInvoiceDesc' : 'cab.invoices.register.nothingToInvoice')}
        confirmLabel={t('cab.invoices.register.openDraft')} confirmDisabled={!draftId} onConfirm={() => navigate(`/cab/invoices/${draftId}`)} onClose={() => setCreating(false)}
      >
        {drafts.length > 0 && (
          <SelectField
            id="accepted-quotation" label={t('cab.invoices.register.acceptedQuotation')} value={draftId} onChange={setDraftId}
            options={drafts.map((i) => ({ value: i.id, label: `${i.orderNumber} · ${i.clientName} · ${money(i, i.total)}` }))}
          />
        )}
      </ConfirmDialog>
    </CabLayout>
  )
}
