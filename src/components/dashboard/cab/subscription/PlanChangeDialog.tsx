/** The confirmation the plan cards open: what changes, what it costs, when it starts. */
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import {
  FEATURES,
  formatDate,
  formatMoney,
  formatNumber,
  planState,
  proration,
  type Cycle,
  type Plan,
  type Subscription,
} from '@/lib/subscription/cabSubscriptionMock'
import { Dialog, LockIcon, CheckCircleIcon } from './SubscriptionPrimitives'

export function PlanChangeDialog({
  sub,
  plans,
  choice,
  onClose,
  onDone,
}: {
  sub: Subscription
  plans: Plan[]
  choice: { plan: Plan; cycle: Cycle } | null
  onClose: () => void
  onDone: (message: string) => void
}) {
  const { t } = useTranslation()
  const currentPlan = plans.find((plan) => plan.code === sub.plan.code)

  if (!choice) {
    return (
      <Dialog open={false} title="" submitLabel="" onClose={onClose} onSubmit={() => {}}>
        {null}
      </Dialog>
    )
  }

  const { plan, cycle } = choice
  const state = planState(sub, currentPlan, plan, cycle)
  const gained = FEATURES.filter((feature) => plan.features[feature] && !sub.features[feature])
  const lost = state === 'UPGRADE' ? [] : FEATURES.filter((feature) => !plan.features[feature] && sub.features[feature])
  const usersAfter =
    (plan.includedUsers ?? 0) + Math.max(0, (sub.limits.users.limit ?? 0) - (currentPlan?.includedUsers ?? 0))
  const usersOver = state === 'DOWNGRADE' && sub.limits.users.used > usersAfter
  const certsOver =
    state === 'DOWNGRADE' &&
    plan.maxActiveCertificates != null &&
    sub.limits.certificates.active > plan.maxActiveCertificates
  const prorated = state === 'UPGRADE' ? proration(sub, currentPlan, plan) : null

  const priceOf = (value: Plan | undefined, onCycle: Cycle) =>
    value ? (onCycle === 'YEARLY' ? value.priceYearly : value.priceMonthly) : 0
  const cycleWord = (onCycle: Cycle) => t(onCycle === 'YEARLY' ? 'platform.common.year' : 'platform.common.month')
  const stat = (value: number | null | undefined) =>
    value == null ? t('platform.common.unlimited') : formatNumber(value)
  const trendOf = (value: number | null | undefined) => value ?? Number.POSITIVE_INFINITY

  const stats = [
    {
      label: t('subscription.plans.users'),
      before: stat(currentPlan?.includedUsers),
      after: stat(plan.includedUsers),
      trend: trendOf(plan.includedUsers) - trendOf(currentPlan?.includedUsers),
    },
    {
      label: t('subscription.plans.certificates'),
      before: stat(currentPlan?.maxActiveCertificates),
      after: stat(plan.maxActiveCertificates),
      trend: trendOf(plan.maxActiveCertificates) - trendOf(currentPlan?.maxActiveCertificates),
    },
    {
      label: t('subscription.plans.iafQuota'),
      before: stat(currentPlan?.iafApiQuota),
      after: stat(plan.iafApiQuota),
      trend: trendOf(plan.iafApiQuota) - trendOf(currentPlan?.iafApiQuota),
    },
    {
      label: t('subscription.plans.compare.supportHours'),
      before: formatNumber(currentPlan?.supportHoursMonthly ?? 0),
      after: stat(plan.supportHoursMonthly),
      trend: trendOf(plan.supportHoursMonthly) - trendOf(currentPlan?.supportHoursMonthly),
    },
  ]

  const submit = () => {
    const mode = state === 'UPGRADE' ? 'NOW' : 'SCHEDULE'
    const message =
      mode === 'NOW'
        ? t('subscription.plans.done.now', { plan: plan.name })
        : t('subscription.plans.done.scheduled', { plan: plan.name, date: formatDate(sub.currentPeriodEnd) })
    onDone(message)
  }

  return (
    <Dialog
      open
      title={t(`subscription.plans.dialog.title.${state === 'CURRENT' ? 'CYCLE' : state}`, {
        plan: plan.name,
        cycle: t(`platform.cycle.${cycle}`),
      })}
      submitLabel={t(`subscription.plans.dialog.submit.${state === 'UPGRADE' ? 'now' : 'schedule'}`)}
      canSubmit={!usersOver && !certsOver}
      onClose={onClose}
      onSubmit={submit}
    >
      <div className="grid grid-cols-1 items-stretch gap-2 sm:grid-cols-[1fr_auto_1fr] sm:gap-3">
        <div className="rounded-lg border border-neutral-200 p-4">
          <p className="text-caption font-medium text-neutral-600">{t('subscription.plans.compare.current')}</p>
          <p className="mt-0.5 text-body-lg font-semibold text-neutral-900">{sub.plan.name}</p>
          <p className="mt-1 text-body-sm text-neutral-700">
            <span dir="ltr">{formatMoney(priceOf(currentPlan, sub.billingCycle))}</span> / {cycleWord(sub.billingCycle)}
          </p>
        </div>
        <div className="grid place-items-center text-primary" aria-hidden="true">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" className="sm:hidden">
            <path d="M12 5v14M6 13l6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" className="hidden sm:block rtl-flip">
            <path d="M5 12h14M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <div className="rounded-lg border border-primary bg-primary-50 p-4">
          <p className="text-caption font-medium text-primary">{t('subscription.plans.compare.newLabel')}</p>
          <p className="mt-0.5 text-body-lg font-semibold text-neutral-900">{plan.name}</p>
          <p className="mt-1 text-body-sm font-semibold text-neutral-900">
            <span dir="ltr">{formatMoney(priceOf(plan, cycle))}</span> / {cycleWord(cycle)}
          </p>
        </div>
      </div>

      {(usersOver || certsOver) && (
        <p role="alert" className="rounded-md border border-error-100 bg-error-50 px-3 py-2 text-body-sm text-error-700">
          {usersOver
            ? t('subscription.plans.dialog.usersOver', {
                used: sub.limits.users.used,
                limit: plan.includedUsers,
                plan: plan.name,
              })
            : t('subscription.plans.dialog.certsOver', {
                used: sub.limits.certificates.active,
                limit: plan.maxActiveCertificates,
                plan: plan.name,
              })}
        </p>
      )}

      <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-100">
        {stats.map((row) => (
          <li key={row.label} className="flex items-center justify-between gap-3 px-4 py-2.5 text-body-sm">
            <span className="text-neutral-700">{row.label}</span>
            <span className="flex shrink-0 items-center gap-2 whitespace-nowrap" dir="ltr">
              {row.trend !== 0 && (
                <span className="text-neutral-500 line-through decoration-neutral-300">{row.before}</span>
              )}
              <span
                className={cn(
                  'font-semibold',
                  row.trend > 0 ? 'text-success-700' : row.trend < 0 ? 'text-error-700' : 'text-neutral-900',
                )}
              >
                {row.after}
              </span>
              {row.trend !== 0 && (
                <span
                  className={cn(
                    'grid size-5 place-items-center rounded-full text-[11px] font-bold',
                    row.trend > 0 ? 'bg-success-50 text-success-700' : 'bg-error-50 text-error-700',
                  )}
                  aria-label={t(row.trend > 0 ? 'subscription.plans.compare.up' : 'subscription.plans.compare.down')}
                >
                  {row.trend > 0 ? '↑' : '↓'}
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>

      {gained.length > 0 && (
        <div>
          <p className="mb-2 text-body-sm font-semibold text-neutral-900">
            {t('subscription.plans.dialog.gained', { count: gained.length })}
          </p>
          <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {gained.map((feature) => (
              <li
                key={feature}
                className="flex items-center gap-2 rounded-lg bg-success-50 px-3 py-2 text-body-sm font-medium text-success-800"
              >
                <CheckCircleIcon size={18} className="text-success-600" />
                {t(`platform.features.${feature}`)}
              </li>
            ))}
          </ul>
        </div>
      )}

      {lost.length > 0 && (
        <div>
          <p className="mb-2 text-body-sm font-semibold text-neutral-900">
            {t('subscription.plans.dialog.lost', { count: lost.length })}
          </p>
          <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {lost.map((feature) => (
              <li key={feature} className="flex items-center gap-2 rounded-lg bg-error-50 px-3 py-2 text-body-sm font-medium text-error-700">
                <LockIcon size={18} />
                {t(`platform.features.${feature}`)}
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-caption text-neutral-600">{t('subscription.plans.dialog.dataKept')}</p>
        </div>
      )}

      {state === 'UPGRADE' ? (
        <div className="flex flex-col gap-1 rounded-lg bg-primary-50 p-4 text-body-sm text-neutral-800">
          <p className="font-semibold text-neutral-900">{t('subscription.plans.dialog.startsNowTitle')}</p>
          <p>{t('subscription.plans.dialog.upgradeNowBody')}</p>
          {prorated && prorated.amount > 0 && (
            <div className="mt-2 flex flex-wrap items-end justify-between gap-2 rounded-md bg-white p-3">
              <div>
                <p className="text-caption text-neutral-600">{t('subscription.plans.dialog.dueNow')}</p>
                <p className="text-[22px] font-bold leading-tight text-neutral-900" dir="ltr" style={{ textAlign: 'start' }}>
                  {formatMoney(prorated.amount)}
                </p>
              </div>
              <p className="max-w-[60%] text-caption text-neutral-600">
                {t('subscription.plans.dialog.dueNowNote', {
                  count: prorated.days,
                  date: formatDate(sub.currentPeriodEnd),
                })}
              </p>
            </div>
          )}
          {cycle !== sub.billingCycle && (
            <p className="mt-1">
              {t('subscription.plans.dialog.cycleAtRenewal', {
                cycle: t(`platform.cycle.${cycle}`),
                date: formatDate(sub.currentPeriodEnd),
              })}
            </p>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-1 rounded-lg bg-warning-50 p-4 text-body-sm text-neutral-800">
          <p className="font-semibold text-neutral-900">
            {t('subscription.plans.dialog.startsOnTitle', { date: formatDate(sub.currentPeriodEnd) })}
          </p>
          <p>
            {t('subscription.plans.dialog.atRenewal', {
              date: formatDate(sub.currentPeriodEnd),
              plan: sub.plan.name,
            })}
          </p>
        </div>
      )}
    </Dialog>
  )
}
