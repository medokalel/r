import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * Small titled stat card — was private to MultiSiteRulePreview, lifted out
 * here so ReviewConfirmStep (Key Information Summary cards) reuses the same
 * component instead of redefining it.
 */
export function Card({ title, children, highlight }: { title: string; children: ReactNode; highlight?: boolean }) {
  return (
    <div
      className={cn(
        'rounded-[var(--radius-md)] border p-4',
        highlight ? 'border-dashed border-primary/40 bg-[#f3f6fd]' : 'border-[#ececec] bg-white'
      )}
    >
      <p className="text-[13px] text-neutral-500">{title}</p>
      <div className="mt-1.5">{children}</div>
    </div>
  )
}

export type BadgeTone = 'green' | 'red' | 'neutral' | 'blue' | 'amber'

export function Badge({ tone, children }: { tone: BadgeTone; children: ReactNode }) {
  return (
    <span
      className={cn(
        'inline-flex items-center justify-center gap-1.5 rounded-xs px-2.5 py-0.5 text-[12px] font-semibold whitespace-nowrap',
        tone === 'green' && 'bg-success-50 text-success-700',
        tone === 'red' && 'bg-error-50 text-error-600',
        tone === 'neutral' && 'bg-neutral-50 text-neutral-700',
        tone === 'blue' && 'bg-primary-subtle text-primary',
        tone === 'amber' && 'bg-warning-50 text-warning-700'
      )}
    >
      <span className="size-1.5 shrink-0 rounded-full bg-current" aria-hidden />
      <span>{children}</span>
    </span>
  )
}

export function ReadOnlyField({
  label,
  children,
  className,
}: {
  label: string
  children?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('min-w-0', className)}>
      <p className="text-[12px] font-medium text-neutral-500">{label}</p>
      <div className="mt-1 break-words text-[14px] font-semibold text-neutral-900">{children || '—'}</div>
    </div>
  )
}

export function SectionCard({
  title,
  action,
  children,
  className,
}: {
  title: string
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cn('rounded-[var(--radius-md)] border border-[#ececec] bg-white p-5', className)}>
      <div className="mb-4 flex items-center justify-between gap-2">
        <h3 className="text-body-1-medium text-neutral-900">{title}</h3>
        {action}
      </div>
      {children}
    </div>
  )
}

export function CalloutCard({
  tone,
  icon,
  title,
  children,
}: {
  tone: 'blue' | 'amber' | 'green' | 'red'
  icon: ReactNode
  title: string
  children: ReactNode
}) {
  return (
    <div
      role={tone === 'red' ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-3 rounded-card border px-4 py-3.5',
        tone === 'blue' && 'border-[#c8d3f3] bg-primary-subtle text-primary',
        tone === 'amber' && 'border-warning-200 bg-warning-50 text-warning-700',
        tone === 'green' && 'border-success-200 bg-success-50 text-success-700',
        tone === 'red' && 'border-error-200 bg-error-50 text-error-600'
      )}
    >
      <span className="flex size-7 shrink-0 items-center justify-center rounded-sm bg-white">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-bold leading-[1.45]">{title}</p>
        <p className="mt-0.5 text-[13px] leading-[1.6] text-neutral-700">{children}</p>
      </div>
    </div>
  )
}
