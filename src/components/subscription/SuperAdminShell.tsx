import type { ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { PlainShell } from '@/components/subscription/SubscriptionParts'
import { SUPER_ADMIN_HOME, SUPER_ADMIN_PLANS } from '@/lib/subscription/access'
import { cn } from '@/lib/utils'

export function SuperAdminShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const link = ({ isActive }: { isActive: boolean }) =>
    cn('rounded-[var(--radius-sm)] px-3 py-2 text-[14px] font-medium', isActive ? 'bg-primary-subtle text-primary' : 'text-neutral-600 hover:text-primary')
  return (
    <PlainShell
      nav={
        <nav className="flex flex-wrap gap-1" aria-label={t('superAdmin.title')}>
          <NavLink to={SUPER_ADMIN_HOME} className={link}>{t('superAdmin.cabs')}</NavLink>
          <NavLink to={SUPER_ADMIN_PLANS} className={link}>{t('superAdmin.plans')}</NavLink>
        </nav>
      }
    >
      {children}
    </PlainShell>
  )
}
