/** Build your plan: pick a base plan, the modules, the users and the cycle. */
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import {
  CORE_FEATURES,
  PRICED_MODULES,
  configDiffers,
  currencyMoney,
  formatDate,
  formatNumber,
  formatPercent,
  priceBreakdown,
  validateCoupon,
  type Catalog,
  type Coupon,
  type Cycle,
  type FeatureKey,
  type Plan,
  type PlanCode,
  type Subscription,
} from '@/lib/subscription/cabSubscriptionMock'
import { Checkbox, Dialog, Select, btnPrimary, btnOutlineSm, CheckCircleIcon, LockIcon } from './SubscriptionPrimitives'

type Draft = { tier: PlanCode; modules: FeatureKey[]; extraUsers: number; billingCycle: Cycle }

export function PlanBuilder({
  sub,
  plans,
  catalog,
  canChange,
  startTier,
  onDone,
}: {
  sub: Subscription
  plans: Plan[]
  catalog: Catalog
  canChange: boolean
  startTier: { code: PlanCode; nonce: number } | null
  onDone: (message: string) => void
}) {
  const { t } = useTranslation()
  const initial = useMemo<Draft>(
    () =>
      sub.config
        ? {
            tier: sub.config.tier,
            modules: sub.config.modules,
            extraUsers: sub.config.extraUsers,
            billingCycle: sub.config.billingCycle,
          }
        : { tier: sub.plan.code, modules: [], extraUsers: 0, billingCycle: sub.billingCycle },
    [sub.config, sub.plan.code, sub.billingCycle],
  )

  const [draft, setDraft] = useState<Draft>(initial)
  const [currency, setCurrency] = useState<string>(catalog.currencies.some((item) => item.code === 'SAR') ? 'SAR' : 'USD')
  const [couponCode, setCouponCode] = useState(sub.config?.couponCode ?? '')
  const [coupon, setCoupon] = useState<Coupon | null>(null)
  const [couponError, setCouponError] = useState<string | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [appliedNonce, setAppliedNonce] = useState<number | null>(null)

  const plan = plans.find((item) => item.code === draft.tier)

  // "Customize from X" on a plan card restarts the builder from that plan.
  useEffect(() => {
    if (!startTier || startTier.nonce === appliedNonce) return
    setAppliedNonce(startTier.nonce)
    const target = plans.find((item) => item.code === startTier.code)
    if (!target) return
    setDraft((current) => ({
      ...current,
      tier: target.code,
      modules: PRICED_MODULES.filter((module) => target.features[module]),
    }))
  }, [startTier, appliedNonce, plans])

  const breakdown = useMemo(
    () => priceBreakdown(catalog, { ...draft, couponCode: coupon?.code ?? null, monthly: 0, custom: false }, coupon),
    [catalog, draft, coupon],
  )
  const baseline = useMemo(
    () => priceBreakdown(catalog, { ...initial, couponCode: null, monthly: 0, custom: false }),
    [catalog, initial],
  )

  const noChange = !configDiffers(draft, initial) && (coupon?.code ?? null) === (sub.config?.couponCode ?? null)
  const includedUsers = plan?.includedUsers ?? 0
  const totalUsers = includedUsers + draft.extraUsers
  const usersOver = sub.limits.users.used > totalUsers
  const certsOver = plan?.maxActiveCertificates != null && sub.limits.certificates.active > plan.maxActiveCertificates
  const deltaMonthly = Math.round((breakdown.monthly - (sub.config?.monthly ?? baseline.monthly)) * 100) / 100
  const applyNow = deltaMonthly > 0 || (draft.billingCycle !== initial.billingCycle && !noChange)

  const money = (usd: number) => currencyMoney(catalog, usd, currency)
  const cycleWord = t(draft.billingCycle === 'YEARLY' ? 'platform.common.year' : 'platform.common.month')
  const planFeatureSet = plan ? PRICED_MODULES.filter((module) => plan.features[module]) : []

  const toggleModule = (module: FeatureKey) =>
    setDraft((current) => ({
      ...current,
      modules: current.modules.includes(module)
        ? current.modules.filter((item) => item !== module)
        : [...current.modules, module],
    }))

  const applyCoupon = () => {
    const code = couponCode.trim().toUpperCase()
    if (!code) return
    setCouponError(null)
    try {
      setCoupon(validateCoupon(code))
    } catch {
      setCoupon(null)
      setCouponError(t('subscription.errors.COUPON_INVALID'))
    }
  }

  const gained = draft.modules.filter((module) => !initial.modules.includes(module))
  const lost = PRICED_MODULES.filter((module) => !draft.modules.includes(module) && initial.modules.includes(module))
  const allSelected = PRICED_MODULES.every((module) => draft.modules.includes(module))
  const someSelected = draft.modules.length > 0 && !allSelected

  const submit = () => {
    const message = applyNow
      ? t('subscription.builder.doneNow')
      : t('subscription.builder.doneScheduled', { date: formatDate(sub.currentPeriodEnd) })
    onDone(message)
  }

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="flex flex-col gap-6">
        <section>
          <h3 className="mb-2 text-body font-semibold text-neutral-900">{t('subscription.builder.startFrom')}</h3>
          <div role="radiogroup" className="flex flex-wrap gap-2">
            {plans.map((item) => (
              <button
                key={item.code}
                type="button"
                role="radio"
                aria-checked={draft.tier === item.code}
                onClick={() =>
                  setDraft((current) => ({
                    ...current,
                    tier: item.code,
                    modules: PRICED_MODULES.filter((module) => item.features[module]),
                  }))
                }
                className={cn(
                  'rounded-full border px-4 py-1.5 text-body-sm font-medium transition-colors',
                  draft.tier === item.code
                    ? 'border-primary bg-primary text-white'
                    : 'border-neutral-200 text-neutral-700 hover:border-primary hover:text-primary',
                )}
              >
                {item.name}
              </button>
            ))}
          </div>
          {plan && (
            <p className="mt-2 text-body-sm text-neutral-600">
              {t('subscription.builder.tierIncludes', {
                users: plan.includedUsers == null ? t('platform.common.unlimited') : formatNumber(plan.includedUsers),
                certificates:
                  plan.maxActiveCertificates == null ? t('platform.common.unlimited') : formatNumber(plan.maxActiveCertificates),
                iaf: plan.iafApiQuota == null ? t('platform.common.unlimited') : formatNumber(plan.iafApiQuota),
                hours: plan.supportHoursMonthly,
              })}
            </p>
          )}
        </section>

        <section>
          <h3 className="mb-1 text-body font-semibold text-neutral-900">{t('subscription.builder.modules')}</h3>
          <p className="mb-3 text-body-sm text-neutral-600">{t('subscription.builder.modulesHint')}</p>

          <label className="mb-3 flex cursor-pointer items-center gap-2 text-body-sm font-medium text-neutral-800">
            <Checkbox
              checked={allSelected}
              indeterminate={someSelected}
              onChange={() =>
                setDraft((current) => ({
                  ...current,
                  modules: allSelected ? [] : [...PRICED_MODULES],
                }))
              }
              ariaLabel={t('platform.plans.selectAll')}
            />
            <span>{t('platform.plans.selectAll')}</span>
            <span className="text-caption font-normal text-neutral-600" dir="ltr">
              ({draft.modules.length}/{PRICED_MODULES.length})
            </span>
          </label>

          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {PRICED_MODULES.map((module) => {
              const selected = draft.modules.includes(module)
              return (
                <li key={module}>
                  <label
                    className={cn(
                      'flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2.5 transition-colors',
                      selected ? 'border-primary bg-primary-50' : 'border-neutral-200 hover:border-primary-100',
                    )}
                  >
                    <Checkbox checked={selected} onChange={() => toggleModule(module)} ariaLabel={t(`platform.features.${module}`)} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-body-sm font-medium text-neutral-900">{t(`platform.features.${module}`)}</span>
                      {planFeatureSet.includes(module) && (
                        <span className="text-caption text-neutral-600">{t('subscription.builder.inPlan', { plan: plan?.name })}</span>
                      )}
                    </span>
                    <span className="shrink-0 text-body-sm font-semibold text-neutral-800" dir="ltr">
                      +{money(catalog.modulePrices[module] ?? 0)}
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>

          <div className="mt-3">
            <p className="mb-1.5 text-caption font-semibold text-neutral-600">{t('subscription.builder.core')}</p>
            <ul className="flex flex-wrap gap-1.5">
              {CORE_FEATURES.map((feature) => (
                <li key={feature} className="inline-flex items-center gap-1 rounded-full bg-neutral-25 px-2.5 py-1 text-caption text-neutral-700">
                  <CheckCircleIcon size={14} className="text-success-600" />
                  {t(`platform.features.${feature}`)}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section>
          <h3 className="mb-1 text-body font-semibold text-neutral-900">{t('subscription.builder.users')}</h3>
          <p className="mb-3 text-body-sm text-neutral-600">
            {t('subscription.builder.usersHint', {
              included: includedUsers,
              price: money(catalog.extraUserPrice),
              used: sub.limits.users.used,
            })}
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <div className="inline-flex items-center rounded-full border border-neutral-200">
              <button
                type="button"
                aria-label={t('subscription.builder.fewerUsers')}
                className="grid size-10 place-items-center text-neutral-700 hover:text-primary disabled:opacity-40"
                disabled={draft.extraUsers === 0}
                onClick={() => setDraft((current) => ({ ...current, extraUsers: Math.max(0, current.extraUsers - 1) }))}
              >
                <span aria-hidden="true" className="text-body-lg font-bold leading-none">
                  −
                </span>
              </button>
              <input
                type="number"
                min={0}
                max={500}
                inputMode="numeric"
                aria-label={t('subscription.builder.extraUsers')}
                value={draft.extraUsers}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    extraUsers: Math.min(500, Math.max(0, Math.floor(Number(event.target.value) || 0))),
                  }))
                }
                className="w-14 bg-transparent text-center text-body font-semibold text-neutral-900 focus:outline-none"
              />
              <button
                type="button"
                aria-label={t('subscription.builder.moreUsers')}
                className="grid size-10 place-items-center text-neutral-700 hover:text-primary"
                onClick={() => setDraft((current) => ({ ...current, extraUsers: Math.min(500, current.extraUsers + 1) }))}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </button>
            </div>
            <p className="text-body-sm text-neutral-800">{t('subscription.builder.totalUsers', { count: totalUsers })}</p>
          </div>
          {usersOver && (
            <p role="alert" className="mt-2 text-body-sm font-medium text-error-700">
              {t('subscription.builder.usersOver', { used: sub.limits.users.used, count: sub.limits.users.used - includedUsers })}
            </p>
          )}
          {certsOver && (
            <p role="alert" className="mt-2 text-body-sm font-medium text-error-700">
              {t('subscription.plans.dialog.certsOver', {
                used: sub.limits.certificates.active,
                limit: plan?.maxActiveCertificates,
                plan: plan?.name,
              })}
            </p>
          )}
        </section>

        <section>
          <h3 className="mb-2 text-body font-semibold text-neutral-900">{t('subscription.plans.cycle')}</h3>
          <div role="radiogroup" className="inline-flex rounded-full border border-neutral-200 bg-neutral-25 p-1">
            {(['MONTHLY', 'YEARLY'] as Cycle[]).map((option) => (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={draft.billingCycle === option}
                onClick={() => setDraft((current) => ({ ...current, billingCycle: option }))}
                className={cn(
                  'rounded-full px-4 py-1.5 text-body-sm font-medium',
                  draft.billingCycle === option ? 'bg-primary text-white' : 'text-neutral-700 hover:text-primary',
                )}
              >
                {t(`platform.cycle.${option}`)}
              </button>
            ))}
          </div>
          {draft.billingCycle === 'MONTHLY' && breakdown.yearlySaving > 0 && (
            <p className="mt-2 text-body-sm text-success-700">
              {t('subscription.builder.switchYearly', { amount: money(breakdown.yearlySaving) })}
            </p>
          )}
        </section>
      </div>

      <aside className="flex h-fit flex-col gap-4 rounded-lg border border-neutral-200 bg-white p-5 lg:sticky lg:top-24">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-body font-semibold text-neutral-900">{t('subscription.builder.summary')}</h3>
          <div className="w-32">
            <Select
              value={currency}
              onChange={setCurrency}
              options={catalog.currencies.map((item) => ({ value: item.code, label: item.code }))}
              label={t('subscription.builder.currency')}
            />
          </div>
        </div>

        <ul className="flex flex-col gap-1.5 text-body-sm">
          {breakdown.lines.map((line) => (
            <li
              key={`${line.kind}-${line.key}`}
              className={cn('flex justify-between gap-3', line.kind === 'discount' && 'text-success-700')}
            >
              <span className="min-w-0">
                {line.kind === 'tier' && t('subscription.builder.line.tier', { plan: plan?.name })}
                {line.kind === 'module' && t(`platform.features.${line.key}`)}
                {line.kind === 'users' && t('subscription.builder.line.users', { count: Number(line.key) })}
                {line.kind === 'discount' && t('subscription.builder.line.coupon', { code: line.key })}
              </span>
              <span className="shrink-0" dir="ltr">
                {money(line.monthly)}
              </span>
            </li>
          ))}
          <li className="mt-1 flex justify-between gap-3 border-t border-neutral-100 pt-2 font-semibold text-neutral-900">
            <span>{t('subscription.builder.perMonth')}</span>
            <span dir="ltr">{money(breakdown.monthly)}</span>
          </li>
        </ul>

        <div className="rounded-md bg-primary-50 p-4">
          <p className="text-caption text-neutral-600">{t('subscription.builder.youPay', { cycle: cycleWord })}</p>
          <p className="text-[28px] font-bold leading-tight text-neutral-900" dir="ltr" style={{ textAlign: 'start' }}>
            {money(breakdown.perCycleTotal)}
          </p>
          <p className="text-caption text-neutral-600">
            {t('subscription.builder.vatIncluded', {
              amount: money(breakdown.perCycle),
              vat: money(breakdown.perCycleVat),
              rate: formatPercent(catalog.vatRate),
            })}
          </p>
          {currency !== 'USD' && (
            <p className="mt-1 text-caption text-neutral-600">
              {t('subscription.builder.billedInUsd', {
                amount: currencyMoney(catalog, breakdown.perCycleTotal, 'USD'),
                date: formatDate(catalog.ratesUpdatedAt),
              })}
            </p>
          )}
          {!noChange && (
            <p
              className={cn(
                'mt-2 text-body-sm font-semibold',
                deltaMonthly > 0 ? 'text-primary' : deltaMonthly < 0 ? 'text-success-700' : 'text-neutral-700',
              )}
            >
              {deltaMonthly === 0
                ? t('subscription.builder.sameMonthly')
                : t(deltaMonthly > 0 ? 'subscription.builder.more' : 'subscription.builder.less', {
                    amount: money(Math.abs(deltaMonthly)),
                  })}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="plan-coupon" className="mb-1.5 block text-body-sm font-medium text-neutral-800">
            {t('subscription.builder.coupon')}
          </label>
          <div className="flex gap-2">
            <input
              id="plan-coupon"
              value={couponCode}
              onChange={(event) => {
                setCouponCode(event.target.value)
                setCouponError(null)
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  applyCoupon()
                }
              }}
              maxLength={40}
              dir="ltr"
              placeholder={t('subscription.builder.couponPlaceholder')}
              className="h-10 min-w-0 flex-1 rounded-lg border border-neutral-200 px-3 text-body-sm uppercase focus:border-primary focus:outline-none"
            />
            {coupon ? (
              <button
                type="button"
                className={btnOutlineSm()}
                onClick={() => {
                  setCoupon(null)
                  setCouponCode('')
                }}
              >
                {t('subscription.builder.removeCoupon')}
              </button>
            ) : (
              <button type="button" className={btnOutlineSm()} onClick={applyCoupon} disabled={!couponCode.trim()}>
                {t('subscription.builder.applyCoupon')}
              </button>
            )}
          </div>
          {couponError && (
            <p role="alert" className="mt-1.5 text-caption font-medium text-error-700">
              {couponError}
            </p>
          )}
          {coupon && (
            <p className="mt-1.5 text-caption font-medium text-success-700">
              {t(coupon.durationMonths ? 'subscription.builder.couponOkMonths' : 'subscription.builder.couponOk', {
                percent: formatPercent(coupon.percentOff),
                count: coupon.durationMonths ?? 0,
              })}
            </p>
          )}
        </div>

        <button
          type="button"
          className={btnPrimary('w-full')}
          disabled={!canChange || noChange || usersOver || certsOver}
          onClick={() => setConfirmOpen(true)}
        >
          {noChange
            ? t('subscription.builder.noChange')
            : applyNow
              ? t('subscription.builder.applyNow')
              : t('subscription.builder.schedule', { date: formatDate(sub.currentPeriodEnd) })}
        </button>
        {!canChange && <p className="text-caption text-neutral-600">{t('subscription.plans.adminOnly')}</p>}
      </aside>

      <Dialog
        open={confirmOpen}
        title={t('subscription.builder.confirmTitle')}
        submitLabel={t(applyNow ? 'subscription.builder.applyNow' : 'subscription.plans.dialog.submit.schedule')}
        onClose={() => setConfirmOpen(false)}
        onSubmit={submit}
      >
        <dl className="grid grid-cols-2 gap-3 rounded-md bg-neutral-25 p-4 text-body-sm">
          <div>
            <dt className="text-caption text-neutral-600">{t('platform.common.plan')}</dt>
            <dd className="font-semibold">{plan?.name}</dd>
          </div>
          <div>
            <dt className="text-caption text-neutral-600">{t('subscription.plans.users')}</dt>
            <dd className="font-semibold">{totalUsers}</dd>
          </div>
          <div>
            <dt className="text-caption text-neutral-600">{t('subscription.builder.perMonth')}</dt>
            <dd className="font-semibold" dir="ltr" style={{ textAlign: 'start' }}>
              {money(breakdown.monthly)}
            </dd>
          </div>
          <div>
            <dt className="text-caption text-neutral-600">{t('subscription.builder.youPay', { cycle: cycleWord })}</dt>
            <dd className="font-semibold" dir="ltr" style={{ textAlign: 'start' }}>
              {money(breakdown.perCycleTotal)}
            </dd>
          </div>
        </dl>

        {gained.length > 0 && (
          <div>
            <p className="mb-1.5 text-body-sm font-semibold text-success-700">
              {t('subscription.plans.dialog.gained', { count: gained.length })}
            </p>
            <ul className="flex flex-wrap gap-2">
              {gained.map((module) => (
                <li key={module} className="rounded-full bg-success-50 px-2.5 py-1 text-caption font-medium text-success-700">
                  {t(`platform.features.${module}`)}
                </li>
              ))}
            </ul>
          </div>
        )}

        {lost.length > 0 && (
          <div>
            <p className="mb-1.5 text-body-sm font-semibold text-error-700">
              {t('subscription.plans.dialog.lost', { count: lost.length })}
            </p>
            <ul className="flex flex-wrap gap-2">
              {lost.map((module) => (
                <li key={module} className="inline-flex items-center gap-1 rounded-full bg-error-50 px-2.5 py-1 text-caption font-medium text-error-700">
                  <LockIcon size={12} />
                  {t(`platform.features.${module}`)}
                </li>
              ))}
            </ul>
            <p className="mt-1.5 text-caption text-neutral-600">{t('subscription.plans.dialog.dataKept')}</p>
          </div>
        )}

        <div className="rounded-md bg-primary-50 p-4 text-body-sm text-neutral-800">
          <p className="font-semibold text-neutral-900">{t('subscription.plans.dialog.when')}</p>
          <p className="mt-1">
            {applyNow
              ? t('subscription.plans.dialog.upgradeNow')
              : t('subscription.plans.dialog.atRenewal', {
                  date: formatDate(sub.currentPeriodEnd),
                  plan: sub.plan.name,
                })}
          </p>
          {applyNow && draft.billingCycle !== sub.billingCycle && (
            <p className="mt-1">
              {t('subscription.plans.dialog.cycleAtRenewal', {
                cycle: t(`platform.cycle.${draft.billingCycle}`),
                date: formatDate(sub.currentPeriodEnd),
              })}
            </p>
          )}
          {applyNow && deltaMonthly > 0 && (
            <p className="mt-1">{t('subscription.builder.proratedNote', { date: formatDate(sub.currentPeriodEnd) })}</p>
          )}
        </div>
      </Dialog>
    </div>
  )
}
