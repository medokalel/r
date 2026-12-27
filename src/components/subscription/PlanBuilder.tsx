/** "Build your plan": modules, team size and billing cycle, with the server's price beside them. */
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ModuleChips, ModuleName, PeriodSwitch, Pills, PriceBox } from '@/components/subscription/SubscriptionParts'
import { Button } from '@/components/ui/Button'
import { Checkbox } from '@/components/ui/Checkbox'
import { getQuote, priceFor, type BillingPeriod, type Offer, type Plan, type PlanChoice, type Selection, type SubscriptionInfo } from '@/lib/api/subscriptionApi'
import { getUserErrorMessage } from '@/lib/errorMessages'
import { toggleModule } from '@/lib/subscription/access'
import { useSubscriptionFormat, yearlySaving } from '@/lib/subscription/format'
import { cn } from '@/lib/utils'

const MAX_EXTRA = 9999

interface PlanBuilderProps {
  offer: Offer
  period: BillingPeriod
  onPeriod: (period: BillingPeriod) => void
  /** The ready-made plan the selection starts from; a new object starts over. */
  from: Plan | null
  onFrom: (plan: Plan) => void
  /** Without one, the CAB's last subscription is where it starts. */
  last: SubscriptionInfo | null
  activeMembers: number
  onContinue: (choice: PlanChoice) => Promise<void>
}

