import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CabHeader } from '@/components/dashboard/cab/CabHeader'
import { CabMobileFilters } from '@/components/dashboard/cab/CabMobileFilters'
import { TablePagination } from '@/components/dashboard/TablePagination'
import {
  AddCircleIcon,
  AppIcon,
  CheckIcon,
  DashboardIcon,
  EyeIcon,
  FileTextIcon,
  HistoryIcon,
  MenuRowsIcon,
  SearchIcon,
  SettingsIcon,
  SuccessCircleIcon,
} from '@/components/icons'
import { CabLayout } from '@/components/layout/CabLayout'
import { Button } from '@/components/ui/Button'
import { CardFooterLink } from '@/components/ui/CardFooterLink'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { SelectField } from '@/components/ui/Select'
import { AgreementStatusBadge } from '@/components/dashboard/cab/agreements/AgreementStatusBadge'
import {
  generateCertificationAgreement,
  listCertificationAgreements,
  type CertificationAgreement,
  type CertificationAgreementStatus,
} from '@/lib/api/cabCertificationAgreementsApi'
import {
  AGREEMENT_STATUSES,
  getAgreementKindLabel,
  getAgreementNextStepLabel,
  getAgreementStatusLabel,
} from '@/lib/agreementStatus'
import { listApplicationOptions } from '@/lib/api/cabApplicationRegisterApi'
import { listQuotations } from '@/lib/api/cabQuotationApi'
import { getUserErrorMessage } from '@/lib/errorMessages'
import { ROUTES, cabCertificationAgreementDetailsPath } from '@/lib/routes'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { InPlan, May } from '@/components/auth/InPlan'

