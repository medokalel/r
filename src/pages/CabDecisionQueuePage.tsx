import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CabLayout } from '@/components/layout/CabLayout'
import { CabHeader } from '@/components/dashboard/cab/CabHeader'
import { CabTourStep } from '@/components/dashboard/cab/CabDashboardTourStep'
import { useDecisionsTourSteps } from '@/config/decisionsTourSteps'
import { TablePagination } from '@/components/dashboard/TablePagination'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { DateRangePicker, type DateRange } from '@/components/ui/DateRangePicker'
import { SelectField } from '@/components/ui/Select'
import { AppIcon, ChevronDownIcon, DownloadTrayIcon, ExcelFileIcon, EyeIcon, PdfFileIcon, SearchIcon } from '@/components/icons'
import { getDecisionQueue } from '@/lib/api/cabDecisionsApi'
import type { DecisionQueueItem } from '@/lib/api/cabDecisionsApi'
import { downloadExcelCsv, downloadPdfFromTable, type TableColumn } from '@/lib/tableTools'
import { cn } from '@/lib/utils'
import { ScrollLock } from '@/components/ui/ScrollLock'

function toIsoDate(date: Date | null): string | undefined {
  if (!date) return undefined
  return date.toISOString().slice(0, 10)
}

export function CabDecisionQueuePage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const tourSteps = useDecisionsTourSteps()
  const [items, setItems] = useState<DecisionQueueItem[]>([])
  const [countries, setCountries] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [country, setCountry] = useState('all')
  const [status, setStatus] = useState('all')
  const [period, setPeriod] = useState<DateRange>({ from: null, to: null })
  const [sel, setSel] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [page, setPage] = useState(1)

  const selected = useMemo(() => items.find((i) => i.id === sel) ?? null, [items, sel])

  const load = async (f = { search, country, status, period }) => {
    setLoading(true)
    try {
      const d = await getDecisionQueue({
        searchQuery: f.search.trim() || undefined,
        country: f.country,
        status: f.status,
        startDate: toIsoDate(f.period.from),
        endDate: toIsoDate(f.period.to),
      })
      setItems(d)
      setCountries((prev) => [...new Set([...prev, ...d.map((x) => x.country).filter(Boolean)])].sort())
      setSel((p) => (p && d.some((x) => x.id === p) ? p : null))
    } catch (e) {
      console.error('Failed to load decisions:', e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const doExport = async (format: 'pdf' | 'xlsx') => {
    setBusy(true)
    try {
      const all = await getDecisionQueue({
        searchQuery: search.trim() || undefined,
        country,
        status,
        startDate: toIsoDate(period.from),
        endDate: toIsoDate(period.to),
      })
      const columns: TableColumn<DecisionQueueItem>[] = [
        { header: t('cab.decisions.table.file', 'File'), value: (row) => row.decisionId },
        { header: t('cab.decisions.table.client', 'Client'), value: (row) => row.clientName },
        { header: t('cab.applicationRegister.table.clientCode', 'Client ID'), value: (row) => row.clientId },
        { header: t('cab.decisions.country', 'Country'), value: (row) => countryLabel(row.country) },
        { header: t('cab.decisions.table.scheme', 'Scheme'), value: (row) => row.scheme },
        {
          header: t('cab.decisions.table.status', 'Review status'),
          value: (row) => statusLabel(row.reviewStatus, row.reviewStatusLabel),
          badge: true,
        },
        {
          header: t('cab.decisions.table.decisionMaker', 'Decision maker'),
          value: (row) => row.decisionMakerName || t('cab.decisions.unassigned', 'Unassigned'),
        },
        { header: t('cab.decisions.table.due', 'Due'), value: (row) => formatDate(row.dueDateRaw, row.dueDate) },
      ]
      const activeFilters = [
        search.trim() ? `${t('common.search', 'Search')}: ${search.trim()}` : '',
        country !== 'all' ? `${t('cab.decisions.country', 'Country')}: ${countryLabel(country)}` : '',
        status !== 'all' ? `${t('cab.decisions.status', 'Status')}: ${statusLabel(status, status)}` : '',
      ].filter(Boolean)
      const title = t('cab.decisions.title', 'Decision queue')
      if (format === 'pdf') {
        downloadPdfFromTable('decision-queue', title, columns, all, { title, filters: activeFilters })
      } else {
        downloadExcelCsv('decision-queue', columns, all, { title, filters: activeFilters })
      }
    } finally {
      setBusy(false)
    }
  }

  const doClear = () => {
    const emptyPeriod = { from: null, to: null }
    setSearch('')
    setCountry('all')
    setStatus('all')
    setPeriod(emptyPeriod)
    load({ search: '', country: 'all', status: 'all', period: emptyPeriod })
  }

  const statusLabel = (reviewStatus: string, fallback: string) =>
    t(`cab.decisions.statuses.${reviewStatus}`, fallback)
  const countryLabel = (value: string) => t(`cab.decisions.countries.${value}`, value)
  const formatDate = (raw: string | undefined, fallback: string) =>
    raw ? new Date(`${raw.slice(0, 10)}T00:00:00`).toLocaleDateString(i18n.language, { day: '2-digit', month: 'short', year: 'numeric' }) : fallback

  const getStatusBadge = (reviewStatus: string, label: string) => {
    const text = statusLabel(reviewStatus, label)
    switch (reviewStatus) {
      case 'decided_granted':
        return (
          <span className="inline-flex items-center justify-center rounded-[4px] bg-[#dcfce7] px-3 py-1 text-[12px] font-medium text-[#15803d] whitespace-nowrap">
            {text}
          </span>
        )
      case 'ready_for_decision':
        return (
          <span className="inline-flex items-center justify-center rounded-[4px] bg-[#e8edfc] px-3 py-1 text-[12px] font-medium text-primary whitespace-nowrap">
            {text}
          </span>
        )
      case 'decided_refused':
        return (
          <span className="inline-flex items-center justify-center rounded-[4px] bg-[#fee2e2] px-3 py-1 text-[12px] font-medium text-[#dc2626] whitespace-nowrap">
            {text}
          </span>
        )
      default:
        return (
          <span className="inline-flex items-center justify-center rounded-[4px] bg-[#fef9c3] px-3 py-1 text-[12px] font-medium text-[#a16207] whitespace-nowrap">
            {text}
          </span>
        )
    }
  }

  return (
    <CabLayout
      sidebarVariant="decisions"
      tourId="cab-decisions-queue"
      tourSteps={tourSteps}
    >
      <CabTourStep steps={tourSteps} stepId="decisions-header">
        <div>
          <CabHeader
            title={t('cab.decisions.headerTitle', 'Decisions')}
            notificationCount={3}
          />
        </div>
      </CabTourStep>
      <main className="flex flex-1 flex-col gap-5 overflow-auto p-6">
        <div className="flex min-w-0 flex-col gap-5">
          <div className="flex min-w-0 flex-col gap-5">
            {/* Filter Card */}
            <CabTourStep steps={tourSteps} stepId="decisions-search-filters">
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  load()
                }}
                className="rounded-[16px] border border-[#ececec] bg-white p-5 space-y-4"
              >
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
                  {/* Search */}
                  <div className="space-y-1.5">
                    <label className="text-[13px] font-medium text-neutral-800">
                      {t('common.search', 'Search')}
                    </label>
                    <div className="relative">
                      <input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder={t('cab.decisions.searchPlaceholder', 'Search ID, client name...')}
                        className="h-11 w-full rounded-[8px] border border-[#e2e2e2] bg-white ps-10 pe-4 text-[14px] text-neutral-900 placeholder:text-neutral-400 focus:border-primary focus:outline-none"
                      />
                      <div className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3 text-neutral-400">
                        <AppIcon icon={SearchIcon} size={18} />
                      </div>
                    </div>
                  </div>

                  {/* Received Period */}
                  <div className="space-y-1.5">
                    <label className="text-[13px] font-medium text-neutral-800">
                      {t('cab.decisions.receivedPeriod', 'Received period')}
                    </label>
                    <DateRangePicker
                      value={period}
                      onChange={setPeriod}
                      placeholder={t('cab.decisions.periodPlaceholder', 'DD/MM/YYYY - DD/MM/YYYY')}
                    />
                  </div>

                  {/* Country */}
                  <div className="space-y-1.5">
                    <label className="text-[13px] font-medium text-neutral-800">
                      {t('cab.decisions.country', 'Country')}
                    </label>
                    <SelectField
                      value={country}
                      onChange={setCountry}
                      options={[
                        { value: 'all', label: t('common.all', 'All') },
                        ...countries.map((c) => ({ value: c, label: countryLabel(c) })),
                      ]}
                    />
                  </div>

                  {/* Status */}
                  <div className="space-y-1.5">
                    <label className="text-[13px] font-medium text-neutral-800">
                      {t('cab.decisions.status', 'Status')}
                    </label>
                    <SelectField
                      value={status}
                      onChange={setStatus}
                      options={[
                        { value: 'all', label: t('common.all', 'All') },
                        { value: 'awaiting_technical_review', label: t('cab.decisions.statuses.awaiting_technical_review', 'Awaiting technical review') },
                        { value: 'ready_for_decision', label: t('cab.decisions.statuses.ready_for_decision', 'Ready for decision') },
                        { value: 'decided_granted', label: t('cab.decisions.statuses.decided_granted', 'Granted') },
                        { value: 'decided_deferred', label: t('cab.decisions.statuses.decided_deferred', 'Deferred') },
                        { value: 'decided_refused', label: t('cab.decisions.statuses.decided_refused', 'Refused') },
                      ]}
                    />
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="submit"
                    className="flex h-11 items-center gap-2 rounded-[8px] bg-primary px-5 text-[14px] font-medium text-white hover:bg-primary/90 transition-colors"
                  >
                    <AppIcon icon={SearchIcon} size={16} />
                    <span>{t('common.search', 'Search')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={doClear}
                    className="flex h-11 items-center justify-center rounded-[8px] border border-[#e2e2e2] px-4 text-[14px] font-medium text-neutral-600 hover:bg-neutral-50 transition-colors"
                  >
                    {t('common.clear', 'Clear')}
                  </button>
                </div>
              </form>
            </CabTourStep>

            {/* Decision Queue Section */}
            <CabTourStep steps={tourSteps} stepId="decisions-table">
              <section className="flex flex-col rounded-[16px] border border-[#ececec] bg-white py-5">
                <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5">
                  <div>
                    <h2 className="text-[20px] font-bold text-neutral-900">{t('cab.decisions.title', 'Decision queue')}</h2>
                    <p className="text-[13px] text-neutral-500">
                      {loading ? t('common.loading', 'Loading…') : `${items.length} ${t('cab.decisions.results', 'results')}`}
                    </p>
                  </div>

                  <DropdownMenu.Root>
                    <DropdownMenu.Trigger asChild>
                      <button
                        type="button"
                        disabled={busy || items.length === 0}
                        className="flex h-11 items-center gap-2 rounded-[8px] border border-[#e2e2e2] bg-white px-4 text-[14px] font-medium text-neutral-700 hover:bg-neutral-50 transition-colors disabled:opacity-60"
                      >
                        <AppIcon icon={DownloadTrayIcon} size={18} />
                        <span>{busy ? t('common.exporting', 'Exporting…') : t('common.export', 'Export')}</span>
                        <AppIcon icon={ChevronDownIcon} size={16} />
                      </button>
                    </DropdownMenu.Trigger>
                    <DropdownMenu.Portal>
                      <DropdownMenu.Content
                        align="end"
                        sideOffset={4}
                        className="z-50 min-w-[180px] rounded-[8px] border border-[#e2e2e2] bg-white p-1 shadow-lg"
                      >
                        <DropdownMenu.Item
                          onSelect={() => void doExport('pdf')}
                          className="flex cursor-pointer select-none items-center gap-2 rounded-[6px] px-3 py-2.5 text-[13px] font-medium text-neutral-800 outline-none data-[highlighted]:bg-neutral-50"
                        >
                          <AppIcon icon={PdfFileIcon} size={18} />
                          {t('cab.applicationRegister.exportPdf', 'Export PDF')}
                        </DropdownMenu.Item>
                        <DropdownMenu.Item
                          onSelect={() => void doExport('xlsx')}
                          className="flex cursor-pointer select-none items-center gap-2 rounded-[6px] px-3 py-2.5 text-[13px] font-medium text-neutral-800 outline-none data-[highlighted]:bg-neutral-50"
                        >
                          <AppIcon icon={ExcelFileIcon} size={18} />
                          {t('cab.applicationRegister.exportExcel', 'Export Excel (.xlsx)')}
                        </DropdownMenu.Item>
                      </DropdownMenu.Content>
                    </DropdownMenu.Portal>
                  </DropdownMenu.Root>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] border-collapse text-center">
                    <thead>
                      <tr className="bg-[#1236a3] text-white">
                        <th className="p-[18px] text-center text-[14px] font-medium">{t('cab.decisions.table.file', 'File')}</th>
                        <th className="p-[18px] text-center text-[14px] font-medium">{t('cab.decisions.table.client', 'Client')}</th>
                        <th className="p-[18px] text-center text-[14px] font-medium">{t('cab.decisions.table.scheme', 'Scheme')}</th>
                        <th className="p-[18px] text-center text-[14px] font-medium">{t('cab.decisions.table.status', 'Review status')}</th>
                        <th className="p-[18px] text-center text-[14px] font-medium">{t('cab.decisions.table.decisionMaker', 'Decision maker')}</th>
                        <th className="p-[18px] text-center text-[14px] font-medium">{t('cab.decisions.table.due', 'Due')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {loading ? (
                        <tr>
                          <td colSpan={6} className="p-[18px] text-center text-[14px] text-neutral-500">
                            {t('common.loading', 'Loading...')}
                          </td>
                        </tr>
                      ) : items.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="p-[18px] text-center text-[14px] text-neutral-500">
                            {t('cab.decisions.empty', 'No decisions match the current filters.')}
                          </td>
                        </tr>
                      ) : (
                        items.map((row, index) => (
                          <tr
                            key={row.id}
                            onClick={() => setSel(row.id)}
                            className={cn(
                              'cursor-pointer transition-colors',
                              selected?.id === row.id ? 'bg-[#e8edfc]/50' : index % 2 === 1 ? 'bg-[#f9fafc]' : '',
                              'hover:bg-[#e8edfc]/50'
                            )}
                          >
                            <td className="p-[18px] text-center text-[15px] font-semibold text-primary hover:underline">
                              {row.decisionId}
                              {row.auditPlanNumber && (
                                <span className="mt-0.5 block text-[12px] font-medium text-neutral-500" dir="auto">
                                  {t('cab.decisions.specialAudit', { plan: row.auditPlanNumber, defaultValue: 'Special audit {{plan}}' })}
                                </span>
                              )}
                            </td>
                            <td className="p-[18px] text-center">
                              <div className="text-[15px] font-semibold text-neutral-900">{row.clientName}</div>
                              <div className="text-[13px] text-neutral-500 font-mono">{row.clientId}</div>
                            </td>
                            <td className="p-[18px] text-center text-[15px] text-neutral-700">{row.scheme}</td>
                            <td className="p-[18px] text-center">
                              {index === 0 ? (
                                <CabTourStep steps={tourSteps} stepId="decisions-status-badge">
                                  {getStatusBadge(row.reviewStatus, row.reviewStatusLabel)}
                                </CabTourStep>
                              ) : (
                                getStatusBadge(row.reviewStatus, row.reviewStatusLabel)
                              )}
                            </td>
                            <td className="p-[18px] text-center text-[15px] text-neutral-700">{row.decisionMakerName}</td>
                            <td className="p-[18px] text-center text-[15px] text-neutral-700"><bdi>{formatDate(row.dueDateRaw, row.dueDate)}</bdi></td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination */}
                <TablePagination
                  page={page}
                  totalPages={1}
                  onPageChange={(nextPage) => setPage(nextPage)}
                  className="mt-5 px-5"
                />
              </section>
            </CabTourStep>
          </div>
        </div>

        {/* Selected Decision Slide-over Drawer (appears on row click, not static) */}
        {selected && (
          <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs transition-opacity animate-in fade-in duration-200">
            <ScrollLock />
            <div
              className="fixed inset-0"
              onClick={() => setSel(null)}
              aria-hidden="true"
            />
            <aside className="relative z-10 flex h-full w-full max-w-[380px] sm:max-w-[420px] flex-col justify-between overflow-y-auto bg-white p-6 shadow-2xl animate-in slide-in-from-end duration-300">
              <CabTourStep steps={tourSteps} stepId="decisions-summary-card">
                <div className="space-y-5">
                  {/* Header with Close Button */}
                  <div className="flex items-center justify-between border-b border-[#ececec] pb-4">
                    <div className="flex items-center gap-3">
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#e8edfc] text-primary">
                        <AppIcon icon={EyeIcon} size={20} />
                      </div>
                      <div>
                        <h2 className="text-[17px] font-bold text-neutral-900">{t('cab.decisions.selectedTitle', 'Selected decision')}</h2>
                        <p className="text-[13px] font-semibold text-primary font-mono">{selected.decisionId}</p>
                        {selected.auditPlanNumber && (
                          <p className="text-[12px] text-neutral-500">{t('cab.decisions.specialAudit', { plan: selected.auditPlanNumber, defaultValue: 'Special audit {{plan}}' })}</p>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSel(null)}
                      className="flex size-8 items-center justify-center rounded-full text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 transition-colors"
                      aria-label={t('common.close', 'Close')}
                    >
                      <span className="text-[22px] font-bold leading-none">×</span>
                    </button>
                  </div>

                  {/* Details Body matching Image 2 */}
                  <div className="space-y-4 text-[14px]">
                    <div>
                      <p className="text-[13px] font-medium text-neutral-500">{t('cab.decisions.client', 'Client')}</p>
                      <p className="text-[16px] font-bold text-neutral-900">{selected.clientName}</p>
                      <p className="text-[13px] font-mono text-neutral-500">{selected.clientId}</p>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <p className="text-[13px] font-medium text-neutral-500">{t('cab.decisions.scheme', 'Scheme')}</p>
                        <p className="text-[15px] font-bold text-neutral-900">{selected.scheme}</p>
                      </div>
                      <div>
                        <p className="text-[13px] font-medium text-neutral-500">{t('cab.decisions.country', 'Country')}</p>
                        <p className="text-[15px] font-bold text-neutral-900">{countryLabel(selected.country)}</p>
                      </div>
                    </div>

                    <div>
                      <p className="text-[13px] font-medium text-neutral-500 mb-1.5">{t('cab.decisions.status', 'Status')}</p>
                      {getStatusBadge(selected.reviewStatus, selected.reviewStatusLabel)}
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <p className="text-[13px] font-medium text-neutral-500">{t('cab.decisions.received', 'Received')}</p>
                        <p className="text-[15px] font-bold text-neutral-900"><bdi>{formatDate(selected.receivedDateRaw, selected.receivedDate)}</bdi></p>
                      </div>
                      <div>
                        <p className="text-[13px] font-medium text-neutral-500">{t('cab.decisions.due', 'Due')}</p>
                        <p className="text-[15px] font-bold text-neutral-900"><bdi>{formatDate(selected.dueDateRaw, selected.dueDate)}</bdi></p>
                      </div>
                    </div>

                    <div>
                      <p className="text-[13px] font-medium text-neutral-500">{t('cab.decisions.decisionMaker', 'Decision maker')}</p>
                      <p className="text-[15px] font-bold text-neutral-900">{selected.decisionMakerName}</p>
                    </div>
                  </div>
                </div>
              </CabTourStep>

              {/* Action Button at bottom */}
              <div className="flex flex-col gap-2 pt-6 border-t border-neutral-100">
                {selected.reviewStatus === 'awaiting_technical_review' && (
                  <button
                    type="button"
                    onClick={() => navigate(`/cab/decisions/${selected.id}/review`)}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-[8px] border border-primary bg-white px-4 text-[15px] font-semibold text-primary hover:bg-[#e8edfc] transition-all active:scale-[0.99]"
                  >
                    <span>{t('cab.decisions.startTechnicalReview', 'Start technical review')}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => navigate(`/cab/decisions/${selected.id}`)}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-[8px] bg-primary px-4 text-[15px] font-semibold text-white hover:bg-primary/90 transition-all active:scale-[0.99] shadow-sm"
                >
                  <AppIcon icon={EyeIcon} size={18} />
                  <span>{t('cab.decisions.openDecision', 'Open decision')}</span>
                </button>
              </div>
            </aside>
          </div>
        )}
      </main>
    </CabLayout>
  )
}