export function PlanBuilder({ offer, period, onPeriod, from, onFrom, last, activeMembers, onContinue }: PlanBuilderProps) {
  const { t } = useTranslation()
  const format = useSubscriptionFormat()
  const { custom, catalogue, currency, plans } = offer
  // the plan it starts from decides how many team members are included
  const baseId = from?.id ?? last?.basePlanId ?? last?.planId
  const base = plans.find((plan) => plan.id === baseId) ?? plans[0]
  const startOf = () => {
    const { modules, teamLimit } = from ?? (last && base.id === baseId ? last : base)
    return { modules, extra: teamLimit === null || base.teamLimit === null ? 0 : Math.max(0, teamLimit - base.teamLimit) }
  }
  const [draft, setDraft] = useState(startOf)
  const [startedFrom, setStartedFrom] = useState(from)
  const [notice, setNotice] = useState('')
  const [quote, setQuote] = useState<{ key: string; selection?: Selection; error?: string } | null>(null)
  const [busy, setBusy] = useState(false)
  if (from !== startedFrom) {
    setStartedFrom(from)
    setDraft(startOf())
    setNotice('')
  }

  const prices = new Map(custom.modules.map((m) => [m.code, priceFor(m, period)]))
  // free, with everything it needs: in every custom plan, so there is nothing to tick
  const always = custom.modules.map((m) => m.code).filter((code) => toggleModule(catalogue, [], code).every((c) => prices.get(c) === '0.00'))
  const tiles = custom.modules.map((m) => m.code).filter((code) => !always.includes(code))
  const forSale = tiles.filter((code) => prices.get(code) != null)
  const ticked = forSale.filter((code) => draft.modules.includes(code))
  const modules = [...always, ...ticked]
  const extraPrice = period === 'YEARLY' ? custom.extraMemberYearlyPrice : custom.extraMemberMonthlyPrice
  const canAdd = extraPrice !== null && base.teamLimit !== null
  const extra = canAdd ? draft.extra : 0
  const members = base.teamLimit === null ? null : base.teamLimit + extra
  /** The selection before VAT for a period, or null when a part of it is not sold for that period. */
  const sum = (p: BillingPeriod) => {
    const parts = modules.map((code) => priceFor(custom.modules.find((m) => m.code === code)!, p))
    if (extra) parts.push(p === 'YEARLY' ? custom.extraMemberYearlyPrice : custom.extraMemberMonthlyPrice)
    return parts.includes(null) ? null : parts.reduce((total, price, i) => total + Number(price) * (i === modules.length ? extra : 1), 0)
  }
  const saving = yearlySaving(sum('MONTHLY'), sum('YEARLY'))
  const names = (codes: string[]) => codes.map((code) => t(`subscription.modules.${code}`)).join(', ')

  const toggle = (code: string) => {
    const next = toggleModule(catalogue, draft.modules, code)
    const others = (a: string[], b: string[]) => a.filter((c) => c !== code && !b.includes(c) && tiles.includes(c))
    const [added, removed] = [others(next, draft.modules), others(draft.modules, next)]
    setNotice(
      added.length
        ? t('subscription.addedWith', { module: names([code]), others: names(added) })
        : removed.length
          ? t('subscription.removedWith', { module: names([code]), others: names(removed) })
          : '',
    )
    setDraft({ ...draft, modules: next })
  }
  const setExtra = (n: number) => setDraft({ ...draft, extra: Math.min(MAX_EXTRA, Math.max(0, Math.floor(n) || 0)) })

  const choice: PlanChoice = { basePlanId: base.id, modules, teamMembers: members ?? 0, billingPeriod: period }
  const key = ticked.length ? JSON.stringify(choice) : ''
  useEffect(() => {
    if (!key) return
    let stale = false
    const timer = setTimeout(() => {
      getQuote(JSON.parse(key) as PlanChoice).then(
        (selection) => !stale && setQuote({ key, selection }),
        (error) => !stale && setQuote({ key, error: getUserErrorMessage(error, t) }),
      )
    }, 150)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [key, t])
  const current = quote?.key === key

  const step = (label: string, sign: string, by: number, disabled: boolean) => (
    <button type="button" aria-label={label} disabled={disabled} onClick={() => setExtra(extra + by)} className="grid size-10 place-items-center rounded-full text-[20px] font-bold leading-none text-neutral-700 hover:text-primary disabled:opacity-40">
      <span aria-hidden>{sign}</span>
    </button>
  )

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex min-w-0 flex-col gap-6">
        <section>
          <h3 className="mb-2 text-body font-semibold text-neutral-900">{t('subscription.startFrom')}</h3>
          <Pills
            name="start-from"
            label={t('subscription.startFrom')}
            value={base.id}
            onChange={(id) => onFrom({ ...plans.find((plan) => plan.id === id)! })}
            options={plans.map((plan) => ({ value: plan.id, label: plan.name }))}
          />
          <p className="mt-2 text-body-sm text-neutral-600">{t('subscription.startFromHint')}</p>
        </section>

        <section>
          <h3 className="mb-1 text-body font-semibold text-neutral-900">{t('subscription.chooseModules')}</h3>
          <p className="mb-3 text-body-sm text-neutral-600">{t('subscription.chooseModulesHint')}</p>
          {forSale.length > 0 && (
            <label className="mb-3 flex w-fit cursor-pointer items-center gap-2 text-body-sm font-medium text-neutral-800">
              <Checkbox
                aria-label={t('subscription.selectAll')}
                checked={ticked.length === forSale.length}
                onChange={() => {
                  setNotice('')
                  setDraft({ ...draft, modules: ticked.length === forSale.length ? [] : forSale })
                }}
              />
              {t('subscription.selectAll')}
              <bdi dir="ltr" className="text-caption font-normal text-neutral-600">{`(${ticked.length}/${forSale.length})`}</bdi>
            </label>
          )}
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {tiles.map((code) => {
              const price = prices.get(code)
              const on = ticked.includes(code)
              return (
                <li key={code}>
                  <label
                    className={cn(
                      'flex min-h-[54px] items-center gap-3 rounded-[var(--radius-sm)] border px-3 py-2 transition-colors',
                      on ? 'border-primary bg-primary-50' : 'border-neutral-200',
                      price ? 'cursor-pointer hover:border-primary' : 'cursor-not-allowed bg-neutral-50',
                    )}
                  >
                    <Checkbox aria-label={t(`subscription.modules.${code}`)} checked={on} disabled={!price} onChange={() => toggle(code)} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-body-sm font-medium text-neutral-900"><ModuleName code={code} /></span>
                      {base.modules.includes(code) && <span className="block text-caption text-neutral-600">{t('subscription.partOf', { plan: base.name })}</span>}
                    </span>
                    {price ? (
                      <bdi className="shrink-0 text-body-sm font-semibold text-neutral-800" dir="ltr">+{format.money(price, currency)}</bdi>
                    ) : (
                      <span className="text-caption text-neutral-600">{t(`subscription.notSold.${period}`)}</span>
                    )}
                  </label>
                </li>
              )
            })}
          </ul>
          <p role="status" className={cn('text-body-sm text-neutral-800', notice && 'mt-3 rounded-[var(--radius-sm)] bg-primary-50 px-3 py-2')}>{notice}</p>
          {always.length > 0 && (
            <div className="mt-3">
              <p className="mb-1.5 text-caption font-semibold text-neutral-600">{t('subscription.inEveryPlan')}</p>
              <ModuleChips codes={always} />
            </div>
          )}
        </section>

        <section>
          <h3 className="mb-1 text-body font-semibold text-neutral-900">{t('subscription.chooseMembers')}</h3>
          <p className="mb-3 text-body-sm text-neutral-600">
            {t('subscription.membersIncluded', { plan: base.name, included: format.limit(base.teamLimit), used: activeMembers })}{' '}
            {base.teamLimit === null ? '' : extraPrice === null ? t(`subscription.noExtraMembers.${period}`) : t(`subscription.extraMemberPrice.${period}`, { price: format.money(extraPrice, currency) })}
          </p>
          {canAdd && (
            <div className="flex flex-wrap items-center gap-4">
              <span className="text-body-sm font-medium text-neutral-800">{t('subscription.extraMembers')}</span>
              <div className="inline-flex items-center rounded-full border border-neutral-200">
                {step(t('subscription.fewerMembers'), '−', -1, extra === 0)}
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  aria-label={t('subscription.extraMembers')}
                  value={extra}
                  onChange={(event) => setExtra(Number(event.target.value))}
                  className="w-14 [appearance:textfield] bg-transparent text-center text-body font-semibold text-neutral-900 focus:outline-none focus-visible:underline [&::-webkit-inner-spin-button]:appearance-none"
                />
                {step(t('subscription.moreMembers'), '+', 1, extra >= MAX_EXTRA)}
              </div>
              <p className="text-body-sm text-neutral-800">{t('subscription.membersTotal', { total: members })}</p>
            </div>
          )}
          {members !== null && activeMembers > members && <p role="alert" className="mt-2 text-body-sm font-medium text-[#92400e]">{t('subscription.membersOver', { used: activeMembers, total: members })}</p>}
          <p className="mt-2 text-body-sm text-neutral-600">{format.limits({ ...custom, teamLimit: members }).slice(1).map(({ label, value }) => `${label}: ${value}`).join(' · ')}</p>
        </section>

        <section>
          <h3 className="mb-2 text-body font-semibold text-neutral-900">{t('subscription.billingCycle')}</h3>
          <PeriodSwitch name="builder-period" value={period} onChange={onPeriod} />
          {period === 'MONTHLY' && saving > 0 && <p className="mt-2 text-body-sm font-medium text-success-700">{t('subscription.switchYearly', { amount: format.money(saving, currency) })}</p>}
        </section>
      </div>

      <aside aria-label={t('subscription.yourPrice')} className="flex h-fit flex-col gap-4 rounded-[var(--radius-md)] border border-neutral-200 bg-white p-5 lg:sticky lg:top-5">
        <h3 className="text-body font-semibold text-neutral-900">{t('subscription.yourPrice')}</h3>
        <div aria-live="polite" aria-busy={Boolean(key) && !current}>
          {!key ? (
            <p className="text-body-sm text-neutral-600">{t('subscription.pickOne')}</p>
          ) : quote?.error && current ? (
            <p className="text-body-sm text-error-700">{quote.error}</p>
          ) : quote?.selection ? (
            <div className={cn('transition-opacity', !current && 'opacity-50')}><PriceBox selection={quote.selection} /></div>
          ) : (
            <p className="text-body-sm text-neutral-600">{t('common.loading')}</p>
          )}
        </div>
        <Button
          disabled={!key || !current || !quote?.selection || busy}
          onClick={() => {
            setBusy(true)
            void onContinue(choice).finally(() => setBusy(false))
          }}
        >
          {t('subscription.continue')}
        </Button>
      </aside>
    </div>
  )
}
