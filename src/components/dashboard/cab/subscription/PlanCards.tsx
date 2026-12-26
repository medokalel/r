/** The Plans card: billing-cycle switch, the three plan cards and their actions. */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import {
  FEATURES,
  formatDate,
  formatMoney,
  formatNumber,
  planState,
  type Cycle,
  type Plan,
  type Subscription,
} from '@/lib/subscription/cabSubscriptionMock'
import { CheckCircleIcon, LockIcon, btnOutlineSm, btnPrimarySm } from './SubscriptionPrimitives'

export function PlanCards({
  sub,
  plans,
  canChange,
  onChoose,
  onCustomize,
}: {
  sub: Subscription
  plans: Plan[]
  canChange: boolean
  onChoose: (plan: Plan, cycle: Cycle) => void
  onCustomize: (plan: Plan) => void
}) {
  const { t } = useTranslation()
  const [cycle, setCycle] = useState<Cycle>(sub.billingCycle)
  const currentPlan = plans.find((plan) => plan.code === sub.plan.code)
  const yearlySaving = plans.length
    ? Math.max(
        ...plans.map(
          (plan) => Math.round(((plan.priceMonthly * 12 - plan.priceYearly) / plan.priceMonthly) * 10) / 10,
        ),
      )
    : 0

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="radiogroup"
          aria-label={t('subscription.plans.cycle')}
          className="inline-flex rounded-full border border-neutral-200 bg-neutral-25 p-1"
        >
          {(['MONTHLY', 'YEARLY'] as Cycle[]).map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={cycle === option}
              onClick={() => setCycle(option)}
              className={cn(
                'rounded-full px-4 py-1.5 text-body-sm font-medium transition-colors',
                cycle === option ? 'bg-primary text-white' : 'text-neutral-700 hover:text-primary',
              )}
            >
              {t(`platform.cycle.${option}`)}
            </button>
          ))}
        </div>
        {yearlySaving > 0 && (
          <p className="text-body-sm font-medium text-success-700">
            {t('subscription.plans.yearlySaving', { count: yearlySaving })}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {plans.map((plan) => {
          const state = planState(sub, currentPlan, plan, cycle)
          const isCurrent = plan.code === sub.plan.code
          const scheduled =
            sub.scheduledChange?.planCode === plan.code && sub.scheduledChange.billingCycle === cycle
          const price = cycle === 'YEARLY' ? plan.priceYearly : plan.priceMonthly
          return (
            <article
              key={plan.id}
              aria-current={isCurrent ? 'true' : undefined}
              className={cn(
                'flex flex-col gap-4 rounded-lg border bg-white p-5',
                isCurrent ? 'border-2 border-primary shadow-card' : 'border-neutral-200',
              )}
            >
              <div className="flex min-h-6 flex-wrap items-center gap-2">
                {isCurrent && (
                  <span className="rounded-full bg-primary px-2.5 py-0.5 text-caption font-semibold text-white">
                    {t('subscription.plans.yourPlan', { cycle: t(`platform.cycle.${sub.billingCycle}`) })}
                  </span>
                )}
                {scheduled && !isCurrent && (
                  <span className="rounded-full bg-warning-500/15 px-2.5 py-0.5 text-caption font-semibold text-warning-700">
                    {t('subscription.plans.startsOn', { date: formatDate(sub.scheduledChange?.effectiveAt) })}
                  </span>
                )}
              </div>

              <div className="-mt-2 min-h-[72px]">
                <h3 className="text-body-lg font-semibold text-neutral-900">{plan.name}</h3>
                <p className="mt-1 text-body-sm text-neutral-600">{plan.description}</p>
              </div>

              <div>
                <p className="text-[28px] font-bold leading-tight text-neutral-900" dir="ltr" style={{ textAlign: 'start' }}>
                  {formatMoney(price)}
                  <span className="text-body-sm font-medium text-neutral-600">
                    {' / '}
                    {t(cycle === 'YEARLY' ? 'platform.common.year' : 'platform.common.month')}
                  </span>
                </p>
                {cycle === 'YEARLY' && (
                  <p className="text-caption text-neutral-600">
                    {t('subscription.plans.perMonthEquivalent', {
                      price: formatMoney(Math.round((plan.priceYearly / 12) * 100) / 100),
                    })}
                  </p>
                )}
              </div>

              <dl className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-md bg-neutral-25 p-3 text-body-sm">
                <div>
                  <dt className="text-caption text-neutral-600">{t('subscription.plans.users')}</dt>
                  <dd className="font-semibold text-neutral-900">
                    {plan.includedUsers == null ? t('platform.common.unlimited') : formatNumber(plan.includedUsers)}
                  </dd>
                </div>
                <div>
                  <dt className="text-caption text-neutral-600">{t('subscription.plans.certificates')}</dt>
                  <dd className="font-semibold text-neutral-900">
                    {plan.maxActiveCertificates == null
                      ? t('platform.common.unlimited')
                      : formatNumber(plan.maxActiveCertificates)}
                  </dd>
                </div>
                <div>
                  <dt className="text-caption text-neutral-600">{t('subscription.plans.iafQuota')}</dt>
                  <dd className="font-semibold text-neutral-900">
                    {plan.iafApiQuota == null
                      ? plan.fromApi
                        ? '—'
                        : t('platform.common.unlimited')
                      : formatNumber(plan.iafApiQuota)}
                  </dd>
                </div>
                <div>
                  <dt className="text-caption text-neutral-600">{t('subscription.plans.support')}</dt>
                  <dd className="font-semibold text-neutral-900">
                    {plan.supportHoursMonthly == null
                      ? '—'
                      : t('subscription.page.hoursPerMonth', { count: plan.supportHoursMonthly })}
                  </dd>
                </div>
              </dl>

              <ul className="flex flex-col gap-1.5">
                {FEATURES.map((feature) => {
                  const included = !!plan.features[feature]
                  return (
                    <li
                      key={feature}
                      className={cn('flex items-center gap-2 text-body-sm', included ? 'text-neutral-800' : 'text-neutral-500')}
                    >
                      {included ? (
                        <CheckCircleIcon size={16} className="text-success-600" />
                      ) : (
                        <LockIcon size={16} className="text-neutral-400" />
                      )}
                      <span className={included ? undefined : 'line-through decoration-neutral-300'}>
                        {t(`platform.features.${feature}`)}
                      </span>
                    </li>
                  )
                })}
              </ul>

              <div className="mt-auto pt-2">
                {state === 'CURRENT' ? (
                  <button type="button" className={btnOutlineSm('w-full')} disabled>
                    {t('subscription.plans.current')}
                  </button>
                ) : (
                  <button
                    type="button"
                    className={cn(state === 'UPGRADE' ? btnPrimarySm() : btnOutlineSm(), 'w-full')}
                    disabled={!canChange || scheduled}
                    onClick={() => onChoose(plan, cycle)}
                  >
                    {t(`subscription.plans.action.${state}`, {
                      plan: plan.name,
                      cycle: t(`platform.cycle.${cycle}`),
                    })}
                  </button>
                )}
                <button
                  type="button"
                  className="mt-2 w-full text-center text-body-sm font-semibold text-primary hover:underline"
                  onClick={() => onCustomize(plan)}
                >
                  {t('subscription.builder.customizeFrom', { plan: plan.name })}
                </button>
              </div>
            </article>
          )
        })}
      </div>

      {!canChange && <p className="text-body-sm text-neutral-600">{t('subscription.plans.adminOnly')}</p>}
    </div>
  )
}
