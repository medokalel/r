/** Small pieces shared by the CAB's plan pages and the Super Admin's pages. */
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { LanguageToggle } from '@/components/ui/LanguageToggle'
import { StatusBadge, type StatusBadgeTone } from '@/components/ui/StatusBadge'
import { useDirection } from '@/context/DirectionContext'
import type { Plan } from '@/lib/api/subscriptionApi'
import { clearAuthSession } from '@/lib/authStorage'
import { ROUTES } from '@/lib/routes'
import { useSubscriptionFormat } from '@/lib/subscription/format'
import { cn } from '@/lib/utils'

const TONES: Record<string, StatusBadgeTone> = {
  PENDING_PLAN: 'neutral', PENDING_REVIEW: 'warning', PENDING: 'warning', REJECTED: 'error',
  ACTIVE_ONBOARDING: 'info', SCHEDULED: 'info', ACTIVE: 'success', APPROVED: 'success', ENDED: 'error',
}
export function StatusPill({ status }: { status: string }) {
  const { t } = useTranslation()
  return <StatusBadge tone={TONES[status]}>{t(`subscription.status.${status}`)}</StatusBadge>
}

export function Card({ title, children, className }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn('min-w-0 rounded-[var(--radius-md)] border border-neutral-100 bg-white p-5', className)}>
      {title && <h2 className="mb-4 text-body-2-semibold text-neutral-900">{title}</h2>}
      {children}
    </section>
  )
}

export function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-[12px] text-neutral-500">{label}</dt>
          <dd className="mt-0.5 break-words text-body-3-medium text-neutral-900">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** The modules of a plan; a module's features are named beside it. */
export function ModuleList({ modules }: { modules: string[] }) {
  const { t } = useTranslation()
  // a feature is named after its module (CLIENTS_IMPORT), and the module is always in the list with it
  const main = modules.filter((code) => !modules.some((other) => code.startsWith(`${other}_`)))
  return (
    <ul className="flex flex-col gap-2">
      {main.map((code) => {
        const features = modules.filter((f) => !main.includes(f) && f.startsWith(`${code}_`))
        return (
          <li key={code} className="flex items-start gap-2 text-body-3 text-neutral-800">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="mt-1 shrink-0 text-success-600" aria-hidden>
              <path d="M5 12.5l4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="min-w-0">
              {t(`subscription.modules.${code}`)}
              {features.length > 0 && <span className="block text-[12px] text-neutral-500">{features.map((f) => t(`subscription.modules.${f}`)).join(' · ')}</span>}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

export function PlanSummary({ plan }: { plan: Plan }) {
  const { t } = useTranslation()
  const format = useSubscriptionFormat()
  return (
    <>
      <h3 className="text-body-1-semibold text-neutral-900">{plan.name}</h3>
      {plan.description && <p className="mt-1 text-body-3 text-neutral-500">{plan.description}</p>}
      <p className="mt-3 text-[20px] font-bold text-neutral-900">{format.price(plan)}</p>
      <p className="mb-4 mt-2 text-body-3 text-neutral-600">
        {t('subscription.teamMembers')}: {format.limit(plan.teamLimit)} · {t('subscription.certificates')}: {format.limit(plan.certificateLimit)}
      </p>
      <ModuleList modules={plan.modules} />
    </>
  )
}

/** Page frame without the CAB menu: for a CAB that has no access yet, and for the Super Admin. */
export function PlainShell({ children, nav }: { children: ReactNode; nav?: ReactNode }) {
  const { t } = useTranslation()
  const { dir } = useDirection()
  const navigate = useNavigate()
  return (
    <div dir={dir} className="flex min-h-screen flex-col bg-[#f9fafc]">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-neutral-100 bg-white px-5 py-3">
        <img src="/casco-logo.svg" alt={t('common.appName')} className="h-12 w-auto object-contain" />
        {nav}
        <div className="ms-auto flex items-center gap-3">
          <LanguageToggle variant="icon" />
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              clearAuthSession()
              navigate(ROUTES.login, { replace: true })
            }}
          >
            {t('nav.logout')}
          </Button>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col gap-5 px-5 py-8">{children}</main>
    </div>
  )
}
