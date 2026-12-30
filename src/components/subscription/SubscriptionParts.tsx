/** Small pieces shared by the CAB's plan pages and the Super Admin's pages. */
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { LanguageToggle } from '@/components/ui/LanguageToggle'
import { StatusBadge, type StatusBadgeTone } from '@/components/ui/StatusBadge'
import { useDirection } from '@/context/DirectionContext'
import {
  AddCircleIcon, AppIcon, CertificateBadgeIcon, DashboardIcon, GlobeIcon, HeadsetIcon, LockIcon, SettingsIcon, SuccessCircleIcon, TaskSquareIcon, UserIcon, UsersIcon,
  type AppIconComponent,
} from '@/components/icons'
import { priceFor, type BillingPeriod, type Limits, type Plan, type Selection } from '@/lib/api/subscriptionApi'
import { clearAuthSession } from '@/lib/authStorage'
import { ROUTES } from '@/lib/routes'
import { allModules, isSoon, type CatalogueModule } from '@/lib/subscription/access'
import { useSubscriptionFormat } from '@/lib/subscription/format'
import { cn } from '@/lib/utils'

const TONES: Record<string, StatusBadgeTone> = {
  PENDING_PLAN: 'neutral', PENDING_REVIEW: 'warning', PENDING: 'warning', REJECTED: 'error',
  ACTIVE_ONBOARDING: 'info', SCHEDULED: 'info', ACTIVE: 'success', APPROVED: 'success', ENDED: 'error', DEACTIVATED: 'error', EXPIRED: 'neutral', USED_UP: 'neutral',
}
export function StatusPill({ status, className }: { status: string; className?: string }) {
  const { t } = useTranslation()
  return <StatusBadge tone={TONES[status]} className={className}>{t(`subscription.status.${status}`)}</StatusBadge>
}

/** `icon`, `hint` and `action` give the heading the form of the other iCASCO settings pages. */
export function Card({ title, icon, hint, action, children, className }: { title?: string; icon?: AppIconComponent; hint?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('min-w-0 rounded-[var(--radius-md)] border border-[#ececec] bg-white p-5', className)}>
      {title && (
        <div className={cn('mb-5 flex flex-wrap items-center gap-3', !icon && '-mx-5 border-b border-neutral-100 px-5 pb-4')}>
          {icon && <IconTile icon={icon} />}
          <div className="min-w-0 flex-1">
            <h2 className="text-body-2-semibold text-neutral-900">{title}</h2>
            {hint && <p className="mt-0.5 text-[13px] text-neutral-500">{hint}</p>}
          </div>
          {action && <div className="max-sm:w-full">{action}</div>}
        </div>
      )}
      {children}
    </section>
  )
}

export function IconTile({ icon }: { icon: AppIconComponent }) {
  return <span className="grid size-11 shrink-0 place-items-center rounded-[12px] bg-[#f3f5ff] text-primary"><AppIcon icon={icon} size={22} /></span>
}

const GROUP_ICONS: Record<string, AppIconComponent> = {
  customerCommercial: UsersIcon, auditOperations: TaskSquareIcon, certification: CertificateBadgeIcon, peoplePortals: UserIcon, insights: DashboardIcon, administration: SettingsIcon, extra: AddCircleIcon,
}

/** The name of a group `groupModules` returns, as in the CAB's menu. */
export function GroupName({ group }: { group: string }) {
  const { t } = useTranslation()
  return <><AppIcon icon={GROUP_ICONS[group]} size={16} />{t(group === 'extra' ? 'superAdmin.extraModules' : `cab.sidebar.groups.${group}`)}</>
}

const LIMIT_ICONS: Record<string, AppIconComponent> = { teamLimit: UsersIcon, certificateLimit: CertificateBadgeIcon, iafApiCalls: GlobeIcon, supportHours: HeadsetIcon }
/** The four limits of a plan. */
export function LimitGrid({ limits }: { limits: Limits }) {
  const format = useSubscriptionFormat()
  return (
    <dl className="grid grid-cols-2 gap-x-3 gap-y-4 rounded-[12px] bg-[#f9fafc] p-4">
      {format.limits(limits).map(({ key, label, value }) => (
        <div key={key} className="flex min-w-0 items-start gap-2">
          <AppIcon icon={LIMIT_ICONS[key]} size={18} className="mt-0.5 shrink-0 text-primary" />
          <div className="min-w-0">
            <dt className="text-caption text-neutral-600">{label}</dt>
            <dd className="text-body-sm font-semibold text-neutral-900">{value}</dd>
          </div>
        </div>
      ))}
    </dl>
  )
}

