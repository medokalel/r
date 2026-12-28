import { May } from '@/components/auth/InPlan'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CabLayout } from '@/components/layout/CabLayout'
import { CabHeader } from '@/components/dashboard/cab/CabHeader'
import { CabMobileFilters } from '@/components/dashboard/cab/CabMobileFilters'
import {
  QuotationPaymentBadge,
  QuotationStatusBadge,
  getQuotationReceiptStatus,
} from '@/components/dashboard/cab/QuotationView'
import { TablePagination } from '@/components/dashboard/TablePagination'
import {
  AddCircleIcon,
  AppIcon,
  CorrectiveActionIcon,
  DashboardIcon,
  DownloadIcon,
  EyeIcon,
  FileTextIcon,
  HistoryIcon,
  MenuRowsIcon,
  SearchIcon,
  SettingsIcon,
  SuccessCircleIcon,
} from '@/components/icons'
import { Button } from '@/components/ui/Button'
import { CardFooterLink } from '@/components/ui/CardFooterLink'
import { SelectField } from '@/components/ui/Select'
import { listQuotations, type PaymentReceiptStatus, type Quotation, type QuotationStatus } from '@/lib/api/cabQuotationApi'
import { cabApplicationQuotationPath, ROUTES } from '@/lib/routes'
import { downloadExcelCsv } from '@/lib/tableTools'
import { cn } from '@/lib/utils'
import { isoToday } from '@/lib/timeZone'

const STATUSES: QuotationStatus[] = ['CREATED', 'DRAFT', 'ISSUED', 'ACCEPTED', 'REJECTED', 'CANCELLED']
const PAGE_SIZE = 10

type StatusFilter = 'all' | 'drafts' | QuotationStatus
type PaymentFilter = 'all' | PaymentReceiptStatus
type ViewMode = 'list' | 'pipeline'

function Chevron() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="shrink-0 text-neutral-400 rtl-flip" aria-hidden>
      <path d="M9 18L15 12L9 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function formatStandardLabel(code: string): string {
  return code.replace(/_/g, ' ')
}

function getQuotationRef(item: Quotation): string {
  return item.quotationNumber ?? item.id.slice(0, 8).toUpperCase()
}

function isOfferExpired(item: Quotation): boolean {
  if (item.status !== 'ISSUED' || !item.offerEndDate) return false
  return item.offerEndDate.slice(0, 10) < isoToday()
}