function Chevron() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="shrink-0 text-neutral-400 rtl-flip" aria-hidden>
      <path d="M9 18L15 12L9 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function CabCertificationAgreementsPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const isAr = Boolean(i18n.language?.startsWith('ar'))

  const [agreements, setAgreements] = useState<CertificationAgreement[]>([])
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [applications, setApplications] = useState<{ value: string; label: string }[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [paidIds, setPaidIds] = useState<string[]>([])

  useEffect(() => {
    let active = true
    listCertificationAgreements()
      .then((items) => active && setAgreements(items))
      .catch((error) => active && toast.error(getUserErrorMessage(error, t)))
      .finally(() => active && setLoading(false))
    listApplicationOptions()
      .then((items) => active && setApplications(items))
      .catch(() => undefined) // the generator then has nothing to choose from
    // ponytail: the newest 100 accepted quotations, page through them if a CAB ever has more waiting
    listQuotations({ status: 'ACCEPTED', limit: 100 })
      .then(({ items }) => active && setPaidIds(items.filter((q) => (q.paymentReceipt?.status ?? q.receiptStatus) === 'APPROVED').map((q) => q.applicationId)))
      .catch(() => undefined)
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once on mount
  }, [])
  const [viewMode, setViewMode] = useState<'list' | 'pipeline'>('list')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [showGenerator, setShowGenerator] = useState(false)
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 10

  const counts = useMemo(
    () => ({
      draft: agreements.filter((a) => a.status === 'draft').length,
      sent: agreements.filter((a) => a.status === 'sent').length,
      client_signed: agreements.filter((a) => a.status === 'client_signed').length,
      active: agreements.filter((a) => a.status === 'active').length,
    }),
    [agreements],
  )

  const filteredAgreements = useMemo(() => {
    const q = search.trim().toLowerCase()
    return agreements.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false
      if (!q) return true
      return (
        item.reference.toLowerCase().includes(q) ||
        item.values.clientLegalNameEn.toLowerCase().includes(q) ||
        item.values.clientLegalNameAr.toLowerCase().includes(q) ||
        item.values.offerRef.toLowerCase().includes(q) ||
        item.values.standards.some((s) => s.toLowerCase().includes(q))
      )
    })
  }, [agreements, search, statusFilter])

  const getStatusLabel = (status: CertificationAgreementStatus) => getAgreementStatusLabel(status, isAr)

  const getNextStepLabel = (status: CertificationAgreementStatus) => getAgreementNextStepLabel(status, isAr)

  const handleGenerate = async (applicationId = selectedId) => {
    if (!applicationId) return
    setGenerating(true)
    try {
      const created = await generateCertificationAgreement(applicationId)
      setShowGenerator(false)
      navigate(cabCertificationAgreementDetailsPath(created.id))
    } catch (error) {
      toast.error(getUserErrorMessage(error, t))
    } finally {
      setGenerating(false)
    }
  }

  const hasActiveFilters = search.trim() !== '' || statusFilter !== 'all'
  const clearFilters = () => {
    setSearch('')
    setStatusFilter('all')
  }

  // An application has one agreement.
  const applicationOptions = useMemo(
    () => applications.filter(
        ({ value, label }) =>
          !agreements.some(
            // agreements from before they were linked to an application only carry its number
            ({ applicationId, values }) => applicationId === value || (!applicationId && Boolean(values.applicationNumber) && label.includes(values.applicationNumber ?? '')),
          ),
      ),
    [applications, agreements],
  )

  const ready = loading ? [] : applicationOptions.filter(({ value }) => paidIds.includes(value))

  const kpiCards = [
    { key: 'draft' as const, label: isAr ? 'مسودات للإرسال' : 'Drafts to send', sub: isAr ? 'جاهزة للمراجعة والإرسال' : 'Ready to review and send', count: counts.draft, icon: FileTextIcon, iconBg: 'bg-[#dbeafe]', iconColor: 'text-[#1447e6]' },
    { key: 'sent' as const, label: isAr ? 'بانتظار توقيع العميل' : 'Waiting for client', sub: isAr ? 'أُرسلت لبوابة العميل' : 'Sent to client portal', count: counts.sent, icon: HistoryIcon, iconBg: 'bg-[#fef3c6]', iconColor: 'text-[#b45309]' },
    { key: 'client_signed' as const, label: isAr ? 'بانتظار التوقيع المشترك' : 'To countersign', sub: isAr ? 'وقّعها العميل إلكترونياً' : 'Signed by client signatory', count: counts.client_signed, icon: CheckIcon, iconBg: 'bg-[#d7f4f0]', iconColor: 'text-[#0f9488]' },
    { key: 'active' as const, label: isAr ? 'سارية ونشطة' : 'Active', sub: isAr ? 'معتمدة وسارية المفعول' : 'Countersigned & in force', count: counts.active, icon: SuccessCircleIcon, iconBg: 'bg-[#dcfce7]', iconColor: 'text-[#15803d]' },
  ]

  return (
    <CabLayout>
      <CabHeader title={t('cab.certificationAgreements.title', 'Certification agreements')} notificationCount={3} />

      <main className="flex flex-1 flex-col gap-5 overflow-auto p-6">
        <nav className="flex min-w-0 flex-wrap items-center gap-2 text-[13px]" aria-label="breadcrumb">
          <Link to={ROUTES.workspace} className="font-light text-neutral-400 hover:text-primary">{isAr ? 'مركز التطبيقات' : 'Application Hub'}</Link>
          <Chevron />
          <span className="font-medium text-neutral-700">{isAr ? 'اتفاقيات منح الشهادة' : 'Certification agreements'}</span>
        </nav>

        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <h1 className="text-[28px] font-bold leading-tight text-neutral-900">{isAr ? 'اتفاقيات منح الشهادة' : 'Certification agreements'}</h1>
            <p className="mt-1 text-[14px] text-neutral-500">
              {isAr ? 'الاتفاقيات القانونية الملزمة مع كل عميل (ISO/IEC 17021-1 البند 5.1.2): تُعرض عليك فور اعتماد الدفع وتُوقع إلكترونياً من الطرفين.' : 'The legally enforceable agreement with each client (ISO/IEC 17021-1 clause 5.1.2): offered as soon as the payment is approved, signed electronically by both parties.'}
            </p>
          </div>
          <div className="register-actions flex w-full shrink-0 flex-wrap items-center gap-3 sm:w-auto">
            <InPlan need="AGREEMENTS_TERMS">
              <Button type="button" variant="outline" onClick={() => navigate(ROUTES.cabAgreementTerms)} icon={<AppIcon icon={SettingsIcon} size={18} />} className="flex-1 whitespace-nowrap sm:flex-none">
                {isAr ? 'شروط الاتفاقية' : 'Agreement terms'}
              </Button>
            </InPlan>
            <May do="AGREEMENTS">
              <Button type="button" variant="primary" onClick={() => setShowGenerator((p) => !p)} icon={<AppIcon icon={AddCircleIcon} size={20} />} className="whitespace-nowrap">
                {isAr ? 'إنشاء اتفاقية' : 'Generate agreement'}
              </Button>
            </May>
          </div>
        </div>

        {ready.length > 0 && (
          <section className="rounded-[16px] border border-[#bbe5c8] bg-[#f2fbf5] p-5">
            <h2 className="text-[16px] font-bold text-neutral-900">{t('cab.certificationAgreements.ready.title')}</h2>
            <p className="mt-1 text-[13px] text-neutral-500">{t('cab.certificationAgreements.ready.hint')}</p>
            <ul className="mt-3 space-y-2">
              {ready.map(({ value, label }) => (
                <li key={value} className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#ececec] bg-white px-4 py-2.5 text-[14px]">
                  <bdi className="min-w-0 font-medium">{label}</bdi>
                  <Button type="button" size="sm" disabled={generating} onClick={() => void handleGenerate(value)}>{t('cab.certificationAgreements.ready.action')}</Button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {showGenerator && (
          <section className="rounded-[16px] border-2 border-primary bg-[#f8faff] p-5 shadow-sm">
            <div className="border-b border-[#dbe6ff] pb-3.5">
              <h2 className="text-[16px] font-bold text-neutral-900">{isAr ? 'إنشاء مسودة اتفاقية منح شهادة' : 'Generate certification agreement'}</h2>
              <p className="mt-1 text-[13px] text-neutral-500">{isAr ? 'تُبنى المسودة من قالب شروط الاتفاقية وملف العميل وطلبه وعرض السعر الخاص به، ويمكنك تعديلها قبل الإرسال.' : "The draft uses your agreement terms, the client's profile, and this application with its quotation. You can edit it before sending."}</p>
            </div>
            <div className="mt-4 grid grid-cols-1 items-end gap-4 lg:grid-cols-12">
              <div className="space-y-1.5 lg:col-span-10">
                <label className="block text-[13px] font-semibold text-neutral-800">{isAr ? 'الطلب' : 'Application'}</label>
                <SearchableSelect
                  value={selectedId}
                  onChange={setSelectedId}
                  options={applicationOptions}
                  placeholder={applicationOptions.length ? (isAr ? 'اختر طلبًا' : 'Select an application') : isAr ? 'لا توجد طلبات بدون اتفاقية' : 'No applications without an agreement'}
                  searchPlaceholder={t('common.search')}
                />
              </div>
              <div className="flex items-center justify-end gap-2.5 lg:col-span-2">
                <Button type="button" variant="outline" onClick={() => setShowGenerator(false)} className="h-11 rounded-[10px] px-4 text-[13px]">{isAr ? 'إلغاء' : 'Cancel'}</Button>
                <Button type="button" variant="primary" onClick={() => void handleGenerate()} disabled={generating || !selectedId} icon={<AppIcon icon={CheckIcon} size={17} />} className="h-11 rounded-[10px] px-5 text-[13px]">{isAr ? 'إنشاء' : 'Generate'}</Button>
              </div>
            </div>
          </section>
        )}

        {/* iCASCO 4 KPI Cards (Matches SalesHubKpiCards standard) */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {kpiCards.map((card) => {
            const isSelected = statusFilter === card.key
            return (
              <div key={card.key} className={cn('flex flex-col gap-3 rounded-[16px] border bg-white p-4 transition-all', isSelected ? 'border-primary ring-1 ring-primary/20' : 'border-[#ececec]')}>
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
                    onClick={() => setStatusFilter(isSelected ? 'all' : card.key)}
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
              onChange: setSearch,
              placeholder: isAr
                ? 'ابحث برقم المرجع أو اسم العميل أو المواصفة...'
                : 'Search reference, client or standard...',
              label: isAr ? 'البحث في الاتفاقيات' : 'Search agreements',
            }}
            activeCount={(search.trim() ? 1 : 0) + (statusFilter !== 'all' ? 1 : 0)}
            open={filtersOpen}
            onOpen={() => setFiltersOpen(true)}
            onClose={() => setFiltersOpen(false)}
          >
<div className="cab-filters-card grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_auto_auto] lg:items-end" data-open={filtersOpen}>
            <div className="flex flex-col gap-2">
              <label htmlFor="agreements-search" className="text-[13px] font-semibold text-neutral-700">
                {isAr ? 'البحث في الاتفاقيات' : 'Search agreements'}
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 start-3 flex items-center text-neutral-400">
                  <AppIcon icon={SearchIcon} size={18} />
                </span>
                <input
                  id="agreements-search"
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={isAr ? 'ابحث برقم المرجع أو اسم العميل أو المواصفة...' : 'Search reference, client or standard...'}
                  className="h-11 w-full rounded-[8px] border border-[#e2e2e2] bg-white ps-10 pe-3 text-[14px] text-neutral-900 placeholder:text-neutral-400 focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-[13px] font-semibold text-neutral-700">{isAr ? 'الحالة' : 'Status'}</span>
              <SelectField
                value={statusFilter}
                onChange={setStatusFilter}
                className="h-11"
                options={[
                  { value: 'all', label: isAr ? 'جميع الحالات' : 'All statuses' },
                  ...AGREEMENT_STATUSES.map((status) => ({ value: status, label: getStatusLabel(status) })),
                ]}
              />
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-[13px] font-semibold text-neutral-700">{isAr ? 'طريقة العرض' : 'View'}</span>
              <div className="inline-flex h-11 items-center gap-1 rounded-[8px] border border-[#e2e2e2] bg-[#f9fafc] p-1">
                {(['list', 'pipeline'] as const).map((mode) => (
                  <button key={mode} type="button" onClick={() => setViewMode(mode)} className={cn('inline-flex h-full items-center gap-2 rounded-[6px] px-3.5 text-[13px] font-medium transition-colors', viewMode === mode ? 'bg-[#1236a3] text-white shadow-xs' : 'text-neutral-600 hover:bg-white hover:text-neutral-900')}>
                    <AppIcon icon={mode === 'list' ? MenuRowsIcon : DashboardIcon} size={15} />
                    <span>{mode === 'list' ? (isAr ? 'قائمة' : 'List') : (isAr ? 'مراحل' : 'Pipeline')}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-end justify-start lg:justify-end">
              <button
                type="button"
                onClick={clearFilters}
                disabled={!hasActiveFilters}
                className="h-11 whitespace-nowrap text-[14px] font-medium text-primary hover:underline disabled:cursor-not-allowed disabled:text-neutral-300 disabled:no-underline"
              >
                {isAr ? 'مسح الفلاتر' : 'Clear filters'}
              </button>
            </div>
          </div>
          </CabMobileFilters>
        </section>

        {/* Separate iCASCO Register Table / Pipeline Card */}
        {viewMode === 'list' ? (
          <section className="flex flex-col rounded-[16px] border border-[#ececec] bg-white py-5">
            <p className="mb-4 px-5 text-[13px] text-neutral-500">
              {isAr ? `إجمالي النتائج: ${filteredAgreements.length} اتفاقية` : `Showing ${filteredAgreements.length} agreement(s)`}
            </p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[960px] table-fixed border-collapse text-start">
                <thead>
                  <tr className="bg-[#1236a3] text-white">
                    <th className="w-[14%] px-5 py-4 text-start text-[14px] font-medium whitespace-nowrap">{isAr ? 'المرجع' : 'Reference'}</th>
                    <th className="w-[21%] px-4 py-4 text-start text-[14px] font-medium whitespace-nowrap">{isAr ? 'العميل' : 'Client'}</th>
                    <th className="w-[17%] px-4 py-4 text-start text-[14px] font-medium whitespace-nowrap">{isAr ? 'المواصفات القياسية' : 'Standards'}</th>
                    <th className="w-[11%] px-4 py-4 text-start text-[14px] font-medium whitespace-nowrap">{isAr ? 'الحالة' : 'Status'}</th>
                    <th className="w-[18%] px-4 py-4 text-start text-[14px] font-medium whitespace-nowrap">{isAr ? 'الخطوة التالية' : 'Next step'}</th>
                    <th className="w-[11%] px-4 py-4 text-start text-[14px] font-medium whitespace-nowrap">{isAr ? 'آخر تحديث' : 'Last change'}</th>
                    <th className="w-[8%] px-5 py-4 text-center text-[14px] font-medium whitespace-nowrap">{isAr ? 'الإجراءات' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f0f0f0] text-[14px]">
                  {filteredAgreements
                    .slice((Math.min(page, Math.max(1, Math.ceil(filteredAgreements.length / PAGE_SIZE))) - 1) * PAGE_SIZE, Math.min(page, Math.max(1, Math.ceil(filteredAgreements.length / PAGE_SIZE))) * PAGE_SIZE)
                    .map((item, index) => (
                    <tr
                      key={item.id}
                      className={cn('transition-colors hover:bg-[#e8edfc]/40', index % 2 ? 'bg-[#f9fafc]' : 'bg-white')}
                    >
                      <td className="px-5 py-4 whitespace-nowrap">
                        <Link
                          to={cabCertificationAgreementDetailsPath(item.id)}
                          className="inline-block font-semibold text-[15px] text-primary hover:underline"
                          dir="ltr"
                        >
                          {item.reference}
                        </Link>
                        <div className="mt-0.5 text-[12px] text-neutral-500">{getAgreementKindLabel(item.kind, isAr)}</div>
                      </td>
                      <td className="px-4 py-4">
                        <div className="truncate font-medium text-[15px] text-neutral-900">
                          {isAr ? item.values.clientLegalNameAr : item.values.clientLegalNameEn}
                        </div>
                        <div className="mt-0.5 text-[12px] text-neutral-500">
                          <bdi dir="ltr">{item.values.offerRef}</bdi> · {isAr ? item.values.clientCityAr : item.values.clientCityEn}
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex flex-wrap gap-1.5">
                          {item.values.standards.map((std) => (
                            <span key={std} dir="ltr" className="inline-flex items-center rounded-[4px] bg-[#e8edfc] px-2.5 py-0.5 text-[11px] font-medium text-primary whitespace-nowrap">
                              {std}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-4 text-start whitespace-nowrap">
                        <AgreementStatusBadge status={item.status} label={getStatusLabel(item.status)} />
                      </td>
                      <td className="px-4 py-4 text-[13px] font-medium text-neutral-700 whitespace-nowrap">{getNextStepLabel(item.status)}</td>
                      <td className="px-4 py-4 text-start text-[13px] text-neutral-600 whitespace-nowrap"><bdi>{item.lastChange}</bdi></td>
                      <td className="px-5 py-4 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => navigate(cabCertificationAgreementDetailsPath(item.id))}
                          className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#e2e2e2] bg-white px-3 py-1.5 text-[12px] font-medium text-neutral-700 transition-colors hover:border-primary hover:text-primary"
                        >
                          <AppIcon icon={EyeIcon} size={15} />
                          <span>{isAr ? 'عرض' : 'View'}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredAgreements.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center">
                        <p className="text-[14px] font-medium text-neutral-700">
                          {loading
                            ? (isAr ? 'جارٍ التحميل…' : 'Loading…')
                            : agreements.length === 0
                              ? (isAr ? 'لا توجد اتفاقيات بعد' : 'No agreements yet')
                              : (isAr ? 'لا توجد اتفاقيات مطابقة للبحث' : 'No agreements match your filters')}
                        </p>
                        {!loading && agreements.length === 0 && (
                          <p className="mt-1 text-[13px] text-neutral-400">
                            {isAr ? 'تُنشأ الاتفاقية تلقائياً عند قبول العميل للعرض، ويمكنك أيضاً إنشاؤها لأي عميل.' : 'An agreement is drafted automatically when a client accepts an offer. You can also generate one for any client.'}
                          </p>
                        )}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {filteredAgreements.length > PAGE_SIZE && (
              <div className="mt-4 px-5">
                <TablePagination
                  page={Math.min(page, Math.max(1, Math.ceil(filteredAgreements.length / PAGE_SIZE)))}
                  totalPages={Math.max(1, Math.ceil(filteredAgreements.length / PAGE_SIZE))}
                  onPageChange={setPage}
                />
              </div>
            )}
          </section>
        ) : (
          <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {AGREEMENT_STATUSES.map((stage) => {
              const stageItems = filteredAgreements.filter((a) => a.status === stage)
              return (
                <div key={stage} className="flex flex-col rounded-[16px] border border-[#ececec] bg-white p-4">
                  <div className="mb-3 flex items-center justify-between border-b border-[#f0f0f0] pb-3">
                    <span className="text-[14px] font-bold text-neutral-900">{getStatusLabel(stage)}</span>
                    <AgreementStatusBadge status={stage} label={String(stageItems.length)} className="px-2.5 py-0.5 font-bold" />
                  </div>
                  <div className="flex flex-col gap-2.5">
                    {stageItems.map((item) => (
                      <button key={item.id} type="button" onClick={() => navigate(cabCertificationAgreementDetailsPath(item.id))} className="flex flex-col items-start rounded-[12px] border border-[#ececec] bg-[#f9fafc] p-3.5 text-start transition-all hover:border-primary hover:bg-white">
                        <div className="flex w-full items-center justify-between">
                          <span className="text-[13px] font-bold text-primary" dir="ltr">{item.reference}</span>
                          <span className="text-[11px] text-neutral-500" dir="ltr">{item.values.offerRef}</span>
                        </div>
                        <p className="mt-1.5 text-[14px] font-semibold text-neutral-900">{isAr ? item.values.clientLegalNameAr : item.values.clientLegalNameEn}</p>
                        <div className="mt-2 flex flex-wrap gap-1">
                          {item.values.standards.map((std) => (
                            <span key={std} dir="ltr" className="rounded-[4px] bg-[#e8edfc] px-2 py-0.5 text-[10px] font-medium text-primary">{std}</span>
                          ))}
                        </div>
                        <div className="mt-3 flex w-full items-center justify-between border-t border-[#ececec] pt-2 text-[11px] text-neutral-500">
                          <span>{getNextStepLabel(item.status)}</span>
                          <span dir="ltr">{item.lastChange}</span>
                        </div>
                      </button>
                    ))}
                    {stageItems.length === 0 && <div className="rounded-[10px] border border-dashed border-[#e2e2e2] py-8 text-center text-[12px] text-neutral-400">{isAr ? 'لا توجد اتفاقيات' : 'No agreements'}</div>}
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

export default CabCertificationAgreementsPage
