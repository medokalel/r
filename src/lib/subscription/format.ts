import { useTranslation } from 'react-i18next'
import type { BillingPeriod } from '@/lib/api/subscriptionApi'

export function useSubscriptionFormat() {
  const { t, i18n } = useTranslation()
  const locale = i18n.language.startsWith('ar') ? 'ar-EG-u-nu-latn' : 'en-GB'
  return {
    date: (iso: string | null | undefined) => (iso ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(iso)) : '—'),
    price: (p: { price: number; currency: string; billingPeriod: BillingPeriod }) =>
      `${new Intl.NumberFormat('en-US', { minimumFractionDigits: p.price % 1 ? 2 : 0, maximumFractionDigits: 2 }).format(p.price)} ${p.currency} / ${t(`subscription.per.${p.billingPeriod}`)}`,
    limit: (n: number | null) => (n === null ? t('subscription.unlimited') : String(n)),
  }
}
