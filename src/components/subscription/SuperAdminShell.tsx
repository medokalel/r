import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { BuildingsIcon, CrownIcon, ReceiptIcon, TicketDiscountIcon } from '@/components/icons'
import { CabShell } from '@/components/layout/CabLayout'
import { LanguageToggle } from '@/components/ui/LanguageToggle'
import { SUPER_ADMIN_COUPONS, SUPER_ADMIN_HOME, SUPER_ADMIN_INVOICES, SUPER_ADMIN_PLANS } from '@/lib/subscription/access'

const ITEMS = [
  { icon: BuildingsIcon, labelKey: 'superAdmin.cabs', href: SUPER_ADMIN_HOME },
  { icon: CrownIcon, labelKey: 'superAdmin.plans', href: SUPER_ADMIN_PLANS },
  { icon: TicketDiscountIcon, labelKey: 'superAdmin.coupons.title', href: SUPER_ADMIN_COUPONS },
  { icon: ReceiptIcon, labelKey: 'superAdmin.invoices.title', href: SUPER_ADMIN_INVOICES },
]

/** The CAB's page frame with the Super Admin's own menu. */
export function SuperAdminShell({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useTranslation()
  return (
    <CabShell items={ITEMS}>
      <header className="flex shrink-0 items-center gap-4 border-b-2 border-[#ececec] bg-white px-3 py-3 sm:px-5 sm:py-4">
        <img src="/casco-logo.svg" alt={t('common.appName')} className="h-12 w-auto md:hidden" />
        <h1 className="min-w-0 truncate text-h3-semi text-primary">{title}</h1>
        <div className="ms-auto shrink-0"><LanguageToggle variant="icon" showChevron={false} /></div>
      </header>
      <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">{children}</main>
    </CabShell>
  )
}
