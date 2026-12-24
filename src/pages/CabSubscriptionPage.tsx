import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CabLayout } from '@/components/layout/CabLayout'
import { CabHeader } from '@/components/dashboard/cab/CabHeader'
import { getCabSubscription, type CabSubscription } from '@/lib/subscription/cabSubscriptionMock'
import { cn } from '@/lib/utils'

const money = (value: number, currency: 'USD' | 'SAR', language: string) =>
  new Intl.NumberFormat(language?.startsWith('ar') ? 'ar-EG' : 'en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(value)

const shortDate = (value: string, language: string) => {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat(language?.startsWith('ar') ? 'ar-EG' : 'en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

function Card({
  title,
  subtitle,
  action,
  children,
  className,
  bodyClassName,
}: {
  title?: string
  subtitle?: string
  action?: React.ReactNode
  children: React.ReactNode
  className?: string
  bodyClassName?: string
}) {
  return (
    <section className={cn('overflow-hidden rounded-[14px] border border-[#e9e9e9] bg-white', className)}>
      {(title || action) && (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#efefef] px-5 py-4">
          <div>
            {title && <h2 className="text-[16px] font-semibold text-neutral-900">{title}</h2>}
            {subtitle && <p className="mt-1 text-[13px] text-neutral-500">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={cn('px-5 py-4', bodyClassName)}>{children}</div>
    </section>
  )
}

function CheckIcon({ muted }: { muted?: boolean }) {
  return (
    <svg viewBox="0 0 20 20" className={cn('size-[15px] shrink-0', muted ? 'text-neutral-300' : 'text-[#1f9d63]')} fill="none" stroke="currentColor" strokeWidth="1.6">
      <circle cx="10" cy="10" r="8.2" />
      {muted ? <path d="M6.6 10h6.8" strokeLinecap="round" /> : <path d="m6.4 10.2 2.4 2.4 4.8-4.9" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  )
}

function CrownIcon() {
  return (
    <svg viewBox="0 0 20 20" className="size-[16px]" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M3 6.5 6 9l4-4.5L14 9l3-2.5-1.2 8H4.2L3 6.5Z" strokeLinejoin="round" />
      <path d="M4.6 16h10.8" strokeLinecap="round" />
    </svg>
  )
}

function ThumbIcon({ down }: { down?: boolean }) {
  return (
    <svg viewBox="0 0 20 20" className={cn('size-[16px]', down && 'rotate-180')} fill="none" stroke="currentColor" strokeWidth="1.4">
      <path d="M7 9.5 9.6 3c1.3 0 2 .9 2 2.1V8h3.2c1 0 1.7.9 1.5 1.9l-.9 4.3c-.1.7-.8 1.2-1.5 1.2H7" strokeLinejoin="round" />
      <rect x="3" y="9.2" width="3" height="6.2" rx="1" />
    </svg>
  )
}

export function CabSubscriptionPage() {
  const { t, i18n } = useTranslation()
  const language = i18n.language ?? 'en'
  const [data, setData] = useState<CabSubscription | null>(null)
  const [cycle, setCycle] = useState<'monthly' | 'yearly'>('yearly')
  const [basePlanId, setBasePlanId] = useState<'basic' | 'professional' | 'enterprise'>('professional')
  const [selectedModules, setSelectedModules] = useState<string[]>([])
  const [users, setUsers] = useState(17)
  const [coupon, setCoupon] = useState('')

  useEffect(() => {
    let cancelled = false
    getCabSubscription().then((value) => {
      if (cancelled) return
      setData(value)
      setCycle(value.billingCycle)
      setBasePlanId(value.buildYourPlan.basePlanId)
      setSelectedModules(value.buildYourPlan.modules.map((module) => module.id))
      setUsers(value.usage.includedUsers + value.buildYourPlan.extraUsers)
    })
    return () => {
      cancelled = true
    }
  }, [])

  const moduleName = (id: string) => t(`cabSubscription.modules.${id}`, id)

  const basePlan = data?.plans.find((plan) => plan.id === basePlanId)
  const includedUsers = basePlan?.namedUsers ?? 0
  const extraUsers = Math.max(0, users - includedUsers)
  const moduleTotal = (data?.buildYourPlan.modules ?? [])
    .filter((module) => selectedModules.includes(module.id))
    .reduce((sum, module) => sum + module.monthlyPriceSar, 0)
  const baseMonthlySar = basePlan ? (basePlan.pricePerYear / 12) * 3.75 : 0
  const perMonth = useMemo(
    () => baseMonthlySar + moduleTotal + extraUsers * (data?.buildYourPlan.extraUserMonthlySar ?? 0),
    [baseMonthlySar, moduleTotal, extraUsers, data],
  )
  const perYear = perMonth * 12
  const vat = perYear * ((data?.buildYourPlan.vatRatePct ?? 15) / 100)

  if (!data) {
    return (
      <CabLayout>
        <CabHeader title={t('cabSubscription.title', 'My subscription')} subtitle={t('cabSubscription.subtitle', 'Your iCASCO plan, what it includes, how much of it you use and your invoices.')} />
        <div className="flex flex-1 items-center justify-center p-10 text-neutral-500">{t('common.loading', 'Loading…')}</div>
      </CabLayout>
    )
  }

  const userPct = Math.min(100, Math.round((data.usage.namedUsers / Math.max(1, data.usage.includedUsers)) * 100))
  const certPct = Math.min(100, Math.round((data.usage.activeCertificates / Math.max(1, data.usage.certificateCap)) * 100))

  // Catalogue order: the plan's own modules first, then anything it does not include.
  const moduleUniverse = Array.from(
    new Set([
      ...data.includedModules,
      ...data.buildYourPlan.modules.map((module) => module.id),
      ...data.notIncludedModules,
    ]),
  )

  const cycleLabel = (value: 'monthly' | 'yearly') =>
    t(`cabSubscription.cycle.${value}`, value === 'monthly' ? 'Monthly' : 'Yearly')

  const scrollToPlans = () => {
    document.getElementById('cab-subscription-plans')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <CabLayout>
      <CabHeader title={t('cabSubscription.title', 'My subscription')} subtitle={t('cabSubscription.subtitle', 'Your iCASCO plan, what it includes, how much of it you use and your invoices.')} />
      <div className="flex flex-1 flex-col gap-5 overflow-auto p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="flex items-center gap-2 text-[12px] text-neutral-400">
              <span>{t('cabSubscription.breadcrumbRoot', 'Application hub')}</span>
              <span>/</span>
              <span className="text-neutral-600">{t('cabSubscription.title', 'My subscription')}</span>
            </p>
            <h1 className="mt-2 text-[26px] font-semibold leading-tight text-neutral-900">{t('cabSubscription.title', 'My subscription')}</h1>
            <p className="mt-1 text-body-2 text-neutral-500">
              {t('cabSubscription.subtitle', 'Your iCASCO plan, what it includes, how much of it you use and your invoices.')}
            </p>
          </div>
          <button type="button" className="inline-flex h-11 items-center gap-2 rounded-[10px] bg-[#1236a3] px-5 text-[14px] font-semibold text-white">
            <CrownIcon />
            {t('cabSubscription.changePlan', 'Change plan')}
          </button>
        </div>

        {/* Current plan */}
        <section className="rounded-[16px] bg-gradient-to-r from-[#1236a3] via-[#1658a8] to-[#1b8f7a] px-7 py-6 text-white">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/75">{t('cabSubscription.currentPlan', 'Current plan')}</p>
              <p className="mt-1 text-[32px] font-semibold leading-tight">{data.planName}</p>
              <div className="mt-2 flex items-center gap-3">
                <span className="rounded-full bg-white px-2.5 py-1 text-[12px] font-semibold text-[#1f9d63]">
                  {t('cabSubscription.status.active', 'Active')}
                </span>
                <span className="text-[13px] text-white/85">{cycleLabel(data.billingCycle)}</span>
              </div>
            </div>
            <div className="flex flex-wrap gap-12 pb-1">
              <div>
                <p className="text-[12px] text-white/75">{t('cabSubscription.renewsOn', 'Renews on')}</p>
                <p className="mt-0.5 text-[16px] font-semibold">{shortDate(data.renewsOn, language)}</p>
                <p className="text-[12px] text-white/75">{t('cabSubscription.inDays', 'in {{count}} days', { count: data.daysUntilRenewal })}</p>
              </div>
              <div>
                <p className="text-[12px] text-white/75">{t('cabSubscription.support', 'Support')}</p>
                <p className="mt-0.5 text-[16px] font-semibold">{t('cabSubscription.hoursPerMonth', '{{count}} hours / month', { count: data.supportHoursPerMonth })}</p>
              </div>
            </div>
          </div>
        </section>

        <div className="grid gap-5 lg:grid-cols-2">
          <Card title={t('cabSubscription.usage.title', 'Usage')}>
            <div className="space-y-5">
              <div>
                <div className="flex items-center justify-between text-[14px]">
                  <span className="text-neutral-700">{t('cabSubscription.usage.namedUsers', 'Named users')}</span>
                  <span className="font-semibold text-neutral-900">{data.usage.namedUsers} / {data.usage.includedUsers}</span>
                </div>
                <div className="mt-2 h-2 w-full rounded-full bg-neutral-100">
                  <div className={cn('h-2 rounded-full', userPct >= 80 ? 'bg-[#d9a400]' : 'bg-[#1236a3]')} style={{ width: `${userPct}%` }} />
                </div>
                {userPct >= 80 && (
                  <p className="mt-2 text-[13px] text-[#8a6a00]">{t('cabSubscription.usage.userWarning', 'You are close to your user limit.')}</p>
                )}
              </div>
              <div>
                <div className="flex items-center justify-between text-[14px]">
                  <span className="text-neutral-700">{t('cabSubscription.usage.activeCertificates', 'Active certificates')}</span>
                  <span className="font-semibold text-neutral-900">{data.usage.activeCertificates} / {data.usage.certificateCap}</span>
                </div>
                <div className="mt-2 h-2 w-full rounded-full bg-neutral-100">
                  <div className={cn('h-2 rounded-full', certPct >= 80 ? 'bg-[#d9a400]' : 'bg-[#1236a3]')} style={{ width: `${certPct}%` }} />
                </div>
                {certPct >= 80 && (
                  <p className="mt-2 rounded-[8px] bg-[#fdf6e6] px-3 py-2 text-[13px] leading-relaxed text-[#8a6a00]">
                    {t('cabSubscription.usage.certificateWarning', 'You have used 80 % or more of your active certificate cap. Above the cap an upgrade is required to issue new certificates.')}
                  </p>
                )}
              </div>
            </div>
          </Card>

          <Card title={t('cabSubscription.planDetails.title', 'Plan details')}>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-5 text-[14px]">
              <div><dt className="text-[13px] text-neutral-500">{t('cabSubscription.planDetails.plan', 'Plan')}</dt><dd className="mt-0.5 font-medium text-neutral-900">{data.planName}</dd></div>
              <div><dt className="text-[13px] text-neutral-500">{t('cabSubscription.planDetails.billingCycle', 'Billing cycle')}</dt><dd className="mt-0.5 font-medium text-neutral-900">{cycleLabel(data.billingCycle)}</dd></div>
              <div><dt className="text-[13px] text-neutral-500">{t('cabSubscription.planDetails.includedUsers', 'Included users')}</dt><dd className="mt-0.5 font-medium text-neutral-900">{data.usage.includedUsers}</dd></div>
              <div><dt className="text-[13px] text-neutral-500">{t('cabSubscription.planDetails.certificateCap', 'Active certificate cap')}</dt><dd className="mt-0.5 font-medium text-neutral-900">{data.usage.certificateCap}</dd></div>
              <div><dt className="text-[13px] text-neutral-500">{t('cabSubscription.planDetails.price', 'Price')}</dt><dd className="mt-0.5 font-medium text-neutral-900">{money(data.priceUsdPerYear, 'USD', language)} / {t('cabSubscription.cycle.year', 'year')}</dd></div>
            </dl>
          </Card>
        </div>

        {/* Modules */}
        <Card title={t('cabSubscription.planDetails.modules', 'Modules')}>
          <div className="grid gap-6 sm:grid-cols-2">
            <div>
              <p className="text-[13px] text-neutral-500">{t('cabSubscription.planDetails.included', 'Included ({{count}})', { count: data.includedModules.length })}</p>
              <ul className="mt-3 space-y-1.5 text-[13px] text-neutral-700">
                {data.includedModules.map((id) => (
                  <li key={id} className="flex items-center gap-2"><CheckIcon />{moduleName(id)}</li>
                ))}
              </ul>
            </div>
            <div>
              <p className="text-[13px] text-neutral-500">{t('cabSubscription.planDetails.notIncluded', 'Not included ({{count}})', { count: data.notIncludedModules.length })}</p>
              <ul className="mt-3 space-y-1.5 text-[13px] text-neutral-500">
                {data.notIncludedModules.map((id) => (
                  <li key={id} className="flex items-center gap-2"><CheckIcon muted />{moduleName(id)}</li>
                ))}
              </ul>
              <button type="button" onClick={scrollToPlans} className="mt-4 h-9 rounded-[8px] border border-[#1236a3] px-4 text-[13px] font-semibold text-[#1236a3]">
                {t('cabSubscription.planDetails.seePlans', 'See plans')}
              </button>
            </div>
          </div>
          <p className="mt-5 text-[12px] text-neutral-500">
            {t('cabSubscription.planDetails.alwaysIncluded', 'CAB profile, audit clients, applications, account and notifications are part of every plan.')}
          </p>
        </Card>

        {/* Plans */}
        <div id="cab-subscription-plans">
          <Card
            title={t('cabSubscription.plans.title', 'Plans')}
            subtitle={t('cabSubscription.plans.subtitle', 'Compare the plans side by side and switch in one step. Higher plans start now; lower plans start on your renewal date.')}
            bodyClassName="px-5 pb-5 pt-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 rounded-full bg-[#f2f2f2] p-1">
                {(['monthly', 'yearly'] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setCycle(option)}
                    className={cn('rounded-full px-4 py-1.5 text-[13px] font-semibold', cycle === option ? 'bg-[#1236a3] text-white shadow-sm' : 'text-neutral-600')}
                  >
                    {cycleLabel(option)}
                  </button>
                ))}
              </div>
              <p className="text-[13px] font-medium text-[#1f9d63]">{t('cabSubscription.plans.yearlyNote', 'Pay yearly and get up to 2 months free')}</p>
            </div>

            <div className="mt-5 grid gap-4 lg:grid-cols-3">
              {data.plans.map((plan) => {
                const isCurrent = plan.id === data.planId
                return (
                  <div
                    key={plan.id}
                    className={cn(
                      'flex flex-col rounded-[12px] border p-4',
                      isCurrent ? 'border-2 border-[#1236a3] bg-white' : 'border-[#e9e9e9] bg-white',
                    )}
                  >
                    {isCurrent && (
                      <span className="mb-2 inline-flex w-fit rounded-full bg-[#1236a3] px-2.5 py-1 text-[11px] font-semibold text-white">
                        {t('cabSubscription.plans.yourPlan', 'Your plan · {{cycle}}', { cycle: cycleLabel(data.billingCycle) })}
                      </span>
                    )}
                    <p className="text-[18px] font-semibold text-neutral-900">{plan.name}</p>
                    <p className="mt-1 min-h-[40px] text-[13px] leading-snug text-neutral-500">{plan.tagline}</p>
                    <p className="mt-3 text-[24px] font-semibold leading-none text-neutral-900">
                      {money(plan.pricePerYear, 'USD', language)} <span className="text-[14px] font-medium text-neutral-500">/ {t('cabSubscription.cycle.year', 'year')}</span>
                    </p>
                    <p className="mt-1 text-[12px] text-neutral-500">{t('cabSubscription.plans.equalsPerMonth', 'Equals {{amount}} / month', { amount: money(plan.pricePerMonthEquivalent, 'USD', language) })}</p>

                    <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3 rounded-[10px] bg-[#f7f7f7] px-3 py-3 text-[12px]">
                      <div><dt className="text-neutral-500">{t('cabSubscription.plans.namedUsers', 'Named users')}</dt><dd className="mt-0.5 text-[13px] font-semibold text-neutral-900">{plan.namedUsers}</dd></div>
                      <div><dt className="text-neutral-500">{t('cabSubscription.plans.activeCertificates', 'Active certificates')}</dt><dd className="mt-0.5 text-[13px] font-semibold text-neutral-900">{plan.activeCertificates === 'unlimited' ? t('cabSubscription.unlimited', 'Unlimited') : plan.activeCertificates}</dd></div>
                      <div><dt className="text-neutral-500">{t('cabSubscription.plans.iafCalls', 'IAF API calls / month')}</dt><dd className="mt-0.5 text-[13px] font-semibold text-neutral-900">{plan.iafApiCallsPerMonth === 'unlimited' ? t('cabSubscription.unlimited', 'Unlimited') : plan.iafApiCallsPerMonth}</dd></div>
                      <div><dt className="text-neutral-500">{t('cabSubscription.support', 'Support')}</dt><dd className="mt-0.5 text-[13px] font-semibold text-neutral-900">{t('cabSubscription.hoursPerMonth', '{{count}} hours / month', { count: plan.supportHoursPerMonth })}</dd></div>
                    </dl>

                    <ul className="mt-3 flex-1 space-y-1 text-[12px]">
                      {moduleUniverse.map((id) => {
                        const has = plan.modules.includes(id)
                        return (
                          <li key={id} className={cn('flex items-center gap-2', has ? 'text-neutral-700' : 'text-neutral-400 line-through')}>
                            <CheckIcon muted={!has} />
                            {moduleName(id)}
                          </li>
                        )
                      })}
                    </ul>

                    <button
                      type="button"
                      disabled={isCurrent}
                      onClick={() => setBasePlanId(plan.id)}
                      className={cn(
                        'mt-4 h-10 rounded-[8px] text-[13px] font-semibold',
                        isCurrent ? 'bg-white text-[#1236a3] ring-1 ring-[#c7d2ee]' : 'bg-[#1236a3] text-white',
                      )}
                    >
                      {isCurrent ? t('cabSubscription.plans.current', 'Your current plan') : t(`cabSubscription.plans.switchTo.${plan.id}`, 'Switch to {{plan}}', { plan: plan.name })}
                    </button>
                    <button type="button" onClick={() => setBasePlanId(plan.id)} className="mt-2 text-[12px] font-medium text-[#1236a3]">
                      {t('cabSubscription.plans.customizeFrom', 'Customize from {{plan}}', { plan: plan.name })}
                    </button>
                  </div>
                )
              })}
            </div>
            <p className="mt-4 text-[13px] text-neutral-500">
              {t('cabSubscription.plans.contact', 'Need extra users or a custom plan?')}{' '}
              <span className="font-medium text-[#1236a3]">{t('cabSubscription.plans.contactLink', 'Contact iCASCO')}</span>
            </p>
          </Card>
        </div>

        {/* Build your plan */}
        <Card title={t('cabSubscription.build.title', 'Build your plan')} subtitle={t('cabSubscription.build.subtitle', 'Start from any plan, keep only the modules you need, add users, and see the price in your currency.')}>
          <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
            <div className="space-y-6">
              <div>
                <p className="text-[14px] font-semibold text-neutral-900">{t('cabSubscription.build.step1', '1. Start from')}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {data.plans.map((plan) => (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => setBasePlanId(plan.id)}
                      className={cn(
                        'h-9 rounded-full px-4 text-[13px] font-semibold',
                        basePlanId === plan.id ? 'bg-[#1236a3] text-white' : 'bg-white text-neutral-700 ring-1 ring-[#e2e2e2]',
                      )}
                    >
                      {plan.name}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-[13px] text-neutral-500">
                  {t('cabSubscription.build.includes', 'Includes {{users}} users, {{certs}} active certificates, {{calls}} IAF API calls a month and {{hours}} support hours a month.', { users: basePlan?.namedUsers ?? 0, certs: basePlan?.activeCertificates ?? 0, calls: basePlan?.iafApiCallsPerMonth ?? 0, hours: basePlan?.supportHoursPerMonth ?? 0 })}
                </p>
              </div>

              <div>
                <p className="text-[14px] font-semibold text-neutral-900">{t('cabSubscription.build.step2', '2. Choose your modules')}</p>
                <p className="text-[13px] text-neutral-500">{t('cabSubscription.build.step2Hint', 'Tick what you need and untick what you do not use. The price updates as you go.')}</p>
                <div className="mt-3 flex items-center gap-3 text-[13px]">
                  <input
                    type="checkbox"
                    checked={selectedModules.length === data.buildYourPlan.modules.length}
                    onChange={() =>
                      setSelectedModules(
                        selectedModules.length === data.buildYourPlan.modules.length
                          ? []
                          : data.buildYourPlan.modules.map((module) => module.id),
                      )
                    }
                    className="size-4 accent-[#1236a3]"
                  />
                  <span className="font-semibold text-neutral-800">{t('cabSubscription.build.selectAllLabel', 'Select all')}</span>
                  <span className="text-neutral-500">({selectedModules.length}/{data.buildYourPlan.modules.length})</span>
                </div>
                <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                  {data.buildYourPlan.modules.map((module) => {
                    const selected = selectedModules.includes(module.id)
                    return (
                      <li key={module.id}>
                        <label
                          className={cn(
                            'flex cursor-pointer items-center justify-between gap-3 rounded-[8px] border px-3 py-2.5 text-[13px]',
                            selected ? 'border-[#1236a3] bg-[#eef2fd]' : 'border-[#e6e6e6] bg-white',
                          )}
                        >
                          <span className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={selected}
                              onChange={() =>
                                setSelectedModules((prev) =>
                                  prev.includes(module.id) ? prev.filter((id) => id !== module.id) : [...prev, module.id],
                                )
                              }
                              className="size-4 accent-[#1236a3]"
                            />
                            <span>
                              <span className="block font-medium text-neutral-900">{moduleName(module.id)}</span>
                              {module.partOfPlan && (
                                <span className="block text-[11px] text-neutral-500">
                                  {t('cabSubscription.build.partOf', 'Part of {{plan}}', { plan: module.partOfPlan })}
                                </span>
                              )}
                            </span>
                          </span>
                          <span className="whitespace-nowrap font-semibold text-neutral-800">+{money(module.monthlyPriceSar, 'SAR', language)}</span>
                        </label>
                      </li>
                    )
                  })}
                </ul>
                <p className="mt-4 text-[13px] font-semibold text-neutral-700">{t('cabSubscription.build.includedEverywhere', 'Included in every plan')}</p>
                <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5 text-[12px] text-neutral-600">
                  {data.buildYourPlan.includedEverywhere.map((id) => (
                    <li key={id} className="flex items-center gap-1.5"><CheckIcon />{moduleName(id)}</li>
                  ))}
                </ul>
              </div>

              <div>
                <p className="text-[14px] font-semibold text-neutral-900">{t('cabSubscription.build.step3', '3. Users')}</p>
                <p className="text-[13px] text-neutral-500">
                  {t('cabSubscription.build.usersHint', '{{included}} users are included. Each extra user costs {{price}} a month. You have {{active}} active users today.', { included: includedUsers, price: money(data.buildYourPlan.extraUserMonthlySar, 'SAR', language), active: data.usage.namedUsers })}
                </p>
                <div className="mt-2 flex items-center gap-3">
                  <div className="flex items-center gap-3 rounded-full border border-[#e2e2e2] px-3 py-1.5">
                    <button type="button" onClick={() => setUsers((value) => Math.max(includedUsers, value - 1))} className="text-[16px] leading-none text-neutral-700">−</button>
                    <span className="min-w-[16px] text-center text-[14px] font-semibold text-neutral-900">{extraUsers}</span>
                    <button type="button" onClick={() => setUsers((value) => value + 1)} className="text-[16px] leading-none text-neutral-700">+</button>
                  </div>
                  <span className="text-[13px] text-neutral-600">{t('cabSubscription.build.usersTotal', '{{count}} users in total', { count: users })}</span>
                </div>
              </div>

              <div>
                <p className="text-[14px] font-semibold text-neutral-900">{t('cabSubscription.build.billingCycle', 'Billing cycle')}</p>
                <div className="mt-2 flex items-center gap-1 rounded-full bg-[#f2f2f2] p-1 w-fit">
                  {(['monthly', 'yearly'] as const).map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setCycle(option)}
                      className={cn('rounded-full px-4 py-1.5 text-[13px] font-semibold', cycle === option ? 'bg-[#1236a3] text-white shadow-sm' : 'text-neutral-600')}
                    >
                      {cycleLabel(option)}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="h-fit rounded-[12px] border border-[#e9e9e9] bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <p className="text-[15px] font-semibold text-neutral-900">{t('cabSubscription.build.yourPrice', 'Your price')}</p>
                <div className="text-end">
                  <p className="text-[11px] text-neutral-500">{t('cabSubscription.build.showPricesIn', 'Show prices in')}</p>
                  <div className="mt-1 flex h-8 items-center justify-between gap-6 rounded-[8px] border border-[#e2e2e2] px-3 text-[13px] font-semibold text-neutral-800">
                    <span>SAR</span>
                    <span className="text-neutral-400">▾</span>
                  </div>
                </div>
              </div>
              <ul className="mt-4 space-y-1.5 text-[12px]">
                <li className="flex justify-between"><span className="text-neutral-600">{basePlan?.name} {t('cabSubscription.build.base', 'base')}</span><span className="font-medium text-neutral-900">{money(baseMonthlySar, 'SAR', language)}</span></li>
                {data.buildYourPlan.modules.filter((module) => selectedModules.includes(module.id)).map((module) => (
                  <li key={module.id} className="flex justify-between"><span className="text-neutral-600">{moduleName(module.id)}</span><span className="font-medium text-neutral-900">{money(module.monthlyPriceSar, 'SAR', language)}</span></li>
                ))}
                {extraUsers > 0 && (
                  <li className="flex justify-between"><span className="text-neutral-600">{t('cabSubscription.build.extraUsers', '{{count}} extra users', { count: extraUsers })}</span><span className="font-medium text-neutral-900">{money(extraUsers * data.buildYourPlan.extraUserMonthlySar, 'SAR', language)}</span></li>
                )}
              </ul>
              <div className="mt-3 flex justify-between border-t border-[#efefef] pt-3 text-[13px]">
                <span className="font-semibold text-neutral-800">{t('cabSubscription.build.perMonth', 'Per month')}</span>
                <span className="font-semibold text-neutral-900">{money(perMonth, 'SAR', language)}</span>
              </div>
              <div className="mt-3 rounded-[8px] bg-[#eef2fd] p-3">
                <p className="text-[11px] text-neutral-600">{t('cabSubscription.build.perYear', 'You pay per year')}</p>
                <p className="mt-0.5 text-[22px] font-semibold leading-tight text-neutral-900">{money(perYear, 'SAR', language)}</p>
                <p className="mt-1 text-[11px] leading-relaxed text-neutral-500">
                  {t('cabSubscription.build.vatLine', '{{subtotal}} + {{vat}} VAT ({{rate}}%)', { subtotal: money(perYear, 'SAR', language), vat: money(vat, 'SAR', language), rate: data.buildYourPlan.vatRatePct })}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-neutral-500">
                  {t('cabSubscription.build.invoicedUsd', 'Invoiced in USD: {{amount}}. Rates are indicative, updated {{date}}.', { amount: money(data.buildYourPlan.invoicedUsd, 'USD', language), date: shortDate(data.buildYourPlan.ratesUpdatedOn, language) })}
                </p>
              </div>
              <div className="mt-4">
                <p className="text-[13px] font-semibold text-neutral-800">{t('cabSubscription.build.coupon', 'Coupon code')}</p>
                <div className="mt-1.5 flex gap-2">
                  <input
                    value={coupon}
                    onChange={(event) => setCoupon(event.target.value)}
                    className="h-9 min-w-0 flex-1 rounded-[8px] border border-[#e2e2e2] px-3 text-[13px]"
                    placeholder={t('cabSubscription.build.couponPlaceholder', 'E.G. WELCOME10')}
                  />
                  <button type="button" className="h-9 rounded-[8px] border border-[#1236a3] px-3 text-[13px] font-semibold text-[#1236a3]">
                    {t('cabSubscription.build.apply', 'Apply')}
                  </button>
                </div>
              </div>
              <button type="button" disabled className="mt-4 h-10 w-full rounded-[8px] bg-[#c9d3ef] text-[13px] font-semibold text-white">
                {t('cabSubscription.build.noChanges', 'No changes yet')}
              </button>
            </div>
          </div>
        </Card>

        {/* Invoices */}
        <Card title={t('cabSubscription.invoices.title', 'iCASCO invoices')} bodyClassName="px-5 pb-5 pt-4">
          <ul className="space-y-3">
            {data.invoices.map((invoice) => (
              <li key={invoice.number} className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[14px] font-semibold text-[#1236a3]">{invoice.number}</p>
                  <p className="mt-0.5 text-[12px] text-neutral-500">
                    {shortDate(invoice.periodStart, language)} – {shortDate(invoice.periodEnd, language)}
                    {' · '}
                    {t('cabSubscription.invoices.dueShort', 'Due: {{date}}', { date: shortDate(invoice.dueDate, language) })}
                  </p>
                </div>
                <div className="flex items-start gap-3">
                  <div className="text-end">
                    <p className="text-[14px] font-semibold text-neutral-900">{money(invoice.amountUsd, 'USD', language)}</p>
                    <p className="text-[11px] text-neutral-500">≈ {money(invoice.amountSar, 'SAR', language)}</p>
                  </div>
                  <span className={cn('rounded-full px-2.5 py-1 text-[11px] font-semibold', invoice.status === 'paid' ? 'bg-[#e8f5ef] text-[#1b7f5a]' : 'bg-[#fdf3e0] text-[#8a6a00]')}>
                    {t(`cabSubscription.invoices.statusValues.${invoice.status}`, invoice.status)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-[12px] text-neutral-500">
            {t('cabSubscription.invoices.note', 'Pay by bank transfer quoting the invoice number. Amounts are in USD; the SAR equivalent and 15 % VAT are shown on each invoice.')}
          </p>
        </Card>

        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[14px] text-neutral-700">{t('cabSubscription.helpful.question', 'Was this page helpful?')}</p>
            <div className="flex items-center gap-2">
              <button type="button" className="grid size-9 place-items-center rounded-[8px] border border-[#e2e2e2] text-neutral-600">
                <ThumbIcon />
              </button>
              <button type="button" className="grid size-9 place-items-center rounded-[8px] border border-[#e2e2e2] text-neutral-600">
                <ThumbIcon down />
              </button>
            </div>
          </div>
        </Card>
      </div>
    </CabLayout>
  )
}
