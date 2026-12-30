/** My subscription: usage, the current plan and its modules, and the plans to renew or change it. */
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router-dom'
import { CabHeader } from '@/components/dashboard/cab/CabHeader'
import { SentPayment } from '@/components/dashboard/PaymentReceipt'
import { ArrowRightIcon, CrownIcon } from '@/components/icons'
import { CabLayout } from '@/components/layout/CabLayout'
import { PlanRequest } from '@/components/subscription/PlanRequest'
import { Card, Facts, ModuleList, SelectionSummary, StatusPill, UsageMeter } from '@/components/subscription/SubscriptionParts'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { receiptLink } from '@/lib/api/subscriptionApi'
import { ROUTES } from '@/lib/routes'
import { useSubscriptionFormat } from '@/lib/subscription/format'
import { useCabAccess } from '@/lib/subscription/store'

const isClose = (used: number, limit: number | null) => limit !== null && used >= limit * 0.8

export function CabSubscriptionPage() {
  const { t } = useTranslation()
  const format = useSubscriptionFormat()
  const { access } = useCabAccess()
  const location = useLocation()
  const plansRef = useRef<HTMLDivElement>(null)
  if (!access?.current) return null
  const { current, request, limits, usage, modules, missing } = access
  const open = request && request.state !== 'REJECTED'
  const plan = format.planName(current)
  const showPlans = () => plansRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const enterCode = () => {
    showPlans()
    document.getElementById('promo-code')?.focus({ preventScroll: true })
  }
  const support = format.limits(current).find(({ key }) => key === 'supportHours')

  return (
    <CabLayout>
      <CabHeader title={t('subscription.title')} />
      <div className="flex min-w-0 flex-1 flex-col gap-5 p-5">
        <nav className="flex min-w-0 flex-wrap items-center gap-2 text-[13px]" aria-label="breadcrumb">
          <Link to={ROUTES.workspace} className="font-light text-neutral-500 hover:text-primary">{t('execution.breadcrumb.applicationHub')}</Link>
          <ArrowRightIcon size={14} className="shrink-0 text-neutral-400 rtl:rotate-180" aria-hidden />
          <span className="font-medium text-neutral-700">{t('subscription.title')}</span>
        </nav>
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <h1 className="text-[28px] font-bold leading-tight text-neutral-900">{t('subscription.title')}</h1>
            <p className="mt-1 text-[14px] text-neutral-500">{t('subscription.subtitle')}</p>
          </div>
          {!open && (
            <div className="flex flex-wrap gap-3 max-sm:w-full max-sm:flex-col">
              <Button type="button" variant="secondary" onClick={enterCode}>{t('subscription.coupon.enter')}</Button>
              <Button type="button" onClick={showPlans}>
                <CrownIcon size={20} aria-hidden />
                {t('subscription.changePlan')}
              </Button>
            </div>
          )}
        </div>

        <section aria-label={t('subscription.currentPlan')} className="flex flex-col gap-5 rounded-[var(--radius-lg)] bg-[linear-gradient(120deg,#1236a5_0%,#005fae_60%,#007a78_100%)] p-5 text-white sm:p-7 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-warning-300 rtl:tracking-normal">{t('subscription.currentPlan')}</p>
            <h2 className="mt-1 break-words text-[28px] font-bold leading-tight sm:text-[32px]">{plan}</h2>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[14px]">
              <span className="inline-flex rounded-xs bg-white"><StatusPill status={access.status} /></span>
              <span>{t(`subscription.cycle.${current.billingPeriod}`)}</span>
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-4 text-[14px] sm:flex sm:gap-8">
            <div>
              <dt>{t('subscription.endsOn')}</dt>
              <dd className="mt-0.5 text-[16px] font-semibold">{current.endDate ? format.date(current.endDate) : t('subscription.noEnd')}</dd>
              {current.endDate && <dd>{format.inDays(current.endDate)}</dd>}
            </div>
            {support && (
              <div>
                <dt>{support.label}</dt>
                <dd className="mt-0.5 text-[16px] font-semibold">{support.value}</dd>
              </div>
            )}
          </dl>
        </section>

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
              {request.state === 'PENDING' && current.endDate && <Alert tone="warning" title={t(request.effectiveDate ? 'subscription.pendingChange' : 'subscription.pendingUpgrade', { plan, next: format.planName(request), date: format.date(current.endDate) })} />}
              {request.state === 'SCHEDULED' && <Alert tone="success" title={t('subscription.scheduled', { plan: format.planName(request), date: format.date(request.effectiveDate) })} />}
              {request.selection && (
                <details className="w-full max-w-[640px] text-body-3 text-neutral-800">
                  <summary className="cursor-pointer font-medium text-primary">{t('subscription.showDetails')}</summary>
                  <div className="pt-4"><SelectionSummary selection={request.selection} /></div>
                </details>
              )}
              {request.paymentId && <SentPayment url={receiptLink(request.paymentId, 'cab')} name={request.receiptName} uploadedAt={request.submittedAt} details={request.bankDetails} />}
            </div>
          </Card>
        )}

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
                ...format.limits(current).slice(2).map(({ label, value }) => [label, value] as [string, string]),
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
                <Button variant="secondary" size="sm" className="mt-4" onClick={showPlans}>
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
              intro={current.endDate ? t('subscription.changeIntro', { date: format.date(current.endDate) }) : t('subscription.changeNow')}
            />
          </div>
        )}
      </div>
    </CabLayout>
  )
}
