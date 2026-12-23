import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { StandardChip } from '@/components/ui/StandardChip'
import { AuditStatusBadge, auditDateLocale, formatIcascoDate } from '@/components/cab/auditPlanning/shared'
import type { AuditPlan } from '@/lib/api/cabAuditPlanningApi'
import { localizeCountry } from '@/lib/auditSchedule'
import { cn } from '@/lib/utils'

interface AuditPlansTableProps {
  plans: AuditPlan[]
  isLoading: boolean
  /** Opens the plan from its number. */
  onOpen: (plan: AuditPlan) => void
  /** The last column. */
  renderAction: (plan: AuditPlan) => ReactNode
  /** Line under the plan number; the standards' names by default. */
  subtitle?: (plan: AuditPlan) => ReactNode
}

/** The audits table shared by the audit schedule and the audit execution list. */
export function AuditPlansTable({ plans, isLoading, onOpen, renderAction, subtitle }: AuditPlansTableProps) {
  const { t, i18n } = useTranslation()
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[960px] border-collapse text-center">
        <thead>
          <tr className="bg-[#1236a3] text-white">
            <th className="px-5 py-4 text-start text-[14px] font-medium">{t('cab.auditSchedule.columns.audit', 'Audit')}</th>
            <th className="px-4 py-4 text-start text-[14px] font-medium">{t('cab.auditSchedule.columns.client', 'Client')}</th>
            <th className="px-4 py-4 text-center text-[14px] font-medium">{t('cab.auditSchedule.columns.sites', 'Sites')}</th>
            <th className="px-4 py-4 text-center text-[14px] font-medium">{t('cab.auditSchedule.columns.dates', 'Dates')}</th>
            <th className="px-4 py-4 text-center text-[14px] font-medium">
              {t('cab.auditSchedule.columns.leadAuditor', 'Lead auditor')}
            </th>
            <th className="px-4 py-4 text-center text-[14px] font-medium">{t('cab.auditSchedule.columns.status', 'Status')}</th>
            <th className="px-5 py-4 text-end text-[14px] font-medium">{t('common.actions', 'Actions')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#f0f0f0]">
          {isLoading ? (
            <tr>
              <td colSpan={7} className="px-4 py-8 text-center text-[14px] text-neutral-500">
                {t('cab.auditSchedule.loading', 'Loading audits...')}
              </td>
            </tr>
          ) : plans.length === 0 ? (
            <tr>
              <td colSpan={7} className="px-4 py-12 text-center text-neutral-500">
                <p className="text-[15px] font-semibold text-neutral-700">
                  {t('cab.auditSchedule.noAudits', 'No audits found')}
                </p>
              </td>
            </tr>
          ) : (
            plans.map((plan, index) => (
              <tr
                key={plan.id}
                className={cn(
                  'transition-colors hover:bg-[#e8edfc]/40',
                  index % 2 === 1 ? 'bg-[#f9fafc]' : 'bg-white',
                )}
              >
                <td className="px-5 py-4 text-start">
                  <button
                    type="button"
                    onClick={() => onOpen(plan)}
                    className="text-[15px] font-bold text-primary hover:underline"
                  >
                    {plan.planNumber}
                  </button>
                  <p className="mt-0.5 text-[13px] text-neutral-500">
                    {subtitle ? subtitle(plan) : plan.standardName}
                  </p>
                  {plan.standards?.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {plan.standards.map((std) => (
                        <StandardChip key={std} name={std} />
                      ))}
                    </div>
                  )}
                </td>

                <td className="px-4 py-4 text-start">
                  <p className="text-[15px] font-medium text-neutral-900">
                    {plan.clientName}
                  </p>
                  <p className="mt-0.5 text-[12px] text-neutral-500">
                    {plan.clientCode} · {localizeCountry(plan.country, i18n.language)}
                  </p>
                </td>

                <td className="px-4 py-4 text-center">
                  <p className="text-[14px] font-medium text-neutral-800">1 {t('cab.auditSchedule.site', 'site')}</p>
                  <p className="mt-0.5 text-[12px] text-neutral-500">{plan.siteName}</p>
                </td>

                <td className="px-4 py-4 text-center">
                  <p className="text-[14px] font-medium text-neutral-900" dir="ltr">
                    {formatIcascoDate(plan.proposedStartDate, auditDateLocale(i18n.language))} ·{' '}
                    {formatIcascoDate(plan.proposedEndDate, auditDateLocale(i18n.language))}
                  </p>
                  <p className="mt-0.5 text-[12px] text-neutral-500">
                    {plan.durationDays} {t('cab.auditSchedule.days', 'days')}
                  </p>
                </td>

                <td className="px-4 py-4 text-center">
                  <p className="text-[14px] font-medium text-neutral-800">
                    {plan.leadAuditor}
                  </p>
                </td>

                <td className="px-4 py-4 text-center">
                  <AuditStatusBadge status={plan.status} />
                </td>

                <td className="px-5 py-4 text-end">
                  {renderAction(plan)}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}
