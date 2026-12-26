import { useTranslation } from 'react-i18next'
import type { BillingPeriod } from '@/lib/api/subscriptionApi'

export function useSubscriptionFormat() {
  const { t, i18n } = useTranslation()
  const locale = i18n.language.startsWith('ar') ? 'ar-EG-u-nu-latn' : 'en-GB'
  // isolated left to right, so "$5.00" keeps its shape inside Arabic text
  const money = (amount: string | number, currency: string) => `\u2066${new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(Number(amount))}\u2069`
  return {
    date: (iso: string | null | undefined) => (iso ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(iso)) : '—'),
    money,
    price: (p: { price: string; currency: string; billingPeriod: BillingPeriod }) => `${money(p.price, p.currency)} / ${t(`subscription.per.${p.billingPeriod}`)}`,
    limit: (n: number | null) => (n === null ? t('subscription.unlimited') : String(n)),
    /** A custom plan has no name of its own. */
    planName: (s: { planId: string | null; planName: string }) => (s.planId ? s.planName : t('subscription.customPlan')),
  }
}

/** What a price field may hold: nothing (not sold), or an amount with up to two decimals. */
export const isPrice = (text: string) => /^(\d{1,10}(\.\d{1,2})?)?$/.test(text.trim())
export const toPrice = (text: string) => text.trim() || null

const twelveMonths = (monthly: string) => (monthly.trim() && Number(monthly) >= 0 ? (Math.round(Number(monthly) * 1200) / 100).toFixed(2) : '')
/** The yearly price is 12 months of the monthly one, until someone writes another amount. */
export const yearlyFor = (oldMonthly: string, monthly: string, yearly: string) =>
  !yearly.trim() || yearly === twelveMonths(oldMonthly) ? twelveMonths(monthly) : yearly