/** Every quotation of this CAB (GET /cab/quotations) styled to iCASCO CAB register standards. */
export function CabQuotationsPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const isAr = Boolean(i18n.language?.startsWith('ar'))

  const [items, setItems] = useState<Quotation[]>([])
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>('all')
  const [viewMode, setViewMode] = useState<ViewMode>('list')
  const [page, setPage] = useState(1)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setFailed(false)
    listQuotations({ limit: 100 })
      .then((res) => {
        if (!cancelled) setItems(res.items)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [attempt])

  const counts = useMemo(() => {
    const drafts = items.filter((q) => q.status === 'CREATED' || q.status === 'DRAFT').length
    const issued = items.filter((q) => q.status === 'ISSUED').length
    const acceptedList = items.filter((q) => q.status === 'ACCEPTED')
    const paid = acceptedList.filter((q) => getQuotationReceiptStatus(q) === 'APPROVED').length
    const rejected = items.filter((q) => q.status === 'REJECTED').length
    return {
      drafts,
      issued,
      accepted: acceptedList.length,
      paid,
      rejected,
    }
  }, [items])

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items.filter((item) => {
      if (statusFilter === 'drafts') {
        if (item.status !== 'CREATED' && item.status !== 'DRAFT') return false
      } else if (statusFilter !== 'all' && item.status !== statusFilter) {
        return false
      }

      if (paymentFilter !== 'all') {
        if (item.status !== 'ACCEPTED') return false
        if (getQuotationReceiptStatus(item) !== paymentFilter) return false
      }

      if (!q) return true
      const ref = getQuotationRef(item).toLowerCase()
      const client = (item.clientName ?? '').toLowerCase()
      const appNo = (item.applicationNumber ?? '').toLowerCase()
      const stdMatch = item.standardCodesUsed.some(
        (code) => code.toLowerCase().includes(q) || formatStandardLabel(code).toLowerCase().includes(q),
      )
      return ref.includes(q) || client.includes(q) || appNo.includes(q) || stdMatch
    })
  }, [items, search, statusFilter, paymentFilter])

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const paginatedItems = useMemo(
    () => filteredItems.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredItems, safePage],
  )

  const hasActiveFilters = search.trim() !== '' || statusFilter !== 'all' || paymentFilter !== 'all'
  const clearFilters = () => {
    setSearch('')
    setStatusFilter('all')
    setPaymentFilter('all')
    setPage(1)
  }

  const money = (value: string, currency: string) =>
    new Intl.NumberFormat(i18n.language, { style: 'currency', currency }).format(Number(value))

  const formatDate = (iso: string | null) =>
    iso ? new Date(iso).toLocaleDateString(i18n.language) : '—'

  const exportCsv = () => {
    downloadExcelCsv(
      'icasco-quotations',
      [
        { header: t('cab.quotationFlow.list.number'), value: (row: Quotation) => `${getQuotationRef(row)} v${row.version ?? 1}` },
        { header: isAr ? 'العميل' : 'Client', value: (row: Quotation) => row.clientName || '—' },
        { header: isAr ? 'رقم الطلب' : 'Application', value: (row: Quotation) => row.applicationNumber || row.applicationId.slice(0, 8).toUpperCase() },
        { header: t('cab.quotationFlow.list.standards'), value: (row: Quotation) => row.standardCodesUsed.map(formatStandardLabel).join(', ') },
        { header: t('cab.quotationFlow.list.status'), value: (row: Quotation) => t(`cab.quotationFlow.status.${row.status}`) },
        {
          header: isAr ? 'حالة الدفع' : 'Payment',
          value: (row: Quotation) =>
            row.status === 'ACCEPTED' ? t(`cab.quotationFlow.paymentBadge.${getQuotationReceiptStatus(row)}`) : '—',
        },
        { header: t('cab.quotationFlow.list.total'), value: (row: Quotation) => `${row.totalAmount} ${row.currency}` },
        { header: t('cab.quotationFlow.list.offerEnd'), value: (row: Quotation) => row.offerEndDate?.slice(0, 10) || '—' },
        { header: t('cab.quotationFlow.list.created'), value: (row: Quotation) => new Date(row.createdAt).toLocaleDateString('sv-SE') },
      ],
      filteredItems,
      { title: t('cab.quotationFlow.allQuotations') },
    )
  }

  const kpiCards: Array<{
    key: StatusFilter
    label: string
    sub: string
    count: number
    icon: typeof FileTextIcon
    iconBg: string
    iconColor: string
  }> = [
    {
      key: 'drafts',
      label: isAr ? 'مسودات قيد التجهيز' : 'Draft quotations',
      sub: isAr ? 'جاهزة للمراجعة والإصدار' : 'Ready to review & issue',
      count: counts.drafts,
      icon: FileTextIcon,
      iconBg: 'bg-[#dbeafe]',
      iconColor: 'text-[#1447e6]',
    },
    {
      key: 'ISSUED',
      label: isAr ? 'صادرة وبانتظار العميل' : 'Issued to client',
      sub: isAr ? 'مرسلة لبوابة العميل للقرار' : 'Awaiting client decision',
      count: counts.issued,
      icon: HistoryIcon,
      iconBg: 'bg-[#fef3c6]',
      iconColor: 'text-[#b45309]',
    },
    {
      key: 'ACCEPTED',
      label: isAr ? 'مقبولة من العميل' : 'Accepted by client',
      sub: isAr ? `تم الدفع لـ ${counts.paid} من ${counts.accepted}` : `${counts.paid} of ${counts.accepted} paid`,
      count: counts.accepted,
      icon: SuccessCircleIcon,
      iconBg: 'bg-[#dcfce7]',
      iconColor: 'text-[#15803d]',
    },
    {
      key: 'REJECTED',
      label: isAr ? 'مرفوضة وتحتاج مراجعة' : 'Rejected / revision',
      sub: isAr ? 'يمكن تعديلها أو إنشاء عرض جديد' : 'Edit version or create new offer',
      count: counts.rejected,
      icon: CorrectiveActionIcon,
      iconBg: 'bg-[#fee2e2]',
      iconColor: 'text-[#dc2626]',
    },
  ]

  const pipelineStages: Array<{ key: string; title: string; filter: (q: Quotation) => boolean }> = [
    {
      key: 'drafts',
      title: isAr ? 'مسودات (Draft)' : 'Drafts',
      filter: (q) => q.status === 'CREATED' || q.status === 'DRAFT',
    },
    {
      key: 'ISSUED',
      title: t('cab.quotationFlow.status.ISSUED'),
      filter: (q) => q.status === 'ISSUED',
    },
    {
      key: 'ACCEPTED',
      title: t('cab.quotationFlow.status.ACCEPTED'),
      filter: (q) => q.status === 'ACCEPTED',
    },
    {
      key: 'REJECTED',
      title: t('cab.quotationFlow.status.REJECTED'),
      filter: (q) => q.status === 'REJECTED',
    },
  ]

  return (
    <CabLayout>
      <CabHeader title={t('cab.quotationFlow.allQuotations')} notificationCount={3} />

      <main className="flex flex-1 flex-col gap-5 overflow-auto p-6">
        <nav className="flex min-w-0 flex-wrap items-center gap-2 text-[13px]" aria-label="breadcrumb">
          <Link to={ROUTES.workspace} className="font-light text-neutral-400 hover:text-primary">
            {isAr ? 'مركز التطبيقات' : 'Application Hub'}
          </Link>
          <Chevron />
          <span className="font-medium text-neutral-700">{t('cab.quotationFlow.allQuotations')}</span>
        </nav>

        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <h1 className="text-[28px] font-bold leading-tight text-neutral-900">
              {t('cab.quotationFlow.allQuotations')}
            </h1>
            <p className="mt-1 text-[14px] text-neutral-500">
              {isAr
                ? 'إدارة عروض أسعار التدقيق لدورة الاعتماد (3 سنوات)، متابعة قبول العميل، ومراجعة إيصالات الدفع.'
                : 'Manage 3-year certification cycle audit quotations, track client acceptance, and verify payment receipts.'}
            </p>
          </div>
          <div className="register-actions flex w-full flex-wrap shrink-0 items-center gap-3 sm:w-auto">
            <May do="/cab/company-profile">
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate(ROUTES.cabCompanyProfile)}
                icon={<AppIcon icon={SettingsIcon} size={18} />}
                className="whitespace-nowrap"
              >
                {t('cab.quotationEditor.openProfile')}
              </Button>
            </May>
            <May do="QUOTATIONS">
              <Button
                type="button"
                variant="primary"
                onClick={() => navigate(ROUTES.cabApplicationQuotation)}
                icon={<AppIcon icon={AddCircleIcon} size={20} />}
                className="whitespace-nowrap"
              >
                {t('cab.quotationFlow.newQuotation')}
              </Button>
            </May>
          </div>
        </div>

        {/* iCASCO 4 KPI Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {kpiCards.map((card) => {
            const isSelected = statusFilter === card.key
            return (
              <div
                key={card.key}
                className={cn(
                  'flex flex-col gap-3 rounded-[16px] border bg-white p-4 transition-all',
                  isSelected ? 'border-primary ring-1 ring-primary/20' : 'border-[#ececec]',
                )}
              >
                <div className="flex items-center justify-between">
                  <p className="text-[14px] font-medium text-neutral-700">{card.label}</p>
                  <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-[10px]', card.iconBg)}>
                    <AppIcon icon={card.icon} size={20} className={card.iconColor} />
                  </span>
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-[26px] font-bold leading-none text-neutral-900">{card.count}</span>
                </div>
                <div className="mt-auto flex items-center justify-between gap-2">
                  <span className="text-[12px] text-neutral-500">{card.sub}</span>
                  <CardFooterLink
                    label={isSelected ? (isAr ? 'عرض الكل' : 'Show all') : (isAr ? 'تصفية' : 'Filter')}
                    onClick={() => {
                      setStatusFilter(isSelected ? 'all' : card.key)
                      setPage(1)
                    }}
                  />
                </div>
              </div>
            )
          })}
        </div>

        {/* Separate iCASCO Filters Card */}
        <section className="rounded-[16px] border border-[#ececec] bg-white p-5">
                    <CabMobileFilters
            search={{
              value: search,
              onChange: (value) => {
                setSearch(value)
                setPage(1)
              },
              placeholder: isAr
                ? 'ابحث برقم العرض أو اسم العميل أو رقم الطلب أو المواصفة...'
                : 'Search quotation #, client, application # or standard...',
              label: isAr ? 'البحث في عروض الأسعار' : 'Search quotations',
            }}
            activeCount={(search.trim() ? 1 : 0) + (statusFilter !== 'all' ? 1 : 0) + (paymentFilter !== 'all' ? 1 : 0)}
            open={filtersOpen}
            onOpen={() => setFiltersOpen(true)}
            onClose={() => setFiltersOpen(false)}
          >
