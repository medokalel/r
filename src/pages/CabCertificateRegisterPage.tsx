import { useEffect, useMemo, useState } from 'react'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { useMay } from '@/lib/subscription/store'
import { Link, useNavigate } from 'react-router-dom'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { CabLayout } from '@/components/layout/CabLayout'
import { CabHeader } from '@/components/dashboard/cab/CabHeader'
import { CabMobileFilters } from '@/components/dashboard/cab/CabMobileFilters'
import { CabTourStep } from '@/components/dashboard/cab/CabDashboardTourStep'
import { useCertificateRegisterTourSteps } from '@/config/certificateRegisterTourSteps'
import { TablePagination } from '@/components/dashboard/TablePagination'
import { Button } from '@/components/ui/Button'
import { SelectField } from '@/components/ui/Select'
import { DateRangePicker, type DateRange } from '@/components/ui/DateRangePicker'
import {
  AddCircleIcon,
  AppIcon,
  CertificateBadgeIcon,
  EditIcon,
  EyeIcon,
  MoreIcon,
  RefreshIcon,
  SearchIcon,
  TrashIcon,
  CheckIcon,
  ErrorCircleIcon,
} from '@/components/icons'
import { PrepareCertificateDialog } from '@/components/dashboard/cab/certificate/PrepareCertificateDialog'
import { ExportMenuButton } from '@/components/ui/ExportMenuButton'
import {
  listCabCertificates,
  type CertificateRegisterItem,
  type CertificateStatus,
} from '@/lib/api/cabCertificatesApi'
import {
  CERTIFICATE_STATUS_LABEL_KEYS as STATUS_LABEL_KEYS,
  CERTIFICATE_STATUS_STYLES as statusStyles,
} from '@/lib/certificateStatus'
import { clientCertificateStatusLabelKey } from '@/lib/clientCertificates'
import { getCountryOptions } from '@/lib/countries'
import { downloadExcelCsv, downloadPdfFromTable, matchesSearch, type TableColumn } from '@/lib/tableTools'
import { isoDay } from '@/lib/timeZone'
import { cn } from '@/lib/utils'
import { ROUTES, cabPrepareCertificatePath } from '@/lib/routes'

function Chevron() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="shrink-0 text-neutral-400 rtl-flip" aria-hidden>
      <path d="M9 18L15 12L9 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

const PAGE_SIZE = 10

