/** Pick a ready-made plan or build one, check the summary, attach the payment receipt and send it for review. */
import { useEffect, useRef, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { useTranslation } from 'react-i18next'
import { PaymentForm } from '@/components/dashboard/PaymentReceipt'
import { PlanBuilder } from '@/components/subscription/PlanBuilder'
import { Card, ModuleChips, PeriodSwitch, PlanSummary, PriceBox, SelectionSummary } from '@/components/subscription/SubscriptionParts'
import { ArrowRightIcon, LockIcon, SuccessCircleIcon } from '@/components/icons'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { ErrorState } from '@/components/ui/ErrorState'
import { FormLabel } from '@/components/ui/FormField'
import { TextField } from '@/components/ui/TextField'
import { useDirection } from '@/context/DirectionContext'
import type { BankTransferDetails } from '@/lib/api/cabQuotationApi'
import { getOffer, getQuote, priceFor, requestPlan, type BillingPeriod, type CabAccess, type Limits, type Offer, type Plan, type PlanChoice, type Selection } from '@/lib/api/subscriptionApi'
import { getUserErrorMessage } from '@/lib/errorMessages'
import { useSubscriptionFormat, yearlySaving } from '@/lib/subscription/format'
import { refreshCabAccess, setCabAccess, useCabAccess } from '@/lib/subscription/store'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

const PERIODS: BillingPeriod[] = ['MONTHLY', 'YEARLY']
const perMonth = (price: string, period: BillingPeriod) => Number(price) / (period === 'YEARLY' ? 12 : 1)

/** `reveal` brings the plans into view once they are loaded, for a page that has other content above them. */
export function PlanRequest({ intro, reveal }: { intro?: string; reveal?: boolean }) {
  const { t } = useTranslation()
  const { access } = useCabAccess()
  const running = access?.current ?? access?.ended ?? null
  const last = access?.request ?? running // a rejected request is what the CAB wants to send again
  const [offer, setOffer] = useState<Offer | null>(null)
  const [failed, setFailed] = useState(false)
  const [period, setPeriod] = useState<BillingPeriod | null>(null)
  const [from, setFrom] = useState<Plan | null>(null)
  const [checkout, setCheckout] = useState<{ choice: PlanChoice; selection: Awaited<ReturnType<typeof getQuote>> } | null>(null)
  /** The code entered above the plans; a request that was rejected keeps its own when it is sent again. */
  const [coupon, setCoupon] = useState(access?.request?.state === 'REJECTED' ? access.request.selection?.coupon : undefined)
  const plansRef = useRef<HTMLDivElement>(null)
  const builderRef = useRef<HTMLDivElement>(null)

  const load = () =>
    getOffer().then(
      (result) => {
        setOffer(result)
        setFailed(false)
        const sold = (p: BillingPeriod) => [...result.plans, ...result.custom.modules].some((item) => priceFor(item, p) !== null)
        setPeriod((now) => now ?? [last?.billingPeriod ?? 'MONTHLY', ...PERIODS].find(sold) ?? 'MONTHLY')
      },
      () => setFailed(true),
    )
  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    if (reveal && offer) plansRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offer !== null, reveal])

  if (failed) return <ErrorState onRetry={() => void load()} />
  if (!offer || !period) return <Card>{t('common.loading')}</Card>
  const canBuild = offer.custom.enabled && offer.custom.modules.length > 0
  if (!offer.plans.length) return <Card>{t('subscription.noPlans')}</Card>

  const quote = async (choice: PlanChoice) => {
    const selection = await getQuote(choice)
    setCoupon(selection.coupon)
    setCheckout({ choice, selection })
  }
  /** A code counts for every plan, so any plan on sale can check it. */
  const sample = PERIODS.flatMap((billingPeriod) => offer.plans.filter((p) => priceFor(p, billingPeriod) !== null).map((p) => ({ planId: p.id, billingPeriod })))[0]
  const applyCode = async (couponCode?: string) => setCoupon(couponCode ? (await getQuote({ ...sample, couponCode })).coupon : undefined)
  const choose = async (choice: PlanChoice) => {
    const { couponCode, ...plain } = choice
    try {
      // a coupon that stopped working must not stand in the way of the plan
      await (couponCode
        ? quote(choice).catch((error) => {
            toast.error(getUserErrorMessage(error, t))
            return quote(plain)
          })
        : quote(plain))
    } catch (error) {
      toast.error(getUserErrorMessage(error, t))
      setCheckout(null)
      void load()
    }
  }
  const percentSaved = Math.floor(Math.max(0, ...offer.plans.map((p) => (Number(p.monthlyPrice) ? (yearlySaving(p.monthlyPrice, p.yearlyPrice) / (Number(p.monthlyPrice) * 12)) * 100 : 0))))
  /** What choosing this plan means for this CAB. */
  const actionOf = (plan: Plan) => {
    if (!running) return 'choose'
    if (running.planId === plan.id) return running.billingPeriod === period ? 'renew' : 'cycle'
    if (!running.planId) return 'switch' // a custom plan is neither above nor below a ready-made one
    const mine = offer.plans.find((p) => p.id === running.planId)
    const now = (mine && priceFor(mine, running.billingPeriod)) ?? running.price
    if (!Number(now)) return 'switch' // a plan given for free (Enterprise) has no price to compare
    return perMonth(priceFor(plan, period)!, period) > perMonth(now, running.billingPeriod) ? 'upgrade' : 'switch'
  }

  return (
    <>
      <div ref={plansRef} className="scroll-mt-5">
        <Card title={t('subscription.plansTitle')}>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <PeriodSwitch name="plans-period" value={period} onChange={setPeriod} />
              {percentSaved > 0 && <p className="text-body-sm font-medium text-success-700">{t('subscription.yearlySaving', { percent: percentSaved })}</p>}
            </div>
            {Number(offer.vatRate) > 0 && <p className="text-body-sm text-neutral-600">{t('subscription.beforeVat', { rate: Number(offer.vatRate) })}</p>}
          </div>
          {sample && (
            <div className="mb-5 max-w-[440px]">
              <CouponField id="promo-code" coupon={coupon} onUse={applyCode} />
              {coupon && <p className="mt-1.5 text-body-sm text-neutral-600">{t('subscription.coupon.choosePlan')}</p>}
            </div>
          )}
          {intro && <p className="mb-5 text-body-sm text-neutral-600">{intro}</p>}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {offer.plans.map((plan) => {
              const isMine = access?.current?.planId === plan.id
              const sold = priceFor(plan, period) !== null
              const action = sold ? actionOf(plan) : 'choose'
              return (
                <article key={plan.id} aria-current={isMine || undefined} className={cn('flex flex-col rounded-[var(--radius-md)] border bg-white p-5', isMine ? 'border-2 border-primary shadow-card' : 'border-neutral-200')}>
                  <p className={cn('mb-2 flex h-7 items-center', !isMine && 'max-md:hidden')}>
                    {isMine && (
                      <span className="rounded-full bg-primary px-2.5 py-1 text-caption font-semibold text-white">
                        {t('subscription.yourPlan', { cycle: t(`subscription.cycle.${access!.current!.billingPeriod}`) })}
                      </span>
                    )}
                  </p>
                  <PlanSummary plan={plan} currency={offer.currency} period={period} catalogue={offer.catalogue} />
                  <div className="mt-auto flex flex-col gap-2 pt-5">
                    <Button variant={action === 'switch' || action === 'cycle' ? 'secondary' : 'primary'} size="sm" disabled={!sold} onClick={() => void choose({ planId: plan.id, billingPeriod: period, couponCode: coupon?.code })}>
                      {t(`subscription.action.${action}`, { plan: plan.name, cycle: t(`subscription.cycle.${period}`) })}
                    </Button>
                    {canBuild && (
                      <Button
                        variant="link"
                        size="sm"
                        onClick={() => {
                          setFrom({ ...plan })
                          builderRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                        }}
                      >
                        {t('subscription.customizeFrom', { plan: plan.name })}
                      </Button>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        </Card>
      </div>
      {canBuild && (
        <div ref={builderRef} className="scroll-mt-5">
          <Card title={t('subscription.builderTitle')}>
            <PlanBuilder offer={offer} period={period} onPeriod={setPeriod} from={from} onFrom={setFrom} last={last} activeMembers={access?.usage.teamMembers ?? 0} onContinue={(choice) => choose({ ...choice, couponCode: coupon?.code })} />
          </Card>
        </div>
      )}
      {checkout && <Checkout {...checkout} access={access} startsOn={checkout.selection.startsOn} onChanged={() => choose(checkout.choice)} onQuote={quote} onClose={() => setCheckout(null)} />}
    </>
  )
}

/** The summary of the selection, then the payment. The prices are the server's, and it checks the total again. */
function Checkout({ choice, selection, access, startsOn, onChanged, onQuote, onClose }: { choice: PlanChoice; selection: Selection; access: CabAccess | null; startsOn: string | null; onChanged: () => Promise<void>; onQuote: (choice: PlanChoice) => Promise<void>; onClose: () => void }) {
  const { t } = useTranslation()
  const { dir } = useDirection()
  const format = useSubscriptionFormat()
  const [busy, setBusy] = useState(false)

  const send = async (file: File, details: BankTransferDetails) => {
    setBusy(true)
    try {
      setCabAccess(await requestPlan(choice, selection.total, file, details))
      toast.success(t('subscription.sent'))
      onClose()
    } catch (error) {
      toast.error(getUserErrorMessage(error, t))
      await onChanged() // shows the new price, if that was the reason
      void refreshCabAccess()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog.Root open onOpenChange={(next) => !next && !busy && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content dir={dir} aria-describedby={undefined} className="fixed start-1/2 top-1/2 z-40 w-[min(640px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 rounded-[var(--radius-md)] bg-white focus:outline-none rtl:translate-x-1/2">
          <PaymentForm className="max-h-[90vh] max-sm:h-full max-sm:max-h-none" previous={access?.request?.bankDetails} onSend={send} onCancel={onClose}>
            <Dialog.Title className="text-[20px] font-semibold text-neutral-900">{t('subscription.confirmTitle')}</Dialog.Title>
            {access?.current ? (
              <>
                <Comparison access={access} selection={selection} />
                <PriceBox selection={selection} />
                <details className="text-body-sm text-neutral-800">
                  <summary className="cursor-pointer font-medium text-primary">{t('subscription.modulesCount', { n: selection.modules.length })}</summary>
                  <div className="pt-3"><ModuleChips codes={selection.modules} /></div>
                </details>
              </>
            ) : (
              <SelectionSummary selection={selection} />
            )}
            <CouponField id="plan-coupon" coupon={selection.coupon} onUse={(couponCode) => onQuote({ ...choice, couponCode })} />
            <p className="text-body-sm text-neutral-600">{startsOn ? t('subscription.changeBody', { date: format.date(startsOn) }) : access?.current ? t('subscription.replaces', { plan: format.planName(access.current) }) : t('subscription.startsOnApproval')}</p>
          </PaymentForm>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

/** `onUse` asks the server about the code, or takes it off again. */
function CouponField({ id, coupon, onUse }: { id: string; coupon: Selection['coupon']; onUse: (code?: string) => Promise<void> }) {
  const { t } = useTranslation()
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const use = async (couponCode?: string) => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await onUse(couponCode)
      setCode('')
    } catch (failure) {
      setError(getUserErrorMessage(failure, t))
    } finally {
      setBusy(false)
    }
  }
  if (coupon) {
    return (
      <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-sm)] bg-success-50 px-4 py-2.5 text-body-sm font-medium text-success-800">
        <span className="min-w-0 break-words">{t('subscription.coupon.applied', { code: `\u2066${coupon.code}\u2069`, percent: coupon.percent })}</span>
        <Button type="button" variant="link" size="sm" disabled={busy} onClick={() => void use()}>{t('subscription.coupon.remove')}</Button>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-2">
      <FormLabel htmlFor={id}>{t('subscription.coupon.label')}</FormLabel>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <TextField
            id={id}
            dir="ltr"
            maxLength={100}
            autoComplete="off"
            value={code}
            error={error || undefined}
            onChange={(event) => {
              setCode(event.target.value.toUpperCase())
              setError('')
            }}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return
              event.preventDefault() // it would send the payment form
              if (code.trim()) void use(code.trim())
            }}
          />
        </div>
        <Button type="button" variant="secondary" disabled={busy || !code.trim()} onClick={() => void use(code.trim())}>{t('subscription.coupon.apply')}</Button>
      </div>
    </div>
  )
}

const LIMITS = ['teamLimit', 'certificateLimit', 'iafApiCalls', 'supportHours'] as const

/** What changes for a CAB that already has a plan: the price, the limits and the modules. */
function Comparison({ access, selection }: { access: CabAccess; selection: Selection }) {
  const { t } = useTranslation()
  const format = useSubscriptionFormat()
  const current = access.current!
  const { teamMembers, certificates, iafApiCalls, supportHours } = access.limits
  const now: Limits = { teamLimit: teamMembers, certificateLimit: certificates, iafApiCalls, supportHours }
  const before = format.limits(now)
  const amount = (limits: Limits, key: (typeof LIMITS)[number]) => limits[key] ?? Infinity // null = unlimited
  const gained = selection.modules.filter((code) => !access.modules.includes(code))
  const lost = access.modules.filter((code) => !selection.modules.includes(code))
  const over = selection.teamLimit !== null && access.usage.teamMembers > selection.teamLimit

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 items-stretch gap-2 sm:grid-cols-[1fr_auto_1fr] sm:gap-3">
        <div className="min-w-0 rounded-[var(--radius-sm)] border border-neutral-200 p-4">
          <p className="text-caption font-medium text-neutral-600">{t('subscription.currentPlan')}</p>
          <p className="mt-0.5 break-words text-body-lg font-semibold text-neutral-900">{format.planName(current)}</p>
          <p className="mt-1 text-body-sm text-neutral-700">{Number(current.price) ? format.price(current) : '—'}</p>
        </div>
        <span className="grid place-items-center text-primary" aria-hidden>
          <ArrowRightIcon size={22} className="max-sm:rotate-90 sm:rtl:rotate-180" />
        </span>
        <div className="min-w-0 rounded-[var(--radius-sm)] border border-primary bg-primary-50 p-4">
          <p className="text-caption font-medium text-primary">{t('subscription.newPlan')}</p>
          <p className="mt-0.5 break-words text-body-lg font-semibold text-neutral-900">{format.planName(selection)}</p>
          <p className="mt-1 text-body-sm font-semibold text-neutral-900">{format.price({ ...selection, price: String(Number(selection.subtotal) * (1 + Number(selection.vatRate) / 100)) })}</p>
        </div>
      </div>
      <ul className="divide-y divide-neutral-100 rounded-[var(--radius-sm)] border border-neutral-100">
        {format.limits(selection).map(({ key, label, value }, i) => {
          const [was, will] = [amount(now, LIMITS[i]), amount(selection, LIMITS[i])]
          return (
            <li key={key} className="flex items-center justify-between gap-3 px-4 py-2.5 text-body-sm">
              <span className="text-neutral-700">{label}</span>
              <span className="flex flex-wrap items-center justify-end gap-2">
                {was !== will && <s className="text-neutral-500 decoration-neutral-300">{before[i].value}</s>}
                <span className={cn('font-semibold', will > was ? 'text-success-700' : will < was ? 'text-error-600' : 'text-neutral-900')}>{value}</span>
                {was !== will && (
                  <span className={cn('grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-bold', will > was ? 'bg-success-50 text-success-700' : 'bg-error-50 text-error-600')}>
                    <span aria-hidden>{will > was ? '↑' : '↓'}</span>
                    <span className="sr-only">{t(will > was ? 'subscription.higher' : 'subscription.lower')}</span>
                  </span>
                )}
              </span>
            </li>
          )
        })}
      </ul>
      {over && <Alert tone="warning" title={t('subscription.membersOver', { used: access.usage.teamMembers, total: selection.teamLimit })} />}
      {gained.length > 0 && <ModuleChange codes={gained} title={t('subscription.gained', { n: gained.length })} className="bg-success-50 text-success-800" />}
      {lost.length > 0 && <ModuleChange locked codes={lost} title={t('subscription.lost', { n: lost.length })} note={t('subscription.dataKept')} className="bg-error-50 text-error-700" />}
    </div>
  )
}

function ModuleChange({ codes, title, note, locked, className }: { codes: string[]; title: string; note?: string; locked?: boolean; className: string }) {
  const { t } = useTranslation()
  const Icon = locked ? LockIcon : SuccessCircleIcon
  return (
    <div>
      <p className="mb-2 text-body-sm font-semibold text-neutral-900">{title}</p>
      <ul className="flex flex-wrap gap-1.5">
        {codes.map((code) => (
          <li key={code} className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-caption font-medium', className)}>
            <Icon size={14} className="shrink-0" aria-hidden />
            {t(`subscription.modules.${code}`)}
          </li>
        ))}
      </ul>
      {note && <p className="mt-1.5 text-caption text-neutral-600">{note}</p>}
    </div>
  )
}
