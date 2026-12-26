<<<<<<< HEAD
/**
 * My subscription — the CAB account's plan, usage, modules, the plans it can
 * move to, and the plan configurator.
 *
 * Layout and behaviour follow the product design section by section: the same
 * cards, the same states (current plan, cycle switch, upgrade, downgrade) and
 * the same dialogs. All figures are demo data from the subscription mock.
 */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CabLayout } from '@/components/layout/CabLayout'
import { CabHeader } from '@/components/dashboard/cab/CabHeader'
import { CrownIcon } from '@/components/icons'
import '@/styles/cab-subscription.css'
import {
  FEATURES,
  daysLeft,
  formatDate,
  formatNumber,
  planState,
  type Cycle,
  type Plan,
  type PlanCode,
  type Subscription,
} from '@/lib/subscription/cabSubscriptionMock'
import {
  Dialog,
  SectionCard,
  StatusBadge,
  UsageMeter,
  btnPrimary,
  btnOutlineSm,
  CheckCircleIcon,
  LockIcon,
} from '@/components/dashboard/cab/subscription/SubscriptionPrimitives'
import { PlanCards } from '@/components/dashboard/cab/subscription/PlanCards'
import { PlanChangeDialog } from '@/components/dashboard/cab/subscription/PlanChangeDialog'
import { PlanBuilder } from '@/components/dashboard/cab/subscription/PlanBuilder'
import { useSubscriptionData } from '@/lib/subscription/useSubscriptionData'
=======
/** My subscription: usage, the current plan and its modules, and the plans to renew or change it. */
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'
import { CabHeader } from '@/components/dashboard/cab/CabHeader'
import { CabLayout } from '@/components/layout/CabLayout'
import { PlanRequest } from '@/components/subscription/PlanRequest'
import { Card, Facts, ModuleList, SelectionSummary, StatusPill, UsageMeter } from '@/components/subscription/SubscriptionParts'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { openReceipt } from '@/lib/api/subscriptionApi'
import { useSubscriptionFormat } from '@/lib/subscription/format'
import { useCabAccess } from '@/lib/subscription/store'
import { toast } from '@/lib/toast'
>>>>>>> origin/main

const isClose = (used: number, limit: number | null) => limit !== null && used >= limit * 0.8

