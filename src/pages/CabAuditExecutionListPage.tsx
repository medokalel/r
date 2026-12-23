import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CabLayout } from '@/components/layout/CabLayout'
import { CabHeader } from '@/components/dashboard/cab/CabHeader'
import { TablePagination } from '@/components/dashboard/TablePagination'
import { AppIcon, SearchIcon } from '@/components/icons'
import { Button } from '@/components/ui/Button'
import { SelectField } from '@/components/ui/Select'
import { AuditPlansTable } from '@/components/cab/auditPlanning/AuditPlansTable'
import { BreadcrumbChevron, auditStageLabel, auditStatusLabel } from '@/components/cab/auditPlanning/shared'
import { fetchAuditPlans, type AuditPlan, type AuditPlanStatus } from '@/lib/api/cabAuditPlanningApi'
import { ROUTES, cabAuditExecutionPath } from '@/lib/routes'

const PAGE_SIZE = 10
const STATUSES: AuditPlanStatus[] = ['Draft', 'Planned', 'Approved', 'In progress', 'Under review', 'Completed']

export function CabAuditExecutionListPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [plans, setPlans] = useState<AuditPlan[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('All')
  const [page, setPage] = useState(1)

  useEffect(() => {
    fetchAuditPlans()
      .then(setPlans)
      .finally(() => setIsLoading(false))
  }, [])

  const shown = useMemo(() => {
    const query = search.trim().toLowerCase()
    return plans.filter(
      (plan) =>
        (status === 'All' || plan.status === status) &&
        (!query ||
          [plan.planNumber, plan.clientName, plan.clientCode, plan.leadAuditor, plan.stage, plan.standardName, ...plan.standards].some(
            (text) => text.toLowerCase().includes(query),
          )),
    )
  }, [plans, search, status])

  const totalPages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const open = (plan: AuditPlan) => navigate(cabAuditExecutionPath(plan.planNumber))

  return (
    <CabLayout sidebarVariant="auditPlanning">
      <CabHeader title={t('cab.auditExecution.title', 'Audit execution')} notificationCount={8} />

      <main className="flex flex-1 flex-col gap-5 overflow-auto p-6">
        <nav className="flex min-w-0 flex-wrap items-center gap-2 text-[13px]" aria-label={t('common.breadcrumb', 'Breadcrumb')}>
          <Link to={ROUTES.workspace} className="font-light text-neutral-400 hover:text-primary">
            {t('cab.workspace.appHub', 'Application Hub')}
          </Link>
          <BreadcrumbChevron />
          <span className="font-medium text-neutral-700">{t('cab.auditExecution.title', 'Audit execution')}</span>
        </nav>

        <div>
          <h1 className="text-[28px] font-bold leading-tight text-neutral-900">{t('cab.auditExecution.title', 'Audit execution')}</h1>
          <p className="mt-1 text-[14px] text-neutral-500">{t('cab.auditExecution.subtitle', 'Choose an audit to start or continue.')}</p>
        </div>

        {/* Same filter card as the audit schedule */}
        <section className="rounded-[16px] border border-[#ececec] bg-white p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]">
            <label className="flex flex-col gap-2">
              <span className="text-[13px] font-semibold text-neutral-700">{t('common.search')}</span>
              <span className="relative block">
                <span className="pointer-events-none absolute inset-y-0 start-3 flex items-center text-neutral-400">
                  <AppIcon icon={SearchIcon} size={18} />
                </span>
                <input
                  type="text"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value)
                    setPage(1)
                  }}
                  placeholder={t('cab.auditSchedule.filters.search', 'Search audit or client')}
                  className="h-11 w-full rounded-[8px] border border-[#e2e2e2] bg-white ps-10 pe-3 text-[14px] text-neutral-900 placeholder:text-neutral-400 focus:border-primary focus:outline-none"
                />
              </span>
            </label>
            <div className="flex flex-col gap-2">
              <span className="text-[13px] font-semibold text-neutral-700">{t('cab.auditSchedule.filters.status', 'Status')}</span>
              <SelectField
                value={status}
                onChange={(value) => {
                  setStatus(value)
                  setPage(1)
                }}
                className="h-11"
                options={[
                  { value: 'All', label: t('cab.auditSchedule.filters.allStatuses', 'All statuses') },
                  ...STATUSES.map((value) => ({ value, label: auditStatusLabel(t, value) })),
                ]}
              />
            </div>
            <div className="flex items-end">
              <button
                type="button"
                onClick={() => {
                  setSearch('')
                  setStatus('All')
                  setPage(1)
                }}
                disabled={!search.trim() && status === 'All'}
                className="h-11 whitespace-nowrap text-[14px] font-medium text-primary hover:underline disabled:cursor-not-allowed disabled:text-neutral-300 disabled:no-underline"
              >
                {t('cab.auditSchedule.filters.clear', 'Clear filters')}
              </button>
            </div>
          </div>
        </section>

        <section className="flex flex-col rounded-[16px] border border-[#ececec] bg-white py-5">
          <div className="mb-4 px-5">
            <h2 className="text-[18px] font-bold text-neutral-900">{t('cab.auditExecution.title', 'Audit execution')}</h2>
            <p className="text-[13px] text-neutral-500">
              {t('cab.auditSchedule.showing', 'Showing {{total}} audit(s)', { total: shown.length })}
            </p>
          </div>

          <AuditPlansTable
            plans={shown.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)}
            isLoading={isLoading}
            onOpen={open}
            subtitle={(plan) => auditStageLabel(t, plan.stage)}
            renderAction={(plan) => (
              <Button type="button" variant="outline" size="sm" className="whitespace-nowrap" onClick={() => open(plan)}>
                {t(`cab.auditExecution.open.${plan.status === 'Completed' ? 'view' : plan.execution.started ? 'continue' : 'start'}`)}
              </Button>
            )}
          />

          {!isLoading && plans.length === 0 && (
            <Button type="button" variant="primary" className="mx-auto mb-4" onClick={() => navigate(ROUTES.cabAuditPlanning)}>
              {t('cab.auditExecution.emptyCta', 'Go to Audit Planning')}
            </Button>
          )}

          <TablePagination
            page={safePage}
            totalPages={totalPages}
            onPageChange={setPage}
            className="mt-5 px-5"
            previousLabel={t('cab.auditSchedule.pagination.previous', 'Previous')}
            nextLabel={t('cab.auditSchedule.pagination.next', 'Next')}
          />
        </section>
      </main>
    </CabLayout>
  )
}