export function CabCertificateRegisterPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const mayIssue = useMay()('issueCertificate')
  const tourSteps = useCertificateRegisterTourSteps()

  const [certificates, setCertificates] = useState<CertificateRegisterItem[]>([])
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [loading, setLoading] = useState(true)

  const [query, setQuery] = useState('')
  const [period, setPeriod] = useState<DateRange>({ from: null, to: null })
  const [countryFilter, setCountryFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [exporting, setExporting] = useState(false)
  const [prepareOpen, setPrepareOpen] = useState(false)

  const countryOptions = useMemo(() => getCountryOptions(i18n.language), [i18n.language])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    listCabCertificates()
      .then((data) => {
        if (!cancelled) setCertificates(data)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const filtered = useMemo(() => {
    return certificates.filter((cert) => {
      const matchesQuery = matchesSearch(
        [cert.certificateNumber, cert.clientName, cert.clientId],
        query,
      )
      const matchesCountry = countryFilter === 'all' || cert.countryCode === countryFilter
      const matchesStatus = statusFilter === 'all' || cert.status === statusFilter
      const day = isoDay(cert.issuedAt)
      const matchesFrom = !period.from || day >= isoDay(period.from)
      const matchesTo = !period.to || day <= isoDay(period.to)
      return matchesQuery && matchesCountry && matchesStatus && matchesFrom && matchesTo
    })
  }, [certificates, query, countryFilter, statusFilter, period])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  const hasActiveFilters = Boolean(
    query || period.from || period.to || countryFilter !== 'all' || statusFilter !== 'all',
  )

  const clearFilters = () => {
    setQuery('')
    setPeriod({ from: null, to: null })
    setCountryFilter('all')
    setStatusFilter('all')
    setPage(1)
  }

  const statusLabel = (status: CertificateStatus, tr = t) => tr(clientCertificateStatusLabelKey(status))

  const countryName = (code: string) => countryOptions.find((option) => option.code === code)?.name ?? code

  const formatDate = (iso: string | null, language = i18n.language) =>
    iso
      ? new Intl.DateTimeFormat(language, { day: '2-digit', month: 'short', year: 'numeric' }).format(
          new Date(iso),
        )
      : '—'

  const exportColumnsIn = (t: TFunction, language: string): TableColumn<CertificateRegisterItem>[] => [
    { header: t('cab.certificateRegister.table.number'), value: (row) => row.certificateNumber },
    { header: t('cab.certificateRegister.table.client'), value: (row) => row.clientName },
    { header: t('cab.certificateRegister.table.standard'), value: (row) => row.standard },
    { header: t('cab.certificateRegister.table.scope'), value: (row) => row.scope },
    { header: t('cab.certificateRegister.table.validUntil'), value: (row) => formatDate(row.validUntil, language) },
    { header: t('cab.certificateRegister.table.status'), value: (row) => statusLabel(row.status, t) },
  ]

  const handleExportExcel = () => {
    setExporting(true)
    try {
      downloadExcelCsv('certificate-register.xlsx', exportColumnsIn(t, i18n.language), filtered)
    } finally {
      setExporting(false)
    }
  }
  const handleExportPdf = () =>
    downloadPdfFromTable('certificate-register.pdf', ({ t, lang }) => ({ title: t('cab.certificateRegister.title'), columns: exportColumnsIn(t, lang), rows: filtered }))

  /** Which row actions are valid for a given status — mirrors the lifecycle
   *  rules in the handoff notes (issue requires a draft, reissue/suspend/
   *  withdraw require an already-issued certificate). */
  /** Issuing happens on the prepare page; suspend / withdraw / reissue have no backend yet. */
  function availableActions(cert: CertificateRegisterItem) {
    return mayIssue && cert.status === 'DRAFT' ? (['prepareCertificate', 'issue'] as const) : (['view'] as const)
  }

  const actionIcon = {
    prepareCertificate: CertificateBadgeIcon,
    view: EyeIcon,
    editDraft: EditIcon,
    issue: CheckIcon,
    reissue: RefreshIcon,
    suspend: ErrorCircleIcon,
    withdraw: TrashIcon,
  } as const

  return (
    <CabLayout tourId="cab-certificate-register" tourSteps={tourSteps}>
      <CabHeader title={t('cab.certificateRegister.title')} notificationCount={3} />
      <main className="flex flex-1 flex-col gap-5 overflow-auto p-6">
        <nav className="flex min-w-0 flex-wrap items-center gap-2 text-[13px]" aria-label="breadcrumb">
          <Link to={ROUTES.workspace} className="font-light text-neutral-400 hover:text-primary">
            {t('cab.certificateRegister.breadcrumbParent')}
          </Link>
          <Chevron />
          <span className="font-medium text-neutral-700">{t('cab.certificateRegister.title')}</span>
        </nav>

        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <CabTourStep steps={tourSteps} stepId="certificate-register-header">
            <div>
              <h1 className="text-[28px] font-bold leading-tight text-neutral-900">
                {t('cab.certificateRegister.title')}
              </h1>
              <p className="mt-1 text-[14px] text-neutral-500">{t('cab.certificateRegister.subtitle')}</p>
            </div>
          </CabTourStep>
          <div className="register-actions flex w-full flex-wrap shrink-0 items-center gap-3 sm:w-auto">
            {mayIssue && <CabTourStep steps={tourSteps} stepId="certificate-register-prepare-btn">
              <Button
                variant="primary"
                icon={<AppIcon icon={AddCircleIcon} size={20} />}
                onClick={() => setPrepareOpen(true)}
                className="w-full sm:w-auto whitespace-nowrap"
              >
                {t('cab.certificateRegister.prepareCertificate')}
              </Button>
            </CabTourStep>}
            <ExportMenuButton
              exporting={exporting}
              disabled={filtered.length === 0}
              onExportExcel={handleExportExcel}
              onExportPdf={handleExportPdf}
              label={t('cab.certificateRegister.export')}
              excelLabel={t('cab.certificateRegister.exportExcel')}
            />
          </div>
        </div>

        {/* Filters */}
        <CabTourStep steps={tourSteps} stepId="certificate-register-filters">
                    <CabMobileFilters
            search={{
              value: query,
              onChange: (value) => {
                setPage(1)
                setQuery(value)
              },
              placeholder: t('cab.certificateRegister.filters.searchPlaceholder'),
              label: t('cab.certificateRegister.filters.search'),
            }}
            activeCount={(query ? 1 : 0) + (period.from || period.to ? 1 : 0) + (countryFilter !== 'all' ? 1 : 0) + (statusFilter !== 'all' ? 1 : 0)}
            open={filtersOpen}
            onOpen={() => setFiltersOpen(true)}
            onClose={() => setFiltersOpen(false)}
          >
<section className="cab-filters-card rounded-[16px] border border-[#ececec] bg-white p-5" data-open={filtersOpen}>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-[2fr_1.6fr_1fr_1fr_auto] lg:items-end">
              <div className="flex flex-col gap-2">
                <label htmlFor="certificate-search" className="text-[13px] font-semibold text-neutral-700">
                  {t('cab.certificateRegister.filters.search')}
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 start-3 flex items-center text-neutral-400">
                    <AppIcon icon={SearchIcon} size={18} />
                  </span>
                  <input
                    id="certificate-search"
                    type="text"
                    value={query}
                    onChange={(event) => {
                      setPage(1)
                      setQuery(event.target.value)
                    }}
                    placeholder={t('cab.certificateRegister.filters.searchPlaceholder')}
                    className="h-11 w-full rounded-[8px] border border-[#e2e2e2] bg-white ps-10 pe-3 text-[14px] text-neutral-900 placeholder:text-neutral-400 focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <span className="text-[13px] font-semibold text-neutral-700">
                  {t('cab.certificateRegister.filters.issuePeriod')}
                </span>
                <DateRangePicker
                  value={period}
                  onChange={(next) => {
                    setPage(1)
                    setPeriod(next)
                  }}
                />
              </div>

              <div className="flex flex-col gap-2">
                <span className="text-[13px] font-semibold text-neutral-700">
                  {t('cab.certificateRegister.filters.country')}
                </span>
                <SelectField
                  value={countryFilter}
                  onChange={(value) => {
                    setPage(1)
                    setCountryFilter(value)
                  }}
                  options={[
                    { value: 'all', label: t('cab.certificateRegister.filters.allCountries') },
                    ...countryOptions.map((option) => ({
                      value: option.code,
                      label: `${option.flag} ${option.name}`,
                      textValue: option.name,
                    })),
                  ]}
                />
              </div>

              <div className="flex flex-col gap-2">
                <span className="text-[13px] font-semibold text-neutral-700">
                  {t('cab.certificateRegister.filters.status')}
                </span>
                <SelectField
                  value={statusFilter}
                  onChange={(value) => {
                    setPage(1)
                    setStatusFilter(value)
                  }}
                  options={[
                    { value: 'all', label: t('cab.certificateRegister.filters.allStatuses') },
                    ...(Object.keys(STATUS_LABEL_KEYS) as CertificateStatus[]).map((status) => ({
                      value: status,
                      label: statusLabel(status),
                    })),
                  ]}
                />
              </div>

              <div className="flex items-end justify-start lg:justify-end">
                <button
                  type="button"
                  onClick={clearFilters}
                  disabled={!hasActiveFilters}
                  className="h-11 whitespace-nowrap text-[14px] font-medium text-primary hover:underline disabled:cursor-not-allowed disabled:text-neutral-300 disabled:no-underline"
                >
                  {t('cab.certificateRegister.clearFilters')}
                </button>
              </div>
            </div>
          </section>
          </CabMobileFilters>
        </CabTourStep>

        <CabTourStep steps={tourSteps} stepId="certificate-register-table">
          <section className="flex flex-col rounded-[16px] border border-[#ececec] bg-white py-5">
            <p className="mb-4 px-5 text-[13px] text-neutral-500">
              {loading
                ? t('common.loading')
                : t('cab.certificateRegister.resultCount', { count: filtered.length })}
            </p>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[960px] border-collapse text-center">
                <thead>
                  <tr className="bg-[#1236a3] text-white">
                    <th className="px-4 py-4 text-[14px] font-medium">{t('cab.certificateRegister.table.number')}</th>
                    <th className="px-4 py-4 text-[14px] font-medium">{t('cab.certificateRegister.table.client')}</th>
                    <th className="px-4 py-4 text-[14px] font-medium">{t('cab.certificateRegister.table.standard')}</th>
                    <th className="px-4 py-4 text-[14px] font-medium">{t('cab.certificateRegister.table.scope')}</th>
                    <th className="px-4 py-4 text-[14px] font-medium">{t('cab.certificateRegister.table.validUntil')}</th>
                    <th className="px-4 py-4 text-[14px] font-medium">{t('cab.certificateRegister.table.status')}</th>
                    <th className="px-4 py-4 text-[14px] font-medium">
                      <span className="sr-only">{t('cab.certificateRegister.table.actions')}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-[15px] text-neutral-500">
                        {t('common.loading')}
                      </td>
                    </tr>
                  ) : paginated.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-[15px] text-neutral-500">
                        {t('cab.certificateRegister.empty')}
                      </td>
                    </tr>
                  ) : (
                    paginated.map((cert, index) => (
                      <tr key={cert.id} className={cn(index % 2 ? 'bg-[#f9fafc]' : '')}>
                        <td className="px-4 py-4 font-medium text-[15px] text-primary" dir="ltr">
                          {cert.certificateNumber}
                        </td>
                        <td className="px-4 py-4">
                          <div className="font-medium text-[15px] text-neutral-900">{cert.clientName}</div>
                          <div className="text-[12px] text-neutral-500">
                            <bdi dir="ltr">{cert.clientId}</bdi>
                            <span className="mx-1">|</span>
                            {countryName(cert.countryCode)}
                          </div>
                        </td>
                        <td className="px-4 py-4 text-[15px] text-neutral-700">{cert.standard}</td>
                        <td className="max-w-[280px] px-4 py-4 text-start text-[14px] text-neutral-600">
                          {cert.scope}
                        </td>
                        <td className="px-4 py-4 text-[15px] text-neutral-700">
                          <bdi>{formatDate(cert.validUntil)}</bdi>
                        </td>
                        <td className="px-4 py-4">
                          <span
                            className={cn(
                              'inline-flex items-center justify-center rounded-[4px] px-3 py-1 text-[12px] font-medium whitespace-nowrap',
                              statusStyles[cert.status],
                            )}
                          >
                            {statusLabel(cert.status)}
                          </span>
                        </td>
                        <td className="px-4 py-4">
                          <div className="flex items-center justify-center">
                            <CabTourStep
                              steps={tourSteps}
                              stepId={index === 0 ? 'certificate-register-actions' : undefined}
                            >
                              <DropdownMenu.Root>
                                <DropdownMenu.Trigger asChild>
                                  <button
                                    type="button"
                                    aria-label={t('cab.certificateRegister.table.actions')}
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
                                    {availableActions(cert).map((action) => (
                                      <DropdownMenu.Item
                                        key={action}
                                        onSelect={() =>
                                          navigate(cabPrepareCertificatePath(cert.id))
                                        }
                                        className="flex cursor-pointer select-none items-center gap-2 rounded-[6px] px-3 py-2.5 text-start text-[13px] font-medium text-neutral-800 outline-none data-[highlighted]:bg-neutral-50"
                                      >
                                        <AppIcon icon={actionIcon[action]} size={16} />
                                        {t(`cab.certificateRegister.rowActions.${action}`)}
                                      </DropdownMenu.Item>
                                    ))}
                                  </DropdownMenu.Content>
                                </DropdownMenu.Portal>
                              </DropdownMenu.Root>
                            </CabTourStep>
                          </div>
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
                <p className="py-6 text-center text-[14px] text-neutral-500">{t('cab.certificateRegister.empty')}</p>
              ) : (
                paginated.map((cert) => (
                  <div key={cert.id} className="w-full rounded-[12px] border border-[#ececec] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-[14px] text-primary">
                        <bdi dir="ltr">{cert.certificateNumber}</bdi>
                      </p>
                      <span
                        className={cn(
                          'inline-flex shrink-0 items-center justify-center rounded-[4px] px-3 py-1 text-[12px] font-medium whitespace-nowrap',
                          statusStyles[cert.status],
                        )}
                      >
                        {statusLabel(cert.status)}
                      </span>
                    </div>
                    <p className="mt-2 text-[14px] font-medium text-neutral-900">{cert.clientName}</p>
                    <p className="text-[13px] text-neutral-500">
                      <span dir="ltr">{cert.clientId}</span> | {countryName(cert.countryCode)}
                    </p>
                    <p className="mt-2 text-[13px] text-neutral-700">
                      {cert.standard} — {cert.scope}
                    </p>
                    <p className="mt-2 text-[13px] text-neutral-500">
                      <bdi>{formatDate(cert.validUntil)}</bdi>
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-3 w-full"
                      onClick={() => navigate(cabPrepareCertificatePath(cert.id))}
                    >
                      {t(mayIssue ? 'cab.certificateRegister.prepareCertificate' : 'cab.certificateRegister.rowActions.view')}
                    </Button>
                  </div>
                ))
              )}
            </div>

          {!loading && filtered.length > 0 && (
            <div className="mt-5 flex justify-end border-t border-[#ececec] px-5 pt-4">
              <TablePagination page={currentPage} totalPages={totalPages} onPageChange={setPage} />
            </div>
          )}
        </section>
        </CabTourStep>
      </main>
      {prepareOpen && (
        <PrepareCertificateDialog
          onClose={() => setPrepareOpen(false)}
          onReady={(certificateId) => navigate(cabPrepareCertificatePath(certificateId))}
        />
      )}
    </CabLayout>
  )
}