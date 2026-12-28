import { useTranslation } from 'react-i18next'
import type { BillingPeriod, Limits } from '@/lib/api/subscriptionApi'

/** The month by its name: Arabic dates in numbers change their order next to other text. */
const DAY = { day: 'numeric', month: 'short', year: 'numeric' } as const

export function useSubscriptionFormat() {
  const { t, i18n } = useTranslation()
  const locale = i18n.language.startsWith('ar') ? 'ar-EG-u-nu-latn' : 'en-GB'
  // isolated left to right, so "$5.00" keeps its shape inside Arabic text
  const money = (amount: string | number, currency: string) => `\u2066${new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(Number(amount))}\u2069`
  const limit = (n: number | null) => (n === null ? t('subscription.unlimited') : String(n))
  const monthly = (n: number | null, text: string) => (n === 0 ? t('subscription.none') : n === null ? limit(n) : text)
  return {
    date: (iso: string | null | undefined) => (iso ? new Intl.DateTimeFormat(locale, DAY).format(new Date(iso)) : '—'),
    dateTime: (iso: string) => new Intl.DateTimeFormat(locale, { ...DAY, hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(iso)),
    money,
    /** "in 12 days", in the reader's language */
    inDays: (iso: string) => new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(Math.max(0, Math.ceil((Date.parse(iso) - Date.now()) / 86_400_000)), 'day'),
    /** How much of a period is behind us, 0 to 100. */
    elapsed: (start: string, end: string) => Math.min(100, Math.max(0, Math.round(((Date.now() - Date.parse(start)) / (Date.parse(end) - Date.parse(start))) * 100))),
    price: (p: { price: string; currency: string; billingPeriod: BillingPeriod }) => `${money(p.price, p.currency)} / ${t(`subscription.per.${p.billingPeriod}`)}`,
    limit,
    /** The four limits of a plan, ready to show. A request from before one existed does not have it. */
    limits: ({ teamLimit, certificateLimit, iafApiCalls, supportHours }: Limits) => [
      { key: 'teamLimit', label: t('subscription.teamMembers'), value: limit(teamLimit) },
      { key: 'certificateLimit', label: t('subscription.certificates'), value: limit(certificateLimit) },
      ...(iafApiCalls === undefined ? [] : [{ key: 'iafApiCalls', label: t('subscription.iafApiCalls'), value: monthly(iafApiCalls, String(iafApiCalls)) }]),
      ...(supportHours === undefined ? [] : [{ key: 'supportHours', label: t('subscription.support'), value: monthly(supportHours, t(supportHours === 1 ? 'subscription.hour' : 'subscription.hours', { n: supportHours })) }]),
    ],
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

/** What paying yearly saves over 12 monthly payments; 0 when one of them is not sold or nothing is saved. */
export const yearlySaving = (monthly: string | number | null, yearly: string | number | null) =>
  monthly === null || yearly === null ? 0 : Math.max(0, Math.round((Number(monthly) * 12 - Number(yearly)) * 100) / 100)
