/** Pick a ready-made plan or build one, check the summary, attach the payment receipt and send it for review. */
import { useEffect, useRef, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { useTranslation } from 'react-i18next'
import { FileUploadField } from '@/components/auth/FileUploadField'
import { PlanBuilder } from '@/components/subscription/PlanBuilder'
import { Card, ModuleChips, PeriodSwitch, PlanSummary, PriceBox, SelectionSummary } from '@/components/subscription/SubscriptionParts'
import { ArrowRightIcon, LockIcon, SuccessCircleIcon } from '@/components/icons'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { ErrorState } from '@/components/ui/ErrorState'
import { TextField } from '@/components/ui/TextField'
import { useDirection } from '@/context/DirectionContext'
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
  const [checkout, setCheckout] = useState<{ choice: PlanChoice; selection: Selection } | null>(null)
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

  const choose = async (choice: PlanChoice) => {
    try {
      setCheckout({ choice, selection: await getQuote(choice) })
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
                    <Button variant={action === 'switch' || action === 'cycle' ? 'secondary' : 'primary'} size="sm" disabled={!sold} onClick={() => void choose({ planId: plan.id, billingPeriod: period })}>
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
            <PlanBuilder offer={offer} period={period} onPeriod={setPeriod} from={from} onFrom={setFrom} last={last} activeMembers={access?.usage.teamMembers ?? 0} onContinue={choose} />
          </Card>
        </div>
      )}
      {checkout && <Checkout {...checkout} access={access} startsOn={access?.current?.endDate ?? null} onChanged={() => choose(checkout.choice)} onClose={() => setCheckout(null)} />}
    </>
  )
}

/** The summary of the selection, then the receipt. The prices are the server's, and it checks the total again. */
function Checkout({ choice, selection, access, startsOn, onChanged, onClose }: { choice: PlanChoice; selection: Selection; access: CabAccess | null; startsOn: string | null; onChanged: () => Promise<void>; onClose: () => void }) {
  const { t } = useTranslation()
  const { dir } = useDirection()
  const format = useSubscriptionFormat()
  const [file, setFile] = useState<File | null>(null)
  const [reference, setReference] = useState('')
  const [busy, setBusy] = useState(false)

  const send = async () => {
    if (!file) return
    setBusy(true)
    try {
      setCabAccess(await requestPlan(choice, selection.total, file, reference.trim()))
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
          <form
            className="flex max-h-[90vh] flex-col max-sm:h-full max-sm:max-h-none"
            onSubmit={(event) => {
              event.preventDefault()
              if (!busy) void send()
            }}
          >
            <div className="flex flex-col gap-5 overflow-y-auto p-6 max-sm:flex-1">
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
              <p className="text-body-sm text-neutral-600">{startsOn ? t('subscription.changeBody', { date: format.date(startsOn) }) : t('subscription.startsOnApproval')}</p>
              <FileUploadField label={t('subscription.receipt')} required accept=".pdf,.jpg,.jpeg,.png" hint={t('subscription.receiptHint')} file={file} onChange={setFile} />
              <TextField id="payment-reference" label={t('subscription.paymentReference')} value={reference} maxLength={150} onChange={(event) => setReference(event.target.value)} />
            </div>
            <div className="flex justify-end gap-3 border-t border-neutral-100 px-6 py-4">
              <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>{t('common.cancel')}</Button>
              <Button type="submit" disabled={!file || busy}>{busy ? t('common.saving') : t('subscription.send')}</Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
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
          <p className="mt-1 text-body-sm font-semibold text-neutral-900">{format.price({ ...selection, price: selection.total })}</p>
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
