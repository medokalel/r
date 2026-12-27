/** Super Admin: the currency and VAT of every price, and what CABs can put in a custom plan. */
import { Fragment, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AppIcon, CrownIcon, SettingsIcon, TrashIcon, WalletIcon } from '@/components/icons'
import { AddModule, LimitFields, PriceField } from '@/components/subscription/PlanFields'
import { Card, GroupName, ModuleName } from '@/components/subscription/SubscriptionParts'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { SelectField } from '@/components/ui/Select'
import { TextField } from '@/components/ui/TextField'
import { Toggle } from '@/components/ui/Toggle'
import { QUOTATION_CURRENCIES } from '@/lib/api/cabQuotationApi'
import { deleteModule, savePricing, type Pricing } from '@/lib/api/subscriptionApi'
import { getUserErrorMessage } from '@/lib/errorMessages'
import { groupModules, toggleModule, type CatalogueModule } from '@/lib/subscription/access'
import { isPrice, toPrice, yearlyFor } from '@/lib/subscription/format'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

interface Row {
  code: string
  sold: boolean
  monthly: string
  yearly: string
}
const COLUMNS = 'sm:grid-cols-[minmax(0,1fr)_150px_150px_32px]'

export function PricingForm({ pricing, catalogue, onSaved }: { pricing: Pricing; catalogue: CatalogueModule[]; onSaved: () => Promise<void> }) {
  const { t } = useTranslation()
  const { custom: rules } = pricing
  const [form, setForm] = useState({
    currency: pricing.currency,
    vatRate: String(Number(pricing.vatRate)),
    enabled: rules.enabled,
    limits: { certificateLimit: rules.certificateLimit, iafApiCalls: rules.iafApiCalls, supportHours: rules.supportHours },
    extraMonthly: rules.extraMemberMonthlyPrice ?? '',
    extraYearly: rules.extraMemberYearlyPrice ?? '',
    /** Only what was changed, so a module added meanwhile joins the list and nothing typed is lost. */
    changes: {} as Record<string, Partial<Row>>,
  })
  const rows: Row[] = pricing.modules.map((m) => ({ code: m.code, sold: m.sold, monthly: m.monthlyPrice ?? '', yearly: m.yearlyPrice ?? '', ...form.changes[m.code] }))
  const [deleting, setDeleting] = useState<CatalogueModule | null>(null)
  const [busy, setBusy] = useState(false)
  const patch = (fields: Partial<typeof form>) => setForm((prev) => ({ ...prev, ...fields }))
  const patchModule = (code: string, fields: Partial<Row>) => setForm((prev) => ({ ...prev, changes: { ...prev.changes, [code]: { ...prev.changes[code], ...fields } } }))

  const vatOk = form.vatRate.trim() !== '' && isPrice(form.vatRate) && Number(form.vatRate) <= 100
  const valid = vatOk && [form.extraMonthly, form.extraYearly, ...rows.flatMap((m) => [m.monthly, m.yearly])].every(isPrice)
  /** Why a module that is switched on still cannot be bought. */
  const problem = (m: Row) => {
    if (!m.sold) return ''
    if (!toPrice(m.monthly) && !toPrice(m.yearly)) return t('superAdmin.needsPrice')
    const missing = toggleModule(catalogue, [], m.code).filter((code) => !rows.find((other) => other.code === code)?.sold)
    return missing.length ? t('superAdmin.needsModules', { modules: missing.map((code) => t(`subscription.modules.${code}`)).join(', ') }) : ''
  }

  const save = async () => {
    setBusy(true)
    try {
      await savePricing({
        currency: form.currency,
        vatRate: form.vatRate.trim(),
        custom: {
          enabled: form.enabled,
          ...form.limits,
          extraMemberMonthlyPrice: toPrice(form.extraMonthly),
          extraMemberYearlyPrice: toPrice(form.extraYearly),
        },
        modules: rows.map((m) => ({ code: m.code, sold: m.sold, monthlyPrice: toPrice(m.monthly), yearlyPrice: toPrice(m.yearly) })),
      })
      toast.success(t('superAdmin.pricesSaved'))
      await onSaved()
    } catch (error) {
      toast.error(getUserErrorMessage(error, t))
    } finally {
      setBusy(false)
    }
  }

  const remove = async (module: CatalogueModule) => {
    try {
      await deleteModule(module.id!)
      toast.success(t('superAdmin.moduleDeleted'))
      await onSaved()
    } catch (error) {
      toast.error(getUserErrorMessage(error, t))
    }
    setDeleting(null)
  }

  const row = (code: string, module?: CatalogueModule) => {
    const m = rows.find((other) => other.code === code)
    if (!m) return null
    const name = t(`subscription.modules.${code}`)
    return (
      <li key={code} className={cn('grid grid-cols-2 items-start gap-x-4 gap-y-2 px-5 py-2.5 even:bg-[#f9fafc] sm:[&_div:has(>label[for])]:hidden', COLUMNS)}>
        <div className={cn('col-span-2 flex min-h-[44px] items-center gap-3 text-[14px] text-neutral-900 sm:col-span-1', module ? 'font-medium' : 'ps-7')}>
          <Toggle size="sm" checkedRight aria-label={t('superAdmin.sellModule', { module: name })} checked={m.sold} onChange={(sold) => patchModule(code, { sold })} />
          <span className="min-w-0">
            <ModuleName code={code} />
            {problem(m) && <span className="block text-[12px] font-normal text-[#92400e]">{problem(m)}</span>}
          </span>
        </div>
        {(['monthly', 'yearly'] as const).map((key) => (
          <PriceField
            key={key}
            id={`price-${code}-${key}`}
            label={t(`superAdmin.${key}Price`)}
            aria-label={`${name}: ${t(`superAdmin.${key}Price`)}`}
            disabled={!m.sold}
            value={m[key]}
            onChange={(value) => patchModule(code, key === 'monthly' ? { monthly: value, yearly: yearlyFor(m.monthly, value, m.yearly) } : { yearly: value })}
          />
        ))}
        {module?.id && (
          <button type="button" aria-label={t('superAdmin.deleteModule', { module: name })} onClick={() => setDeleting(module)} className="col-span-2 grid size-11 place-items-center justify-self-end rounded-[8px] text-neutral-500 hover:bg-error-50 hover:text-error-600 sm:col-span-1 sm:w-8">
            <AppIcon icon={TrashIcon} size={18} />
          </button>
        )}
      </li>
    )
  }

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault()
        if (valid && !busy) void save()
      }}
    >
      <Card icon={WalletIcon} title={t('superAdmin.allPrices')} hint={t('superAdmin.allPricesHint')}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <SelectField id="pricing-currency" label={t('superAdmin.currency')} required value={form.currency} onChange={(currency) => patch({ currency })} options={[...new Set([...QUOTATION_CURRENCIES, pricing.currency])]} />
          <TextField id="pricing-vat" label={t('superAdmin.vat')} required inputMode="decimal" value={form.vatRate} error={vatOk ? undefined : t('superAdmin.badNumber')} onChange={(event) => patch({ vatRate: event.target.value })} />
        </div>
      </Card>

      <Card
        icon={SettingsIcon}
        title={t('superAdmin.customPlans')}
        hint={t('superAdmin.customEnabledHint')}
        action={
          <span className="flex items-center justify-between gap-2.5 text-body-3-medium text-neutral-800">
            {t('superAdmin.customEnabled')}
            <Toggle size="sm" checkedRight aria-label={t('superAdmin.customEnabled')} checked={form.enabled} onChange={(enabled) => patch({ enabled })} />
          </span>
        }
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <LimitFields id="pricing" value={form.limits} onChange={(change) => patch({ limits: { ...form.limits, ...change } })} />
          <PriceField id="pricing-extra-monthly" label={t('superAdmin.extraMemberMonthly')} value={form.extraMonthly} onChange={(extraMonthly) => patch({ extraMonthly, extraYearly: yearlyFor(form.extraMonthly, extraMonthly, form.extraYearly) })} />
          <PriceField id="pricing-extra-yearly" label={t('superAdmin.extraMemberYearly')} value={form.extraYearly} onChange={(extraYearly) => patch({ extraYearly })} />
        </div>
        <p className="mt-4 text-[13px] text-neutral-500">{t('superAdmin.customLimitsHint')}</p>
      </Card>

      <Card
        icon={CrownIcon}
        title={t('superAdmin.modulePrices')}
        hint={t('superAdmin.modulePricesHint')}
        action={<span className="rounded-full bg-primary-subtle px-3 py-1 text-[12px] font-medium text-primary">{t('superAdmin.soldOn', { n: rows.filter((m) => m.sold).length, total: rows.length })}</span>}
      >
        <div className="-mx-5">
          <div aria-hidden className={cn('hidden gap-4 bg-[#1236a3] px-5 py-3.5 text-[14px] font-medium text-white sm:grid', COLUMNS)}>
            <span>{t('superAdmin.module')}</span>
            <span>{t('superAdmin.monthlyPrice')} ({form.currency})</span>
            <span>{t('superAdmin.yearlyPrice')} ({form.currency})</span>
          </div>
          {groupModules(catalogue).map(({ group, modules }) => (
            <section key={group}>
              <h3 className="flex items-center gap-2 border-y border-[#ececec] bg-[#f3f5ff] px-5 py-2.5 text-[13px] font-semibold text-primary">
                <GroupName group={group} />
              </h3>
              <ul>
                {modules.map((module) => (
                  <Fragment key={module.code}>
                    {row(module.code, module)}
                    {module.features.map((code) => row(code))}
                  </Fragment>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <div className="mt-5">
          <AddModule onAdded={onSaved} />
        </div>
      </Card>

      <div className="sticky bottom-16 z-10 flex justify-end rounded-[var(--radius-md)] border border-[#ececec] bg-white p-3 shadow-[0_-4px_16px_rgba(16,24,40,0.06)] md:bottom-4">
        <Button type="submit" disabled={!valid || busy}>{busy ? t('common.saving') : t('superAdmin.savePrices')}</Button>
      </div>
      <ConfirmDialog
        open={deleting !== null}
        title={t('superAdmin.deleteModule', { module: deleting?.name })}
        confirmLabel={t('common.delete')}
        destructive
        onConfirm={() => remove(deleting!)}
        onClose={() => setDeleting(null)}
      />
    </form>
  )
}
