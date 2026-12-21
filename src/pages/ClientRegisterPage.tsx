import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { CabLayout } from '@/components/layout/CabLayout'
import { CabHeader } from '@/components/dashboard/cab/CabHeader'
import { CabTourStep } from '@/components/dashboard/cab/CabDashboardTourStep'
import { useAuditClientsTourSteps } from '@/config/auditClientsTourSteps'
import { TablePagination } from '@/components/dashboard/TablePagination'
import { Button } from '@/components/ui/Button'
import { Checkbox } from '@/components/ui/Checkbox'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { DateRangePicker, type DateRange } from '@/components/ui/DateRangePicker'
import { AddCircleIcon, AppIcon, ChevronDownIcon, DownloadIcon, ExcelFileIcon, ExportIcon, FilterFunnelIcon, MoreIcon, PdfFileIcon, SearchIcon, UploadOutlineIcon } from '@/components/icons'
import { ClientImportModal } from '@/components/dashboard/cab/ClientImportModal'
import {
  listAllCabAuditClients,
  toClientRegisterEntry,
  type ClientRegisterEntry,
} from '@/lib/api/clientRegistrationApi'
import { downloadAuditClientImportTemplate } from '@/lib/api/cabClientImportApi'
import { getCountryOptions } from '@/lib/countries'
import { downloadExcelCsv, downloadPdfFromTable, matchesSearch, type TableColumn } from '@/lib/tableTools'
import { ROUTES } from '@/lib/routes'
import { cn } from '@/lib/utils'
import { getUserErrorMessage } from '@/lib/errorMessages'

const PAGE_SIZE = 10

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

function endOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999).getTime()
}