/** A module's name, marked when it is not ready yet. */
export function ModuleName({ code }: { code: string }) {
  const { t } = useTranslation()
  return (
    <span className="inline-flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
      <span className="min-w-0 break-words">{t(`subscription.modules.${code}`)}</span>
      {isSoon(code) && <span className="whitespace-nowrap rounded-full bg-neutral-50 px-2 py-0.5 text-[10px] font-medium text-neutral-600">{t('subscription.soon')}</span>}
    </span>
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

/** One choice of a few, as pills. `joined` puts them in one frame, like the monthly/yearly switch. */
export function Pills<T extends string>({ label, name, options, value, onChange, joined }: { label: string; name: string; options: { value: T; label: string }[]; value: T | null; onChange: (value: T) => void; joined?: boolean }) {
  return (
    <div role="radiogroup" aria-label={label} className={cn('inline-flex max-w-full flex-wrap', joined ? 'rounded-full border border-neutral-200 bg-neutral-25 p-1' : 'gap-2')}>
      {options.map((option) => (
        <label
          key={option.value}
          className={cn(
            'relative cursor-pointer rounded-full px-4 py-1.5 text-body-sm font-medium transition-colors focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-2',
            !joined && 'border',
            value === option.value ? 'border-primary bg-primary text-white' : 'border-neutral-200 text-neutral-700 hover:border-primary hover:text-primary',
          )}
        >
          <input type="radio" name={name} className="absolute inset-0 size-full cursor-pointer opacity-0" checked={value === option.value} onChange={() => onChange(option.value)} />
          {option.label}
        </label>
      ))}
    </div>
  )
}

export function PeriodSwitch({ name, value, onChange }: { name: string; value: BillingPeriod; onChange: (period: BillingPeriod) => void }) {
  const { t } = useTranslation()
  return (
    <Pills
      joined
      name={name}
      label={t('subscription.billingCycle')}
      value={value}
      onChange={onChange}
      options={(['MONTHLY', 'YEARLY'] as const).map((period) => ({ value: period, label: t(`subscription.cycle.${period}`) }))}
    />
  )
}

/** How much of a limit is used: amber from 80 %. */
export function UsageMeter({ label, used, limit }: { label: string; used: number; limit: number | null }) {
  const { t } = useTranslation()
  const ratio = limit === null ? 0 : limit ? Math.min(1, used / limit) : 1
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-2 text-body-sm">
        <span className="font-medium text-neutral-800">{label}</span>
        <span className="shrink-0 text-neutral-600">{limit === null ? `${used} (${t('subscription.unlimited')})` : <bdi dir="ltr">{`${used} / ${limit}`}</bdi>}</span>
      </div>
      {limit !== null && (
        <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={Math.min(used, limit)} className="mt-1.5 h-2 overflow-hidden rounded-full bg-neutral-100">
          <div className={cn('h-full rounded-full transition-[width]', ratio >= 0.8 ? 'bg-[#d97706]' : 'bg-primary')} style={{ width: `${ratio * 100}%` }} />
        </div>
      )}
    </div>
  )
}

/** Modules with a green check, or a lock for the ones that are not in `included`. */
export function ModuleList({ codes, included = codes, strike }: { codes: string[]; included?: string[]; strike?: boolean }) {
  const { t } = useTranslation()
  return (
    <ul className="flex flex-col gap-1.5">
      {codes.map((code) => {
        const has = included.includes(code)
        return (
          <li key={code} className={cn('flex items-center gap-2 text-body-sm', has ? 'text-neutral-800' : 'text-neutral-500')}>
            {has ? <SuccessCircleIcon size={16} className="shrink-0 text-success-600" aria-hidden /> : <LockIcon size={16} className="shrink-0 text-neutral-400" aria-hidden />}
            <span className={cn(!has && strike && 'line-through decoration-neutral-300')}>
              <ModuleName code={code} />
              {!has && <span className="sr-only"> ({t('subscription.notIncluded')})</span>}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

/** A plan as the CAB sees it: name, price, limits and modules. */
export function PlanSummary({ plan, currency, period, catalogue }: { plan: Plan; currency: string; period: BillingPeriod; catalogue: CatalogueModule[] }) {
  const { t } = useTranslation()
  const format = useSubscriptionFormat()
  const price = priceFor(plan, period)
  return (
    <div className="relative flex flex-col gap-4">
      <div>
        <h3 className="text-body-lg font-semibold text-neutral-900">{plan.name}</h3>
        {plan.description && <p className="mt-1 text-body-sm text-neutral-600">{plan.description}</p>}
      </div>
      <div>
        {price ? (
          <p className="text-[28px] font-bold leading-tight text-neutral-900">
            {format.money(price, currency)} <span className="text-body-sm font-medium text-neutral-600">/ {t(`subscription.per.${period}`)}</span>
          </p>
        ) : (
          <p className="text-body-sm font-medium text-neutral-600">{t(`subscription.notSold.${period}`)}</p>
        )}
        {price && period === 'YEARLY' && <p className="text-caption text-neutral-600">{t('subscription.equalsMonthly', { price: format.money(Number(price) / 12, currency) })}</p>}
      </div>
      <LimitGrid limits={plan} />
      <ModuleList codes={allModules(catalogue)} included={plan.modules} strike />
    </div>
  )
}

/** The amount to pay, above the payment form. */
export function PayBox({ label, total, children }: { label: string; total: ReactNode; children?: ReactNode }) {
  return (
    <div className="rounded-[var(--radius-sm)] bg-primary-50 p-4 text-caption text-neutral-600">
      <p>{label}</p>
      <p className="text-[28px] font-bold leading-tight text-neutral-900">{total}</p>
      {children}
    </div>
  )
}

/** Every price of a selection, and what is paid for one period. */
export function PriceBox({ selection }: { selection: Selection }) {
  const { t } = useTranslation()
  const format = useSubscriptionFormat()
  const money = (amount: string) => <span className="shrink-0">{format.money(amount, selection.currency)}</span>
  const { billingPeriod: period, total, coupon } = selection
  const net = Number(selection.subtotal) - Number(coupon?.discount ?? 0)
  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-1.5 text-body-sm text-neutral-800">
        {selection.items.map((item) => (
          <li key={item.kind === 'MODULE' ? item.code : item.kind} className="flex justify-between gap-3">
            <span className="min-w-0">
              {item.kind === 'PLAN' && item.name}
              {item.kind === 'MODULE' && t(`subscription.modules.${item.code}`)}
              {item.kind === 'MEMBERS' && t('subscription.extraMembersLine', { quantity: item.quantity, price: format.money(item.unitPrice, selection.currency) })}
            </span>
            {money(item.amount)}
          </li>
        ))}
        <li className="mt-1 flex justify-between gap-3 border-t border-neutral-100 pt-2 font-semibold text-neutral-900">
          <span>{t(`subscription.totalPer.${period}`)}</span>
          {money(selection.subtotal)}
        </li>
        {coupon && (
          <li className="flex justify-between gap-3 font-medium text-success-700">
            <span className="min-w-0 break-words">{t('subscription.coupon.line', { code: `\u2066${coupon.code}\u2069`, percent: coupon.percent })}</span>
            {money(`-${coupon.discount}`)}
          </li>
        )}
      </ul>
      <PayBox label={t(coupon ? 'subscription.coupon.youPay' : `subscription.youPay.${period}`)} total={money(total)}>
        {Number(selection.vatRate) > 0 && (
          <p>
            {t('subscription.vatLine', { amount: format.money(net, selection.currency), vat: format.money(selection.vatAmount, selection.currency), rate: Number(selection.vatRate) })}
          </p>
        )}
        {coupon && <p>{t('subscription.coupon.once')}</p>}
        {period === 'YEARLY' && <p>{t('subscription.equalsMonthly', { price: format.money(Number(total) / 12, selection.currency) })}</p>}
      </PayBox>
    </div>
  )
}

/** Everything a CAB asked for: shown before it uploads the receipt, and to the Super Admin who checks it. */
export function SelectionSummary({ selection }: { selection: Selection }) {
  const { t } = useTranslation()
  const format = useSubscriptionFormat()
  return (
    <div className="flex flex-col gap-5">
      <Facts
        items={[
          [t('subscription.plan'), format.planName(selection)],
          ...(selection.basePlanName ? [[t('subscription.startedFrom'), selection.basePlanName] as [string, string]] : []),
          [t('subscription.billingCycle'), t(`subscription.cycle.${selection.billingPeriod}`)],
          ...format.limits(selection).map(({ label, value }) => [label, value] as [string, string]),
        ]}
      />
      <div>
        <p className="mb-1.5 text-[12px] text-neutral-500">{t('subscription.modulesCount', { n: selection.modules.length })}</p>
        <ModuleChips codes={selection.modules} />
      </div>
      <PriceBox selection={selection} />
    </div>
  )
}

export function ModuleChips({ codes }: { codes: string[] }) {
  return (
    <ul className="flex flex-wrap gap-1.5">
      {codes.map((code) => (
        <li key={code} className="inline-flex items-center gap-1 rounded-full bg-neutral-50 px-2.5 py-1 text-caption text-neutral-700">
          <SuccessCircleIcon size={14} className="shrink-0 text-success-600" aria-hidden />
          <ModuleName code={code} />
        </li>
      ))}
    </ul>
  )
}

/** Page frame without the CAB menu, for a CAB that has no access yet. */
export function PlainShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const { dir } = useDirection()
  const navigate = useNavigate()
  return (
    <div dir={dir} className="flex min-h-screen flex-col bg-[#f9fafc]">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-neutral-100 bg-white px-5 py-3">
        <img src="/casco-logo.svg" alt={t('common.appName')} className="h-12 w-auto object-contain" />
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
