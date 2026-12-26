/** Super Admin: the currency and VAT of every price, and what CABs can put in a custom plan. */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LimitSelect, PriceField } from '@/components/subscription/PlanFields'
import { Card } from '@/components/subscription/SubscriptionParts'
import { Button } from '@/components/ui/Button'
import { Checkbox } from '@/components/ui/Checkbox'
import { SelectField } from '@/components/ui/Select'
import { TextField } from '@/components/ui/TextField'
import { QUOTATION_CURRENCIES } from '@/lib/api/cabQuotationApi'
import { savePricing, type Pricing } from '@/lib/api/subscriptionApi'
import { getUserErrorMessage } from '@/lib/errorMessages'
import { toggleModule, type CatalogueModule } from '@/lib/subscription/access'
import { isPrice, toPrice, yearlyFor } from '@/lib/subscription/format'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

export function PricingForm({ pricing, catalogue, onSaved }: { pricing: Pricing; catalogue: CatalogueModule[]; onSaved: () => void }) {
  const { t } = useTranslation()
  const { custom: rules } = pricing
  const [form, setForm] = useState({
    currency: pricing.currency,
    vatRate: String(Number(pricing.vatRate)),
    enabled: rules.enabled,
    certificateLimit: rules.certificateLimit,
    extraMonthly: rules.extraMemberMonthlyPrice ?? '',
    extraYearly: rules.extraMemberYearlyPrice ?? '',
    modules: pricing.modules.map((m) => ({ code: m.code, sold: m.sold, monthly: m.monthlyPrice ?? '', yearly: m.yearlyPrice ?? '' })),
  })
  const [busy, setBusy] = useState(false)
  const patch = (fields: Partial<typeof form>) => setForm((prev) => ({ ...prev, ...fields }))
  const patchModule = (code: string, fields: Partial<(typeof form.modules)[number]>) =>
    setForm((prev) => ({ ...prev, modules: prev.modules.map((m) => (m.code === code ? { ...m, ...fields } : m)) }))

  const vatOk = form.vatRate.trim() !== '' && isPrice(form.vatRate) && Number(form.vatRate) <= 100
  const valid = vatOk && [form.extraMonthly, form.extraYearly, ...form.modules.flatMap((m) => [m.monthly, m.yearly])].every(isPrice)
  const features = new Set(catalogue.flatMap((m) => m.features))
  /** Why a module that is ticked still cannot be bought. */
  const problem = (m: (typeof form.modules)[number]) => {
    if (!m.sold) return ''
    if (!toPrice(m.monthly) && !toPrice(m.yearly)) return t('superAdmin.needsPrice')
    const missing = toggleModule(catalogue, [], m.code).filter((code) => !form.modules.find((other) => other.code === code)?.sold)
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
          certificateLimit: form.certificateLimit,
          extraMemberMonthlyPrice: toPrice(form.extraMonthly),
          extraMemberYearlyPrice: toPrice(form.extraYearly),
        },
        modules: form.modules.map((m) => ({ code: m.code, sold: m.sold, monthlyPrice: toPrice(m.monthly), yearlyPrice: toPrice(m.yearly) })),
      })
      toast.success(t('superAdmin.pricesSaved'))
      onSaved()
    } catch (error) {
      toast.error(getUserErrorMessage(error, t))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault()
        if (valid && !busy) void save()
      }}
    >
      <Card title={t('superAdmin.allPrices')}>
        <p className="mb-4 text-body-3 text-neutral-600">{t('superAdmin.allPricesHint')}</p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <SelectField id="pricing-currency" label={t('superAdmin.currency')} required value={form.currency} onChange={(currency) => patch({ currency })} options={[...new Set([...QUOTATION_CURRENCIES, pricing.currency])]} />
          <TextField id="pricing-vat" label={t('superAdmin.vat')} required inputMode="decimal" value={form.vatRate} error={vatOk ? undefined : t('superAdmin.badNumber')} onChange={(event) => patch({ vatRate: event.target.value })} />
        </div>
      </Card>
      <Card title={t('superAdmin.customPlans')}>
        <label className="mb-5 flex cursor-pointer items-center gap-2 text-body-3 text-neutral-800">
          <Checkbox aria-label={t('superAdmin.customEnabled')} checked={form.enabled} onChange={() => patch({ enabled: !form.enabled })} />
          <span>
            {t('superAdmin.customEnabled')}
            <span className="block text-neutral-500">{t('superAdmin.customEnabledHint')}</span>
          </span>
        </label>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <LimitSelect id="pricing-certificates" label={t('superAdmin.certificateLimit')} value={form.certificateLimit} onChange={(certificateLimit) => patch({ certificateLimit })} />
          <PriceField id="pricing-extra-monthly" label={t('superAdmin.extraMemberMonthly')} value={form.extraMonthly} onChange={(extraMonthly) => patch({ extraMonthly, extraYearly: yearlyFor(form.extraMonthly, extraMonthly, form.extraYearly) })} />
          <PriceField id="pricing-extra-yearly" label={t('superAdmin.extraMemberYearly')} value={form.extraYearly} onChange={(extraYearly) => patch({ extraYearly })} />
        </div>
        <p className="mb-3 mt-6 text-body-3 text-neutral-600">{t('superAdmin.modulePricesHint')}</p>
        <div aria-hidden className="hidden grid-cols-[minmax(0,1fr)_150px_150px] gap-4 border-b border-neutral-100 pb-2 text-[12px] font-medium text-neutral-500 sm:grid">
          <span>{t('subscription.modulesTitle')}</span>
          <span>{t('superAdmin.monthlyPrice')}</span>
          <span>{t('superAdmin.yearlyPrice')}</span>
        </div>
        <ul className="divide-y divide-neutral-100">
          {form.modules.map((m) => (
            <li key={m.code} className="grid grid-cols-2 items-start gap-x-4 gap-y-2 py-2.5 sm:grid-cols-[minmax(0,1fr)_150px_150px] sm:[&_label[for]]:hidden">
              <label className={cn('col-span-2 flex cursor-pointer items-start gap-2 text-body-sm text-neutral-800 sm:col-span-1 sm:pt-2.5', features.has(m.code) && 'ps-7')}>
                <Checkbox aria-label={t('superAdmin.sellModule', { module: t(`subscription.modules.${m.code}`) })} checked={m.sold} onChange={() => patchModule(m.code, { sold: !m.sold })} />
                <span className="min-w-0">
                  {t(`subscription.modules.${m.code}`)}
                  {problem(m) && <span className="block text-[12px] text-[#92400e]">{problem(m)}</span>}
                </span>
              </label>
              {(['monthly', 'yearly'] as const).map((key) => (
                <PriceField key={key} id={`price-${m.code}-${key}`} label={t(`superAdmin.${key}Price`)} aria-label={`${t(`subscription.modules.${m.code}`)}: ${t(`superAdmin.${key}Price`)}`} value={m[key]} onChange={(value) => patchModule(m.code, key === 'monthly' ? { monthly: value, yearly: yearlyFor(m.monthly, value, m.yearly) } : { yearly: value })} />
              ))}
            </li>
          ))}
        </ul>
      </Card>
      <Button type="submit" className="self-start" disabled={!valid || busy}>{busy ? t('common.saving') : t('superAdmin.savePrices')}</Button>
    </form>
  )
}