function ChevronSeparator() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="shrink-0 text-neutral-400 rtl-flip" aria-hidden>
      <path d="M9 18L15 12L9 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function ClientRegisterPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const tourSteps = useAuditClientsTourSteps()

  const [clients, setClients] = useState<ClientRegisterEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [importOpen, setImportOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [period, setPeriod] = useState<DateRange>({ from: null, to: null })
  const [countryFilter, setCountryFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [filtersOpen, setFiltersOpen] = useState(false)

  const countryOptions = useMemo(() => getCountryOptions(i18n.language), [i18n.language])

  const loadClients = useCallback(() => {
    setLoading(true)
    setError('')
    return listAllCabAuditClients()
      .then((items) => setClients(items.map(toClientRegisterEntry)))
      .catch((loadError: unknown) => {
        setError(getUserErrorMessage(loadError, t, { fallbackKey: 'cab.clientsPage.loadError' }))
      })
      .finally(() => setLoading(false))
  }, [t])

  useEffect(() => {
    void loadClients()
  }, [loadClients])

  const filtered = useMemo(() => {
    const periodStart = period.from ? startOfDay(period.from) : null
    // A single selected date means that full day. A completed range includes
    // every timestamp on its final day, rather than stopping at midnight.
    const periodEnd = period.to
      ? endOfDay(period.to)
      : period.from
        ? endOfDay(period.from)
        : null

    return clients.filter((client) => {
      const matchesQuery = matchesSearch(
        [client.code, client.name, client.contactName, client.contactEmail, client.city],
        query
      )
      const matchesCountry =
        countryFilter === 'all' || !client.countryCode || client.countryCode === countryFilter
      const addedAt = new Date(client.updatedAt).getTime()
      const hasValidDate = !Number.isNaN(addedAt)
      const matchesFrom = periodStart === null || (hasValidDate && addedAt >= periodStart)
      const matchesTo = periodEnd === null || (hasValidDate && addedAt <= periodEnd)
      return matchesQuery && matchesCountry && matchesFrom && matchesTo
    })
  }, [clients, query, countryFilter, period])

  // A changed filter can hide previously selected rows, so drop the selection
  // whenever the filtered set itself changes shape.
  useEffect(() => {
    setSelectedIds([])
  }, [query, countryFilter, period])

  const toggleSelected = (id: string) =>
    setSelectedIds((previous) => (previous.includes(id) ? previous.filter((selectedId) => selectedId !== id) : [...previous, id]))

  const allFilteredSelected = filtered.length > 0 && filtered.every((client) => selectedIds.includes(client.id))
  const toggleSelectAll = () => setSelectedIds(allFilteredSelected ? [] : filtered.map((client) => client.id))

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const rangeFrom = filtered.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1
  const rangeTo = Math.min(currentPage * PAGE_SIZE, filtered.length)

  const hasActiveFilters = Boolean(query || period.from || period.to || countryFilter !== 'all')
  // Filters that live in the phone sheet (search stays inline, so it is not counted).
  const activeFilterCount = (period.from || period.to ? 1 : 0) + (countryFilter !== 'all' ? 1 : 0)
  const clearFilters = () => {
    setQuery('')
    setPeriod({ from: null, to: null })
    setCountryFilter('all')
    setPage(1)
  }

  const formatDate = (iso: string) => {
    const date = new Date(iso)
    if (Number.isNaN(date.getTime())) return '—'
    return new Intl.DateTimeFormat(i18n.language, { day: '2-digit', month: 'short', year: 'numeric' }).format(date)
  }

  const exportColumns: TableColumn<ClientRegisterEntry>[] = [
    { header: t('cab.clientRegister.table.code'), value: (row) => row.code },
    { header: t('cab.clientRegister.table.client'), value: (row) => row.name },
    {
      header: t('cab.clientRegister.table.city'),
      value: (row) => row.city || '—',
    },
    { header: t('cab.clientRegister.table.primaryContact'), value: (row) => row.contactName },
    { header: 'Email', value: (row) => row.contactEmail },
    { header: t('cab.clientRegister.table.updated'), value: (row) => formatDate(row.updatedAt) },
  ]

  const exportRows = selectedIds.length > 0 ? filtered.filter((client) => selectedIds.includes(client.id)) : filtered

  const handleExportPdf = () =>
    downloadPdfFromTable('client-register.pdf', t('cab.clientRegister.title'), exportColumns, exportRows)
  const handleExportExcel = () => downloadExcelCsv('client-register.csv', exportColumns, exportRows)

  const columns: { key: string; label: string }[] = [
    { key: 'code', label: t('cab.clientRegister.table.code') },
    { key: 'name', label: t('cab.clientRegister.table.client') },
    { key: 'city', label: t('cab.clientRegister.table.city') },
    { key: 'contact', label: t('cab.clientRegister.table.primaryContact') },
    { key: 'updated', label: t('cab.clientRegister.table.updated') },
  ]

  return (
    <CabLayout tourId="audit-clients-register" tourSteps={tourSteps}>
      <CabTourStep steps={tourSteps} stepId="audit-clients-header">
        <div>
          <CabHeader title={t('cab.clientRegister.title')} notificationCount={3} />
        </div>
      </CabTourStep>
      <main className="flex flex-1 flex-col gap-5 overflow-auto p-6">
        <nav className="flex min-w-0 flex-wrap items-center gap-2 text-[13px]" aria-label="breadcrumb">
          <Link to={ROUTES.workspace} className="font-light text-neutral-400 hover:text-primary">
            {t('cab.clientRegister.breadcrumbParent')}
          </Link>
          <ChevronSeparator />
          <span className="font-medium text-neutral-700">{t('cab.clientRegister.title')}</span>
        </nav>

        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-[28px] font-bold leading-tight text-neutral-900">{t('cab.clientRegister.title')}</h1>
            <p className="mt-1 text-[14px] text-neutral-500">{t('cab.clientRegister.subtitle')}</p>
          </div>
          <div className="register-actions flex shrink-0 flex-wrap items-center justify-end gap-3">
            <Button
              variant="outline"
              icon={<AppIcon icon={DownloadIcon} size={20} />}
              onClick={() => downloadAuditClientImportTemplate()}
            >
              {t('cab.clientRegister.import.downloadTemplate')}
            </Button>
            <Button
              variant="outline"
              icon={<AppIcon icon={UploadOutlineIcon} size={20} />}
              onClick={() => setImportOpen(true)}
            >
              {t('cab.clientRegister.import.action')}
            </Button>
            <CabTourStep steps={tourSteps} stepId="audit-clients-new-btn" className="w-auto shrink-0">
              <Button
                variant="primary"
                icon={<AppIcon icon={AddCircleIcon} size={20} />}
                onClick={() => navigate('/cab/clients/new')}
                className="flex-1 sm:flex-none"
              >
                {t('cab.clientRegister.newClient')}
              </Button>
              {selectedIds.length > 0 && (
                <span className="text-[13px] font-medium text-primary">
                  {t('cab.clientRegister.selectedCount', { count: selectedIds.length })}
                </span>
              )}
            </CabTourStep>
            {selectedIds.length > 0 && (
              <span className="text-[13px] font-medium text-primary">
                {t('cab.clientRegister.selectedCount', { count: selectedIds.length })}
              </span>
            )}
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <Button
                  variant="outline"
                  icon={<AppIcon icon={ExportIcon} size={20} />}
                  disabled={filtered.length === 0}
                >
                  {t('cab.clientRegister.export')}
                  <AppIcon icon={ChevronDownIcon} size={16} />
                </Button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="end"
                  sideOffset={4}
                  className="z-50 min-w-[180px] rounded-[8px] border border-[#e2e2e2] bg-white p-1 shadow-lg"
                >
                  <DropdownMenu.Item
                    onSelect={handleExportPdf}
                    className="flex cursor-pointer select-none items-center gap-2 rounded-[6px] px-3 py-2.5 text-[13px] font-medium text-neutral-800 outline-none data-[highlighted]:bg-neutral-50"
                  >
                    <AppIcon icon={PdfFileIcon} size={18} />
                    {t('cab.clientRegister.exportPdf')}
                  </DropdownMenu.Item>
                  <DropdownMenu.Item
                    onSelect={handleExportExcel}
                    className="flex cursor-pointer select-none items-center gap-2 rounded-[6px] px-3 py-2.5 text-[13px] font-medium text-neutral-800 outline-none data-[highlighted]:bg-neutral-50"
                  >
                    <AppIcon icon={ExcelFileIcon} size={18} />
                    {t('cab.clientRegister.exportExcel')}
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          </div>
        </div>

        {error && (
          <p role="alert" className="text-[14px] text-error-500">
            {error}
          </p>
        )}

        <CabTourStep steps={tourSteps} stepId="audit-clients-filters">
        <section className="rounded-[16px] border border-[#ececec] bg-white p-3 sm:p-5">
          {/* Phone: search stays inline, everything else moves into the sheet so the list stays above the fold. */}
          <div className="flex items-center gap-2 sm:hidden">
            <div className="relative min-w-0 flex-1">
              <span className="pointer-events-none absolute inset-y-0 start-3 flex items-center text-neutral-400">
                <AppIcon icon={SearchIcon} size={18} />
              </span>
              <input
                type="text"
                value={query}
                onChange={(event) => {
                  setPage(1)
                  setQuery(event.target.value)
                }}
                placeholder={t('cab.clientRegister.filters.searchPlaceholder')}
                aria-label={t('cab.clientRegister.filters.search')}
                className="h-11 w-full rounded-[8px] border border-[#e2e2e2] bg-white ps-10 pe-3 text-[14px] text-neutral-900 placeholder:text-neutral-400 focus:border-primary focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => setFiltersOpen(true)}
              aria-expanded={filtersOpen}
              className="flex h-11 shrink-0 items-center gap-2 rounded-[8px] border border-[#e2e2e2] px-3 text-[14px] font-medium text-neutral-700"
            >
              <AppIcon icon={FilterFunnelIcon} size={18} />
              {t('cab.clientRegister.filters.filters')}
              {activeFilterCount > 0 && (
                <span className="flex size-5 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-white">
                  {activeFilterCount}
                </span>
              )}
            </button>
          </div>

          <div className="hidden sm:block">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-[2fr_1.4fr_1.2fr_auto] lg:items-end">
            <div className="flex flex-col gap-2">
              <span className="text-[13px] font-semibold text-neutral-700">
                {t('cab.clientRegister.filters.search')}
              </span>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 start-3 flex items-center text-neutral-400">
                  <AppIcon icon={SearchIcon} size={18} />
                </span>
                <input
                  type="text"
                  value={query}
                  onChange={(event) => {
                    setPage(1)
                    setQuery(event.target.value)
                  }}
                  placeholder={t('cab.clientRegister.filters.searchPlaceholder')}
                  className="h-11 w-full rounded-[8px] border border-[#e2e2e2] bg-white ps-10 pe-3 text-[14px] text-neutral-900 placeholder:text-neutral-400 focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-[13px] font-semibold text-neutral-700">
                {t('cab.clientRegister.filters.addedPeriod')}
              </span>
              <DateRangePicker
                value={period}
                onChange={(next) => {
                  setPage(1)
                  setPeriod(next)
                }}
                placeholder={t('cab.clientRegister.filters.addedPeriodPlaceholder')}
              />
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-[13px] font-semibold text-neutral-700">
                {t('cab.clientRegister.filters.country')}
              </span>
              <SearchableSelect
                value={countryFilter}
                onChange={(value) => {
                  setPage(1)
                  setCountryFilter(value)
                }}
                options={[
                  { value: 'all', label: t('cab.clientRegister.filters.allCountries') },
                  ...countryOptions.map((option) => ({
                    value: option.code,
                    label: `${option.flag} ${option.name}`,
                  })),
                ]}
                searchPlaceholder={t('common.search')}
              />
            </div>

            <div className="flex items-end justify-start lg:justify-end">
              <button
                type="button"
                onClick={clearFilters}
                disabled={!hasActiveFilters}
                className="h-11 whitespace-nowrap text-[14px] font-medium text-primary hover:underline disabled:cursor-not-allowed disabled:text-neutral-300 disabled:no-underline"
              >
                {t('cab.clientRegister.clearFilters')}
              </button>
            </div>
          </div>
          </div>
        </section>

        {filtersOpen && (
          <div className="fixed inset-0 z-[60] sm:hidden">
            <div className="absolute inset-0 bg-black/40" onClick={() => setFiltersOpen(false)} aria-hidden />
            <div
              role="region"
              aria-label={t('cab.clientRegister.filters.filters')}
              className="absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-[20px] bg-white p-4 pb-[calc(env(safe-area-inset-bottom)+16px)]"
            >
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-neutral-200" />
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-[16px] font-semibold text-neutral-900">
                  {t('cab.clientRegister.filters.filters')}
                </h2>
                <button
                  type="button"
                  onClick={() => setFiltersOpen(false)}
                  className="text-[13px] font-medium text-neutral-500"
                >
                  {t('common.close')}
                </button>
              </div>

              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-2">
                  <span className="text-[13px] font-semibold text-neutral-700">
                    {t('cab.clientRegister.filters.addedPeriod')}
                  </span>
                  <DateRangePicker
                    value={period}
                    onChange={(next) => {
                      setPage(1)
                      setPeriod(next)
                    }}
                    placeholder={t('cab.clientRegister.filters.addedPeriodPlaceholder')}
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <span className="text-[13px] font-semibold text-neutral-700">
                    {t('cab.clientRegister.filters.country')}
                  </span>
                  <SearchableSelect
                    value={countryFilter}
                    onChange={(value) => {
                      setPage(1)
                      setCountryFilter(value)
                    }}
                    options={[
                      { value: 'all', label: t('cab.clientRegister.filters.allCountries') },
                      ...countryOptions.map((option) => ({
                        value: option.code,
                        label: `${option.flag} ${option.name}`,
                      })),
                    ]}
                    searchPlaceholder={t('common.search')}
                  />
                </div>
              </div>

              <div className="mt-5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={clearFilters}
                  disabled={!hasActiveFilters}
                  className="h-11 flex-1 rounded-[8px] border border-[#e2e2e2] text-[14px] font-medium text-primary disabled:cursor-not-allowed disabled:border-neutral-200 disabled:text-neutral-300"
                >
                  {t('cab.clientRegister.clearFilters')}
                </button>
                <button
                  type="button"
                  onClick={() => setFiltersOpen(false)}
                  className="h-11 flex-1 rounded-[8px] bg-primary text-[14px] font-medium text-white"
                >
                  {t('cab.clientRegister.filters.showResults')}
                </button>
              </div>
            </div>
          </div>
        )}
        </CabTourStep>

        <CabTourStep steps={tourSteps} stepId="audit-clients-table">
        <section className="flex flex-col rounded-[16px] border border-[#ececec] bg-white py-5">
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[900px] border-collapse text-center">
              <thead>
                <tr className="bg-[#1236a3] text-white">
                  <th className="w-10 px-4 py-4">
                    <Checkbox
                      checked={allFilteredSelected}
                      onChange={toggleSelectAll}
                      aria-label={t('common.selectAll')}
                      className="[&>span]:border-white/70"
                    />
                  </th>
                  {columns.map((column) => (
                    <th key={column.key} className="px-4 py-4 text-[14px] font-medium">
                      {column.label}
                    </th>
                  ))}
                  <th className="px-4 py-4 text-[14px] font-medium">
                    {paginated.length === 0 ? (
                      <CabTourStep steps={tourSteps} stepId="audit-clients-actions">
                        <span className="sr-only">{t('cab.clientRegister.table.actions')}</span>
                      </CabTourStep>
                    ) : (
                      <span className="sr-only">{t('cab.clientRegister.table.actions')}</span>
                    )}
                  </th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={columns.length + 2} className="px-4 py-8 text-[15px] text-neutral-500">
                      {t('common.loading')}
                    </td>
                  </tr>
                ) : paginated.length === 0 ? (
                  <tr>
                    <td colSpan={columns.length + 2} className="px-4 py-8 text-[15px] text-neutral-500">
                      {t('cab.clientRegister.empty')}
                    </td>
                  </tr>
                ) : (
                  paginated.map((client, index) => (
                    <tr key={client.id} className={cn(index % 2 ? 'bg-[#f9fafc]' : '')}>
                      <td className="px-4 py-4">
                        <Checkbox
                          checked={selectedIds.includes(client.id)}
                          onChange={() => toggleSelected(client.id)}
                          aria-label={client.name}
                        />
                      </td>
                      <td className="px-4 py-4 font-medium text-[15px] text-primary" dir="ltr">
                        {client.code}
                      </td>
                      <td className="px-4 py-4 font-medium text-[15px] text-neutral-900">{client.name}</td>
                      <td className="px-4 py-4 text-[14px] text-neutral-700">{client.city || '—'}</td>
                      <td className="px-4 py-4 text-start">
                        {client.contactName && <p className="text-[14px] font-medium text-neutral-900">{client.contactName}</p>}
                        <p className="text-[13px] text-neutral-500" dir="ltr">
                          {client.contactEmail || '—'}
                        </p>
                      </td>
                      <td className="px-4 py-4 text-[14px] text-neutral-700" dir="ltr">
                        {formatDate(client.updatedAt)}
                      </td>
                      <td className="px-4 py-4">
                        <CabTourStep steps={tourSteps} stepId={index === 0 ? 'audit-clients-actions' : undefined}>
                        <div className="flex items-center justify-center">
                          <DropdownMenu.Root>
                            <DropdownMenu.Trigger asChild>
                              <button
                                type="button"
                                aria-label={t('cab.clientRegister.table.actions')}
                                className="flex size-9 items-center justify-center rounded-[8px] text-neutral-500 hover:bg-neutral-50 hover:text-primary"
                              >
                                <AppIcon icon={MoreIcon} size={20} className="rotate-90" />
                              </button>
                            </DropdownMenu.Trigger>
                            <DropdownMenu.Portal>
                              <DropdownMenu.Content
                                align="end"
                                sideOffset={4}
                                className="z-50 min-w-[170px] rounded-[8px] border border-[#e2e2e2] bg-white p-1 shadow-lg"
                              >
                                <DropdownMenu.Item
                                  onSelect={() => navigate(`/cab/clients/${client.id}`)}
                                  className="cursor-pointer select-none rounded-[6px] px-3 py-2.5 text-start text-[13px] font-medium text-neutral-800 outline-none data-[highlighted]:bg-neutral-50"
                                >
                                  {t('cab.clientRegister.rowActions.view')}
                                </DropdownMenu.Item>
                                <DropdownMenu.Item
                                  onSelect={() => navigate(`/cab/clients/${client.id}/profile`)}
                                  className="cursor-pointer select-none rounded-[6px] px-3 py-2.5 text-start text-[13px] font-medium text-neutral-800 outline-none data-[highlighted]:bg-neutral-50"
                                >
                                  {t('cab.clientRegister.rowActions.edit')}
                                </DropdownMenu.Item>
                              </DropdownMenu.Content>
                            </DropdownMenu.Portal>
                          </DropdownMenu.Root>
                        </div>
                        </CabTourStep>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="space-y-3 px-5 md:hidden">
            {loading ? (
              <p className="py-6 text-center text-[14px] text-neutral-500">{t('common.loading')}</p>
            ) : paginated.length === 0 ? (
              <p className="py-6 text-center text-[14px] text-neutral-500">{t('cab.clientRegister.empty')}</p>
            ) : (
              paginated.map((client) => (
                <div
                  key={client.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => navigate(`/cab/clients/${client.id}`)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') navigate(`/cab/clients/${client.id}`)
                  }}
                  className="w-full cursor-pointer rounded-[12px] border border-[#ececec] p-4 text-start"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div onClick={(event) => event.stopPropagation()}>
                        <Checkbox
                          checked={selectedIds.includes(client.id)}
                          onChange={() => toggleSelected(client.id)}
                          aria-label={client.name}
                        />
                      </div>
                      <p className="font-semibold text-[14px] text-primary" dir="ltr">
                        {client.code}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-[13px] text-neutral-600">
                      {client.city || '—'}
                    </span>
                  </div>
                  <p className="mt-2 text-[14px] font-medium text-neutral-900">{client.name}</p>
                  {client.contactName && <p className="text-[13px] text-neutral-500">{client.contactName}</p>}
                  <p className="text-[13px] text-neutral-500" dir="ltr">
                    {client.contactEmail}
                  </p>
                  <p className="mt-2 text-[13px] text-neutral-500" dir="ltr">
                    {formatDate(client.updatedAt)}
                  </p>
                </div>
              ))
            )}
          </div>

          {filtered.length > 0 && (
            <div className="mt-5 flex flex-col gap-3 border-t border-[#ececec] px-5 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[13px] text-neutral-500">
                {t('cab.clientRegister.showingRange', { from: rangeFrom, to: rangeTo, total: filtered.length })}
              </p>
              <TablePagination page={currentPage} totalPages={totalPages} onPageChange={setPage} />
            </div>
          )}
        </section>
        </CabTourStep>
      </main>
      <ClientImportModal
        open={importOpen}
        onOpenChange={setImportOpen}
        onImported={() => void loadClients()}
      />
    </CabLayout>
  )
}