export function CabSubscriptionPage() {
  const { t } = useTranslation()
<<<<<<< HEAD
  const { subscription, plans, catalog, loading, reload } = useSubscriptionData()
  // A change confirmed in the dialog is applied on top of the loaded subscription.
  const [applied, setApplied] = useState<Subscription | null>(null)
  const sub = applied ?? subscription
  const [choice, setChoice] = useState<{ plan: Plan; cycle: Cycle } | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [builderStart, setBuilderStart] = useState<{ code: PlanCode; nonce: number } | null>(null)
  const [contactOpen, setContactOpen] = useState(false)
  const [contactMessage, setContactMessage] = useState('')

  if (!sub) {
    return (
      <CabLayout>
        <CabHeader title={t('subscription.page.title')} subtitle={t('subscription.page.subtitle')} />
        <div className="cab-sub-page flex flex-1 items-center justify-center p-10">
          {loading ? (
            <p className="text-body-sm text-neutral-600">{t('platform.common.loading')}</p>
          ) : (
            <div className="flex flex-col items-center gap-3 text-center">
              <p className="text-body-sm text-neutral-700">{t('subscription.page.loadError')}</p>
              <button type="button" className={btnOutlineSm()} onClick={reload}>
                {t('platform.common.retry')}
              </button>
            </div>
          )}
        </div>
      </CabLayout>
    )
  }

  const canChange = true
  const currentPlan = plans.find((plan) => plan.code === sub.plan.code)
  const included = FEATURES.filter((feature) => sub.features[feature])
  const notIncluded = FEATURES.filter((feature) => !sub.features[feature])
  const days = daysLeft(sub.currentPeriodEnd, sub.billingCycle)
  const usersWarning = sub.limits.users.limit != null && sub.limits.users.used / sub.limits.users.limit >= 0.8
  const certsWarning =
    sub.limits.certificates.limit != null && sub.limits.certificates.active / sub.limits.certificates.limit >= 0.8

  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  const applyChoice = (message: string) => {
    if (!choice) return
    const { plan, cycle } = choice
    const state = planState(sub, currentPlan, plan, cycle)
    setApplied((current) => {
      const base = current ?? subscription
      if (!base) return current
      if (state === 'UPGRADE') {
        return {
          ...base,
          plan,
          billingCycle: cycle,
          features: plan.features,
          limits: {
            users: { ...base.limits.users, limit: (plan.includedUsers ?? 0) + base.config.extraUsers },
            certificates: { ...base.limits.certificates, limit: plan.maxActiveCertificates },
          },
          scheduledChange: null,
        }
      }
      return {
        ...base,
        scheduledChange: {
          planCode: plan.code,
          planName: plan.name,
          billingCycle: cycle,
          effectiveAt: base.currentPeriodEnd,
        },
      }
    })
    setNotice(message)
    setChoice(null)
  }

  return (
    <CabLayout>
      <CabHeader title={t('subscription.page.title')} subtitle={t('subscription.page.subtitle')} />
      <div className="cab-sub-page flex flex-1 flex-col gap-5 overflow-auto p-5">
        <nav aria-label={t('platform.common.breadcrumb')} className="flex min-w-0 flex-wrap items-center gap-2 text-body-sm">
          <span className="font-light text-neutral-500">{t('subscription.page.breadcrumbParent')}</span>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="shrink-0 text-neutral-500 rtl-flip" aria-hidden="true">
            <path d="M9 18L15 12L9 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="font-medium text-neutral-800">{t('subscription.page.title')}</span>
        </nav>

        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="page-title">{t('subscription.page.title')}</h1>
            <p className="mt-1 text-body-sm text-neutral-600">{t('subscription.page.subtitle')}</p>
          </div>
          <button type="button" className={btnPrimary('w-full sm:w-auto')} onClick={() => scrollTo('subscription-plans')}>
            <span className="inline-flex shrink-0">
              <CrownIcon size={20} />
            </span>
            {t('subscription.plans.changePlan')}
          </button>
        </div>

        <section
          className="relative overflow-hidden rounded-3xl p-5 text-white sm:p-7"
          style={{ background: 'linear-gradient(120deg, #1236A5 0%, #005FAE 60%, #008C8A 100%)' }}
        >
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="min-w-0">
              <p className="text-caption font-semibold uppercase tracking-[0.14em] text-warning-300">
                {t('subscription.page.currentPlan')}
              </p>
              <h2 className="mt-1 text-[28px] font-bold leading-tight sm:text-[32px]">
                {sub.config?.custom ? t('subscription.builder.customName', { plan: sub.plan.name }) : sub.plan.name}
              </h2>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="rounded-sm bg-white px-1 py-0.5">
                  <StatusBadge status={sub.status} label={t(`platform.status.${sub.status}`)} />
                </span>
                <span className="text-body-sm text-white/85">{t(`platform.cycle.${sub.billingCycle}`)}</span>
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-4 text-body-sm sm:flex sm:gap-8">
              <div>
                <dt className="text-white/70">
                  {sub.status === 'TRIAL' ? t('subscription.page.trialEnds') : t('subscription.page.renewal')}
                </dt>
                <dd className="mt-0.5 text-body font-semibold">{formatDate(sub.currentPeriodEnd)}</dd>
                {days >= 0 && <dd className="text-white/70">{t('platform.common.inDays', { count: days })}</dd>}
              </div>
              {sub.plan.supportHoursMonthly != null && (
                <div>
                  <dt className="text-white/70">{t('subscription.page.supportHours')}</dt>
                  <dd className="mt-0.5 text-body font-semibold">
                    {t('subscription.page.hoursPerMonth', { count: sub.plan.supportHoursMonthly })}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </section>

        {notice && (
          <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-success-200 bg-success-50 p-4 text-body-sm text-success-800">
            <p className="font-semibold">{notice}</p>
            <button type="button" className="text-body-sm font-medium underline" onClick={() => setNotice(null)}>
              {t('subscription.banners.dismiss')}
            </button>
          </div>
        )}

        {sub.scheduledChange && (
          <div role="status" className="flex flex-col gap-3 rounded-lg border border-warning-200 bg-warning-50 p-4 text-body-sm text-warning-800 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-semibold">
                {t('subscription.plans.scheduled.title', {
                  plan: sub.scheduledChange.planName,
                  cycle: t(`platform.cycle.${sub.scheduledChange.billingCycle}`),
                  date: formatDate(sub.scheduledChange.effectiveAt),
                })}
              </p>
              <p className="mt-1">{t('subscription.plans.scheduled.body', { plan: sub.plan.name })}</p>
            </div>
            <button type="button" className={btnOutlineSm()} onClick={() => setApplied((current) => (current ? { ...current, scheduledChange: null } : current))}>
              {t('subscription.plans.scheduled.cancel')}
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <SectionCard title={t('subscription.page.usage')}>
            <div className="flex flex-col gap-5">
              <div>
                <UsageMeter label={t('subscription.page.users')} used={sub.limits.users.used} limit={sub.limits.users.limit} />
                {usersWarning && (
                  <p className="mt-2 text-caption font-medium text-warning-700">{t('subscription.page.usersWarning')}</p>
                )}
              </div>
              <div>
                <UsageMeter
                  label={t('subscription.page.certificates')}
                  used={sub.limits.certificates.active}
                  limit={sub.limits.certificates.limit}
                  unknown={sub.limits.certificates.unknown}
                />
                {certsWarning && (
                  <p className="mt-2 rounded-md bg-warning-500/10 px-3 py-2 text-caption font-medium text-warning-700">
                    {t('subscription.page.certificatesWarning')}
                  </p>
                )}
              </div>
            </div>
          </SectionCard>

          <SectionCard title={t('subscription.page.planDetails')}>
            <dl className="grid grid-cols-2 gap-4">
              <div className="min-w-0">
                <dt className="text-caption font-medium text-neutral-600">{t('platform.common.plan')}</dt>
                <dd className="mt-0.5 break-words text-body-sm text-neutral-900">{sub.plan.name}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-caption font-medium text-neutral-600">{t('platform.common.billingCycle')}</dt>
                <dd className="mt-0.5 break-words text-body-sm text-neutral-900">{t(`platform.cycle.${sub.billingCycle}`)}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-caption font-medium text-neutral-600">{t('subscription.page.includedUsers')}</dt>
                <dd className="mt-0.5 break-words text-body-sm text-neutral-900">{sub.plan.includedUsers == null ? t('platform.common.unlimited') : formatNumber(sub.plan.includedUsers)}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-caption font-medium text-neutral-600">{t('subscription.page.certificateCap')}</dt>
                <dd className="mt-0.5 break-words text-body-sm text-neutral-900">
                  {sub.limits.certificates.limit == null
                    ? t('platform.common.unlimited')
                    : formatNumber(sub.limits.certificates.limit)}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-caption font-medium text-neutral-600">{t('subscription.page.price')}</dt>
                <dd className="mt-0.5 break-words text-body-sm text-neutral-900">
                  <span dir="ltr">
                    {sub.billingCycle === 'YEARLY' && sub.plan.priceYearly != null
                      ? `${new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(sub.plan.priceYearly)} / ${t('platform.common.year')}`
                      : `${new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(sub.plan.priceMonthly)} / ${t('platform.common.month')}`}
                  </span>
                </dd>
              </div>
            </dl>
          </SectionCard>
        </div>

        <SectionCard title={t('subscription.page.modules')}>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div>
              <p className="mb-2 text-body-sm font-semibold text-neutral-800">
                {t('subscription.page.included', { count: included.length })}
              </p>
              <ul className="flex flex-col gap-1.5">
                {included.map((feature) => (
                  <li key={feature} className="flex items-center gap-2 text-body-sm text-neutral-800">
                    <CheckCircleIcon size={18} className="text-success-600" />
                    {t(`platform.features.${feature}`)}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-caption text-neutral-600">{t('subscription.page.coreAlways')}</p>
            </div>
            <div>
              <p className="mb-2 text-body-sm font-semibold text-neutral-800">
                {t('subscription.page.notIncluded', { count: notIncluded.length })}
              </p>
              {notIncluded.length === 0 ? (
                <p className="text-body-sm text-neutral-600">{t('subscription.page.everythingIncluded')}</p>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {notIncluded.map((feature) => (
                    <li key={feature} className="flex items-center gap-2 text-body-sm text-neutral-600">
                      <LockIcon size={18} className="text-neutral-500" />
                      {t(`platform.features.${feature}`)}
                    </li>
                  ))}
                </ul>
              )}
              {notIncluded.length > 0 && (
                <button type="button" className={btnOutlineSm('mt-4')} onClick={() => scrollTo('subscription-plans')}>
                  {t('subscription.plans.seePlans')}
                </button>
=======
  const format = useSubscriptionFormat()
  const { access } = useCabAccess()
  const location = useLocation()
  const plansRef = useRef<HTMLDivElement>(null)
  if (!access?.current) return null
  const { current, request, limits, usage, modules, missing } = access
  const open = request && request.state !== 'REJECTED'
  const plan = format.planName(current)

  return (
    <CabLayout>
      <CabHeader title={t('subscription.title')} subtitle={t('subscription.subtitle')} />
      <div className="flex min-w-0 flex-1 flex-col gap-5 p-5">
        {request && (
          <Card title={t('subscription.requestedPlan')}>
            <div className="flex flex-col items-start gap-4">
              <StatusPill status={request.state} />
              <Facts
                items={[
                  [t('subscription.plan'), format.planName(request)],
                  [t('subscription.price'), format.price(request)],
                  [t('subscription.startsOn'), request.effectiveDate ? format.date(request.effectiveDate) : t('subscription.onApproval')],
                ]}
              />
              {request.state === 'REJECTED' && (
                <Alert tone="error" title={t('subscription.rejectedTitle', { plan: format.planName(request) })}>
                  {request.rejectionReason}
                </Alert>
              )}
              {request.state === 'PENDING' && request.effectiveDate && <p className="text-body-3 text-neutral-600">{t('subscription.pendingChange', { plan, date: format.date(request.effectiveDate) })}</p>}
              {request.state === 'SCHEDULED' && <p className="text-body-3 text-neutral-600">{t('subscription.scheduled', { plan: format.planName(request), date: format.date(request.effectiveDate) })}</p>}
              {request.selection && (
                <details className="w-full max-w-[640px] text-body-3 text-neutral-800">
                  <summary className="cursor-pointer font-medium text-primary">{t('subscription.showDetails')}</summary>
                  <div className="pt-4"><SelectionSummary selection={request.selection} /></div>
                </details>
              )}
              {request.paymentId && (
                <Button variant="secondary" size="sm" onClick={() => void openReceipt(request.paymentId!, 'cab').catch(() => toast.error(t('errors.generic')))}>
                  {t('subscription.viewReceipt')}
                </Button>
>>>>>>> origin/main
              )}
            </div>
          </div>
        </SectionCard>

<<<<<<< HEAD
        <section id="subscription-plans" className="scroll-mt-24">
          <SectionCard title={t('subscription.plans.title')}>
            <p className="-mt-2 mb-4 text-body-sm text-neutral-600">{t('subscription.plans.subtitle')}</p>
            <PlanCards
              sub={sub}
              plans={plans}
              canChange={canChange}
              onChoose={(plan, cycle) => setChoice({ plan, cycle })}
              onCustomize={(plan) => {
                setBuilderStart({ code: plan.code, nonce: Date.now() })
                scrollTo('subscription-builder')
              }}
            />
            <p className="mt-4 text-body-sm text-neutral-600">
              {t('subscription.plans.somethingElse')}{' '}
              <button type="button" className="font-semibold text-primary hover:underline" onClick={() => setContactOpen(true)}>
                {t('subscription.plans.contactUs')}
              </button>
            </p>
          </SectionCard>
        </section>

        <section id="subscription-builder" className="scroll-mt-24">
          <SectionCard title={t('subscription.builder.title')}>
            <p className="-mt-2 mb-4 text-body-sm text-neutral-600">{t('subscription.builder.subtitle')}</p>
            <PlanBuilder
              sub={sub}
              plans={plans}
              catalog={catalog}
              canChange={canChange}
              startTier={builderStart}
              onDone={(message) => setNotice(message)}
            />
          </SectionCard>
        </section>
=======
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card title={t('subscription.usageTitle')}>
            <div className="flex flex-col gap-5">
              <div>
                <UsageMeter label={t('subscription.teamMembers')} used={usage.teamMembers} limit={limits.teamMembers} />
                {isClose(usage.teamMembers, limits.teamMembers) && (
                  <p className="mt-2 text-caption font-medium text-[#92400e]">{t(usage.teamMembers >= limits.teamMembers! ? 'subscription.teamFull' : 'subscription.teamClose')}</p>
                )}
              </div>
              <div>
                <UsageMeter label={t('subscription.certificates')} used={usage.certificates} limit={limits.certificates} />
                {isClose(usage.certificates, limits.certificates) && (
                  <p className="mt-2 rounded-[var(--radius-sm)] bg-warning-50 px-3 py-2 text-caption font-medium text-[#92400e]">{t('subscription.certificatesClose')}</p>
                )}
              </div>
            </div>
          </Card>
          <Card title={t('subscription.planDetails')}>
            <Facts
              items={[
                [t('subscription.plan'), plan],
                [t('subscription.billingCycle'), t(`subscription.cycle.${current.billingPeriod}`)],
                [t('subscription.includedMembers'), format.limit(limits.teamMembers)],
                [t('subscription.certificateCap'), format.limit(limits.certificates)],
                [t('subscription.price'), Number(current.price) ? format.price(current) : '—'],
                [t('subscription.period'), `${format.date(current.startDate)} – ${current.endDate ? format.date(current.endDate) : t('subscription.noEnd')}`],
              ]}
            />
          </Card>
        </div>

        <Card title={t('subscription.modulesTitle')}>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div>
              <p className="mb-2 text-body-sm font-semibold text-neutral-800">{t('subscription.includedCount', { n: modules.length })}</p>
              <ModuleList codes={modules} />
            </div>
            <div>
              <p className="mb-2 text-body-sm font-semibold text-neutral-800">{t('subscription.notIncludedCount', { n: missing.length })}</p>
              {missing.length ? <ModuleList codes={missing} included={[]} /> : <p className="text-body-sm text-neutral-600">{t('subscription.allIncluded')}</p>}
              {missing.length > 0 && !open && (
                <Button variant="secondary" size="sm" className="mt-4" onClick={() => plansRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
                  {t('subscription.seePlans')}
                </Button>
              )}
            </div>
          </div>
        </Card>

        {!open && (
          <div ref={plansRef} className="flex scroll-mt-5 flex-col gap-5">
            <PlanRequest
              reveal={Boolean((location.state as { choosePlan?: boolean } | null)?.choosePlan)}
              intro={current.endDate ? t('subscription.changeBody', { date: format.date(current.endDate) }) : t('subscription.changeNow')}
            />
          </div>
        )}
>>>>>>> origin/main
      </div>

      <PlanChangeDialog sub={sub} plans={plans} choice={choice} onClose={() => setChoice(null)} onDone={applyChoice} />

      <Dialog
        open={contactOpen}
        title={t('subscription.upgrade.title')}
        submitLabel={t('subscription.upgrade.submit')}
        canSubmit={contactMessage.trim().length > 0}
        onClose={() => setContactOpen(false)}
        onSubmit={() => {
          setContactOpen(false)
          setContactMessage('')
          setNotice(t('subscription.upgrade.sent'))
        }}
      >
        <p className="text-body-sm text-neutral-700">{t('subscription.upgrade.description')}</p>
        <label htmlFor="upgrade-message" className="text-body-sm font-medium text-neutral-800">
          {t('subscription.upgrade.message')}
        </label>
        <textarea
          id="upgrade-message"
          value={contactMessage}
          onChange={(event) => setContactMessage(event.target.value)}
          rows={4}
          placeholder={t('subscription.upgrade.messagePlaceholder')}
          className="w-full rounded-md border border-neutral-200 px-3 py-2 text-body-sm focus:border-primary focus:outline-none"
        />
      </Dialog>
    </CabLayout>
  )
}
