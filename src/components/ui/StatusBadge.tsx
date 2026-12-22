import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export type StatusBadgeTone = 'success' | 'warning' | 'error' | 'info' | 'neutral'

const BADGE_TONES: Record<StatusBadgeTone, string> = {
  success: 'bg-success-50 text-success-700',
  warning: 'bg-warning-50 text-warning-700',
  error: 'bg-error-50 text-error-600',
  info: 'bg-primary-subtle text-primary',
  neutral: 'bg-neutral-50 text-neutral-700',
}

export interface StatusBadgeProps {
  tone?: StatusBadgeTone
  children: ReactNode
  className?: string
}

export function StatusBadge({ tone = 'neutral', children, className }: StatusBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-xs px-2.5 py-0.5 text-[12px] font-semibold',
        BADGE_TONES[tone],
        className,
      )}
    >
      <span className="size-1.5 shrink-0 rounded-full bg-current" aria-hidden />
      <span>{children}</span>
    </span>
  )
}
