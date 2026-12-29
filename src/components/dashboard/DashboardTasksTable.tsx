import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TablePagination } from '@/components/dashboard/TablePagination'
import type { DashboardTask, DashboardTaskStatus } from '@/lib/api/dashboardApi'
import { cn } from '@/lib/utils'

const statusStyles: Record<DashboardTaskStatus, string> = {
  urgent: 'bg-[#fef3c6] text-[#a58401]',
  received: 'bg-[#e0e7ff] text-[#1236a3]',
  underReview: 'bg-[#f3f4f6] text-[#4b5563]',
  pending: 'bg-[#e0e7ff] text-[#1236a3]',
}

const procedureLabelKeys: Record<DashboardTask['taskType'], string> = {
  nonconformity: 'dashboard.tasks.respond',
  auditPlan: 'dashboard.tasks.viewAuditPlan',
  documentReview: 'dashboard.tasks.viewRequest',
  contractProcessing: 'dashboard.tasks.viewQuotation',
  feeCollection: 'dashboard.tasks.viewRequest',
}

const DEFAULT_PAGE_SIZE = 5

interface DashboardTasksTableProps {
  tasks: DashboardTask[]
  loading: boolean
  pageSize?: number
  onViewAll?: () => void
  onProcedureClick?: (task: DashboardTask) => void
}

export function DashboardTasksTable({
  tasks,
  loading,
  pageSize = DEFAULT_PAGE_SIZE,
  onViewAll,
  onProcedureClick,
}: DashboardTasksTableProps) {
  const { t } = useTranslation()
  const [page, setPage] = useState(1)
  const totalPages = Math.max(1, Math.ceil(tasks.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const paginatedTasks = tasks.slice((safePage - 1) * pageSize, safePage * pageSize)

  useEffect(() => {
    if (page > totalPages) setPage(totalPages)
  }, [page, totalPages])

  return (
    <div className="flex flex-1 flex-col rounded-[16px] border border-[#ececec] bg-white py-5">
      <div className="mb-5 mt-1 mx-5 flex items-center justify-between gap-4">
        <h2 className="text-[18px] font-semibold text-neutral-900 @2xl:text-[24px]">
          {t('dashboard.tasks.title')}
        </h2>
        {onViewAll && (
          <button
            type="button"
            onClick={onViewAll}
            className="shrink-0 text-[14px] font-medium text-primary hover:underline @2xl:text-[16px]"
          >
            {t('dashboard.tasks.viewAll')}
          </button>
        )}
      </div>

      {/* Table once the column has real room for it; cards below that */}
      <div className="hidden overflow-x-auto @2xl:block">
        <table className="w-full min-w-[640px] border-collapse text-center">
          <thead className="border-b border-[#ececec]">
            <tr className="rounded-[10px] bg-[#1236a3] text-white">
              <th className="p-[18px] text-center text-[14px] font-medium">
                {t('dashboard.tasks.applicantName')}
              </th>
              <th className="p-[18px] text-center text-[14px] font-medium">
                {t('dashboard.tasks.taskType')}
              </th>
              <th className="p-[18px] text-center text-[14px] font-medium">
                {t('dashboard.tasks.statusHeader')}
              </th>
              <th className="p-[18px] text-center text-[14px] font-medium">
                {t('dashboard.tasks.procedures')}
              </th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-neutral-500">
                  {t('common.loading')}
                </td>
              </tr>
            ) : tasks.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-neutral-500">
                  —
                </td>
              </tr>
            ) : (
              paginatedTasks.map((task, index) => (
                <tr
                  key={task.id}
                  className={cn(index % 2 === 1 && 'bg-[#f9fafc]')}
                >
                  <td className="px-4 py-4">
                    <p className="text-[15px] font-medium text-neutral-900">
                      {task.applicantName}
                    </p>
                    <p className="text-[13px] text-neutral-500">
                      {t('dashboard.tasks.companyCode')} {task.companyCode}
                    </p>
                  </td>
                  <td className="px-4 py-4 text-[15px] text-neutral-700">
                    {t(`dashboard.tasks.type.${task.taskType}`)}
                  </td>
                  <td className="px-4 py-4">
                    <span
                      className={cn(
                        'inline-flex items-center justify-center rounded-[4px] px-3 py-1 text-[12px] font-medium whitespace-nowrap',
                        statusStyles[task.status]
                      )}
                    >
                      {t(`dashboard.tasks.status.${task.status}`)}
                    </span>
                  </td>
                  <td className="px-4 py-4">
                    <button
                      type="button"
                      onClick={() => onProcedureClick?.(task)}
                      className="text-[14px] font-medium text-primary hover:underline"
                    >
                      {t(procedureLabelKeys[task.taskType])}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Cards: shown while the column is too narrow for the table */}
      <div className="mx-5 rounded-[12px] border border-[#ececec] bg-[#f9fafc] p-2 @2xl:hidden">
        {loading ? (
          <p className="py-6 text-center text-neutral-500">{t('common.loading')}</p>
        ) : tasks.length === 0 ? (
          <p className="py-6 text-center text-neutral-500">—</p>
        ) : (
          <div className="flex flex-col gap-3">
            {paginatedTasks.map((task) => (
              <div key={task.id} className="rounded-[12px] border border-[#ececec] bg-white p-4">
                <p className="text-[15px] font-medium text-neutral-900">{task.applicantName}</p>
                <p className="text-[13px] text-neutral-500">
                  {t('dashboard.tasks.companyCode')} {task.companyCode}
                </p>

                <div className="mt-3 flex items-center justify-between">
                  <span className="text-[14px] text-neutral-700">
                    {t(`dashboard.tasks.type.${task.taskType}`)}
                  </span>
                  <span
                    className={cn(
                      'inline-flex items-center justify-center rounded-[4px] px-3 py-1 text-[12px] font-medium whitespace-nowrap',
                      statusStyles[task.status]
                    )}
                  >
                    {t(`dashboard.tasks.status.${task.status}`)}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => onProcedureClick?.(task)}
                  className="mt-3 text-[14px] font-medium text-primary hover:underline"
                >
                  {t(procedureLabelKeys[task.taskType])} →
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {!loading && totalPages > 1 && (
        <div className="mt-4 px-5">
          <TablePagination
            page={safePage}
            totalPages={totalPages}
            onPageChange={setPage}
            previousLabel={t('dashboard.tasks.previous', 'Previous')}
            nextLabel={t('dashboard.tasks.next', 'Next')}
          />
        </div>
      )}
    </div>
  )
}