<div className="cab-filters-card grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-[1.8fr_1fr_1fr_auto_auto] xl:items-end" data-open={filtersOpen}>
            <div className="flex flex-col gap-2">
              <label htmlFor="quotations-search" className="text-[13px] font-semibold text-neutral-700">
                {isAr ? 'البحث في عروض الأسعار' : 'Search quotations'}
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 start-3 flex items-center text-neutral-400">
                  <AppIcon icon={SearchIcon} size={18} />
                </span>
                <input
                  id="quotations-search"
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value)
                    setPage(1)
                  }}
                  placeholder={
                    isAr
                      ? 'ابحث برقم العرض أو اسم العميل أو رقم الطلب أو المواصفة...'
                      : 'Search quotation #, client, application # or standard...'
                  }
                  className="h-11 w-full rounded-[8px] border border-[#e2e2e2] bg-white ps-10 pe-3 text-[14px] text-neutral-900 placeholder:text-neutral-400 focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-[13px] font-semibold text-neutral-700">{t('cab.quotationFlow.filterStatus')}</span>
              <SelectField
                id="quotation-status-filter"
                value={statusFilter}
                className="h-11"
                options={[
                  { value: 'all', label: t('cab.quotationFlow.allStatuses') },
                  { value: 'drafts', label: isAr ? 'كل المسودات' : 'All drafts' },
                  ...STATUSES.map((value) => ({ value, label: t(`cab.quotationFlow.status.${value}`) })),
                ]}
                onChange={(value) => {
                  setStatusFilter(value as StatusFilter)
                  setPage(1)
                }}
              />
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-[13px] font-semibold text-neutral-700">
                {isAr ? 'حالة الدفع' : 'Payment status'}
              </span>
              <SelectField
                id="quotation-payment-filter"
                value={paymentFilter}
                className="h-11"
                options={[
                  { value: 'all', label: isAr ? 'كل حالات الدفع' : 'All payment states' },
                  { value: 'APPROVED', label: t('cab.quotationFlow.paymentBadge.APPROVED') },
                  { value: 'PENDING_REVIEW', label: t('cab.quotationFlow.paymentBadge.PENDING_REVIEW') },
                  { value: 'NONE', label: t('cab.quotationFlow.paymentBadge.NONE') },
                  { value: 'REJECTED', label: t('cab.quotationFlow.paymentBadge.REJECTED') },
                ]}
                onChange={(value) => {
                  setPaymentFilter(value as PaymentFilter)
                  if (value !== 'all') setStatusFilter('ACCEPTED')
                  setPage(1)
                }}
              />
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-[13px] font-semibold text-neutral-700">{isAr ? 'طريقة العرض' : 'View'}</span>
              <div className="inline-flex h-11 items-center gap-1 rounded-[8px] border border-[#e2e2e2] bg-[#f9fafc] p-1">
                {(['list', 'pipeline'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setViewMode(mode)}
                    className={cn(
                      'inline-flex h-full items-center gap-2 rounded-[6px] px-3.5 text-[13px] font-medium transition-colors',
                      viewMode === mode
                        ? 'bg-[#1236a3] text-white shadow-xs'
                        : 'text-neutral-600 hover:bg-white hover:text-neutral-900',
                    )}
                  >
                    <AppIcon icon={mode === 'list' ? MenuRowsIcon : DashboardIcon} size={15} />
                    <span>{mode === 'list' ? (isAr ? 'قائمة' : 'List') : (isAr ? 'مراحل' : 'Pipeline')}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 xl:justify-end">
              <button
                type="button"
                onClick={clearFilters}
                disabled={!hasActiveFilters}
                className="h-11 whitespace-nowrap text-[14px] font-medium text-primary hover:underline disabled:cursor-not-allowed disabled:text-neutral-300 disabled:no-underline"
              >
                {isAr ? 'مسح الفلاتر' : 'Clear filters'}
              </button>
              <button
                type="button"
                onClick={exportCsv}
                disabled={filteredItems.length === 0}
                className="inline-flex h-11 items-center gap-2 rounded-[8px] border border-[#e2e2e2] bg-white px-3.5 text-[13px] font-medium text-neutral-700 transition-colors hover:border-primary hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
              >
                <AppIcon icon={DownloadIcon} size={16} />
                <span>{isAr ? 'تصدير' : 'Export'}</span>
              </button>
            </div>
          </div>
          </CabMobileFilters>
        </section>

        {failed ? (
          <section className="rounded-[16px] border border-[#fecaca] bg-[#fef2f2] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p role="alert" className="text-[14px] font-medium text-[#b91c1c]">
                {t('cab.quotationEditor.loadError')}
              </p>
              <Button variant="outline" size="sm" onClick={() => setAttempt((prev) => prev + 1)}>
                {t('cab.quotationEditor.retry')}
              </Button>
            </div>
          </section>
        ) : viewMode === 'list' ? (
          /* Separate iCASCO Register Table Card */
          <section className="flex flex-col rounded-[16px] border border-[#ececec] bg-white py-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 px-5">
              <p className="text-[13px] text-neutral-500">
                {isAr
                  ? `إجمالي النتائج: ${filteredItems.length} عرض سعر`
                  : `Showing ${filteredItems.length} quotation(s)`}
              </p>
              <button
                type="button"
                onClick={() => setAttempt((prev) => prev + 1)}
                className="text-[13px] font-semibold text-primary hover:underline"
              >
                {t('cab.quotationFlow.refresh')}
              </button>
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[980px] border-collapse text-start">
                <thead>
                  <tr className="bg-[#1236a3] text-white">
                    <th className="px-5 py-4 text-start text-[14px] font-medium whitespace-nowrap">
                      {t('cab.quotationFlow.list.number')}
                    </th>
                    <th className="px-4 py-4 text-start text-[14px] font-medium whitespace-nowrap">
                      {isAr ? 'العميل والطلب' : 'Client & Application'}
                    </th>
                    <th className="px-4 py-4 text-start text-[14px] font-medium whitespace-nowrap">
                      {t('cab.quotationFlow.list.standards')}
                    </th>
                    <th className="px-4 py-4 text-start text-[14px] font-medium whitespace-nowrap">
                      {isAr ? 'الحالة والدفع' : 'Status & Payment'}
                    </th>
                    <th className="px-4 py-4 text-start text-[14px] font-medium whitespace-nowrap">
                      {t('cab.quotationFlow.list.total')}
                    </th>
                    <th className="px-4 py-4 text-start text-[14px] font-medium whitespace-nowrap">
                      {t('cab.quotationFlow.list.offerEnd')}
                    </th>
                    <th className="px-4 py-4 text-start text-[14px] font-medium whitespace-nowrap">
                      {t('cab.quotationFlow.list.created')}
                    </th>
                    <th className="px-5 py-4 text-center text-[14px] font-medium whitespace-nowrap">
                      {isAr ? 'الإجراءات' : 'Actions'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f0f0f0] text-[14px]">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-neutral-500">
                        {t('common.loading')}
                      </td>
                    </tr>
                  ) : paginatedItems.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center">
                        <p className="text-[14px] font-medium text-neutral-700">
                          {items.length === 0
                            ? t('cab.quotationFlow.empty')
                            : isAr
                              ? 'لا توجد عروض أسعار مطابقة للفلاتر المحددة'
                              : 'No quotations match your filters'}
                        </p>
                      </td>
                    </tr>
                  ) : (
                    paginatedItems.map((item, index) => {
                      const expired = isOfferExpired(item)
                      return (
                        <tr
                          key={item.id}
                          onClick={() => navigate(cabApplicationQuotationPath(item.applicationId))}
                          className={cn(
                            'cursor-pointer transition-colors hover:bg-[#e8edfc]/40',
                            index % 2 ? 'bg-[#f9fafc]' : 'bg-white',
                          )}
                        >
                          <td className="px-5 py-4 whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <Link
                                to={cabApplicationQuotationPath(item.applicationId)}
                                onClick={(e) => e.stopPropagation()}
                                className="text-[15px] font-semibold text-primary hover:underline"
                                dir="ltr"
                              >
                                {getQuotationRef(item)}
                              </Link>
                              <span className="rounded-[6px] bg-[#e8edfc] px-2 py-0.5 text-[11px] font-semibold text-primary">
                                <bdi>v{item.version ?? 1}</bdi>
                              </span>
                            </div>
                          </td>

                          <td className="px-4 py-4">
                            <div className="max-w-[220px] truncate text-[14px] font-medium text-neutral-900">
                              {item.clientName || '—'}
                            </div>
                            <div className="mt-0.5 text-[12px] text-neutral-500">
                              <bdi dir="ltr">{item.applicationNumber || `#${item.applicationId.slice(0, 8).toUpperCase()}`}</bdi>
                            </div>
                          </td>

                          <td className="px-4 py-4">
                            <div className="flex flex-wrap gap-1.5">
                              {item.standardCodesUsed.map((code) => (
                                <span
                                  key={code}
                                  dir="ltr"
                                  className="inline-flex items-center rounded-[4px] bg-[#e8edfc] px-2.5 py-0.5 text-[11px] font-medium text-primary whitespace-nowrap"
                                >
                                  {formatStandardLabel(code)}
                                </span>
                              ))}
                            </div>
                            <div className="mt-1 text-[11px] text-neutral-500">
                              {Number(item.totalAuditDays)} {isAr ? 'يوم تدقيق' : 'audit days'}
                            </div>
                          </td>

                          <td className="px-4 py-4 whitespace-nowrap">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <QuotationStatusBadge status={item.status} />
                              <QuotationPaymentBadge quotation={item} />
                            </div>
                          </td>

                          <td className="px-4 py-4 text-[15px] font-bold text-neutral-900 whitespace-nowrap" dir="ltr">
                            {money(item.totalAmount, item.currency)}
                          </td>

                          <td className="px-4 py-4 text-[13px] text-neutral-700 whitespace-nowrap">
                            <span className={cn(expired && 'font-semibold text-[#dc2626]')}>
                              {formatDate(item.offerEndDate)}
                            </span>
                            {expired && (
                              <span className="ms-1.5 rounded bg-[#fee2e2] px-1.5 py-0.5 text-[10px] font-semibold text-[#dc2626]">
                                {isAr ? 'منتهي' : 'Expired'}
                              </span>
                            )}
                          </td>

                          <td className="px-4 py-4 text-[13px] text-neutral-600 whitespace-nowrap">
                            {formatDate(item.createdAt)}
                          </td>

                          <td className="px-5 py-4 text-center whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => navigate(cabApplicationQuotationPath(item.applicationId))}
                              className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#e2e2e2] bg-white px-3 py-1.5 text-[12px] font-medium text-neutral-700 transition-colors hover:border-primary hover:text-primary"
                            >
                              <AppIcon icon={EyeIcon} size={15} />
                              <span>{isAr ? 'عرض' : 'View'}</span>
                            </button>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Responsive Mobile Cards */}
            <div className="space-y-3 px-4 md:hidden">
              {loading ? (
                <p className="py-6 text-center text-neutral-500">{t('common.loading')}</p>
              ) : paginatedItems.length === 0 ? (
                <p className="py-6 text-center text-neutral-500">
                  {items.length === 0 ? t('cab.quotationFlow.empty') : isAr ? 'لا توجد نتائج مطابقة' : 'No matching quotations'}
                </p>
              ) : (
                paginatedItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(cabApplicationQuotationPath(item.applicationId))}
                    className="flex w-full flex-col gap-2.5 rounded-[12px] border border-[#ececec] bg-white p-4 text-start transition-colors hover:border-primary"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 font-bold text-primary" dir="ltr">
                        {getQuotationRef(item)}
                        <span className="rounded bg-[#e8edfc] px-1.5 py-0.5 text-[11px] font-semibold">
                          v{item.version ?? 1}
                        </span>
                      </span>
                      <span className="text-[14px] font-bold text-neutral-900" dir="ltr">
                        {money(item.totalAmount, item.currency)}
                      </span>
                    </div>
                    <p className="text-[14px] font-medium text-neutral-900">{item.clientName || '—'}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {item.standardCodesUsed.map((code) => (
                        <span key={code} dir="ltr" className="rounded bg-[#e8edfc] px-2 py-0.5 text-[11px] font-medium text-primary">
                          {formatStandardLabel(code)}
                        </span>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#f0f0f0] pt-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <QuotationStatusBadge status={item.status} />
                        <QuotationPaymentBadge quotation={item} />
                      </div>
                      <span className="text-[12px] text-neutral-500">{formatDate(item.offerEndDate)}</span>
                    </div>
                  </button>
                ))
              )}
            </div>

            {totalPages > 1 && (
              <TablePagination
                page={safePage}
                totalPages={totalPages}
                onPageChange={setPage}
                className="mt-5 px-5"
              />
            )}
          </section>
        ) : (
          /* Pipeline Kanban View (Matches CabCertificationAgreementsPage) */
          <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {pipelineStages.map((stage) => {
              const stageItems = filteredItems.filter(stage.filter)
              return (
                <div key={stage.key} className="flex flex-col rounded-[16px] border border-[#ececec] bg-white p-4">
                  <div className="mb-3 flex items-center justify-between border-b border-[#f0f0f0] pb-3">
                    <span className="text-[14px] font-bold text-neutral-900">{stage.title}</span>
                    <span className="rounded-full bg-[#e8edfc] px-2.5 py-0.5 text-[12px] font-bold text-primary">
                      {stageItems.length}
                    </span>
                  </div>
                  <div className="flex flex-col gap-2.5">
                    {stageItems.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigate(cabApplicationQuotationPath(item.applicationId))}
                        className="flex flex-col items-start rounded-[12px] border border-[#ececec] bg-[#f9fafc] p-3.5 text-start transition-all hover:border-primary hover:bg-white"
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-primary" dir="ltr">
                            {getQuotationRef(item)}
                            <span className="rounded bg-[#e8edfc] px-1.5 py-0.5 text-[10px] font-semibold">
                              v{item.version ?? 1}
                            </span>
                          </span>
                          <span className="text-[13px] font-bold text-neutral-900" dir="ltr">
                            {money(item.totalAmount, item.currency)}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[14px] font-semibold text-neutral-900">
                          {item.clientName || (isAr ? 'عميل غير محدد' : 'Client')}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1">
                          {item.standardCodesUsed.map((code) => (
                            <span
                              key={code}
                              dir="ltr"
                              className="rounded-[4px] bg-[#e8edfc] px-2 py-0.5 text-[10px] font-medium text-primary"
                            >
                              {formatStandardLabel(code)}
                            </span>
                          ))}
                        </div>
                        {item.status === 'ACCEPTED' && (
                          <div className="mt-2">
                            <QuotationPaymentBadge quotation={item} />
                          </div>
                        )}
                        <div className="mt-3 flex w-full items-center justify-between border-t border-[#ececec] pt-2 text-[11px] text-neutral-500">
                          <span>
                            {t('cab.quotationFlow.offerEnd')}: {formatDate(item.offerEndDate)}
                          </span>
                          <span><bdi>{formatDate(item.createdAt)}</bdi></span>
                        </div>
                      </button>
                    ))}
                    {stageItems.length === 0 && (
                      <div className="rounded-[10px] border border-dashed border-[#e2e2e2] py-8 text-center text-[12px] text-neutral-400">
                        {isAr ? 'لا توجد عروض في هذه المرحلة' : 'No quotations in this stage'}
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </section>
        )}
      </main>
    </CabLayout>
  )
}
