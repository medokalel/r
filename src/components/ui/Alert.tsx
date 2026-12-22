import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export type AlertTone = 'error' | 'warning' | 'success' | 'info'

const TONES: Record<AlertTone, { wrap: string; text: string }> = {
  error: {
    wrap: 'bg-error-50 border-error-200',
    text: 'text-error-600',
  },
  warning: {
    wrap: 'bg-warning-50 border-warning-200',
    text: 'text-warning-700',
  },
  success: {
    wrap: 'bg-success-50 border-success-200',
    text: 'text-success-700',
  },
  info: {
    wrap: 'bg-primary-subtle border-[#c8d3f3]',
    text: 'text-primary',
  },
}

function AlertIcon({ tone }: { tone: AlertTone }) {
  if (tone === 'success') {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <circle cx="12" cy="12" r="9" />
        <path d="M8 12.5l2.8 2.8L16 9.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  }
  if (tone === 'warning') {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <path d="M12 3.5L2.8 19.5h18.4L12 3.5z" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M12 10v4.5M12 17.5v.01" strokeLinecap="round" />
      </svg>
    )
  }
  if (tone === 'info') {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v5.5M12 7.5v.01" strokeLinecap="round" />
      </svg>
    )
  }
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5v5.5M12 16.5v.01" strokeLinecap="round" />
    </svg>
  )
}

export interface AlertProps {
  tone?: AlertTone
  title: ReactNode
  children?: ReactNode
  actions?: ReactNode
  className?: string
}

export function Alert({ tone = 'info', title, children, actions, className }: AlertProps) {
  const style = TONES[tone]
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn('flex items-start gap-3 rounded-card border px-4 py-3.5', style.wrap, className)}
    >
      <span
        className={cn('flex size-7 shrink-0 items-center justify-center rounded-sm bg-white', style.text)}
        aria-hidden
      >
        <AlertIcon tone={tone} />
      </span>
      <div className="min-w-0 flex-1">
        <p className={cn('text-[14px] font-bold leading-[1.45]', style.text)}>{title}</p>
        {children && <div className="mt-0.5 text-[13px] leading-[1.6] text-neutral-700">{children}</div>}
        {actions && <div className="mt-2.5 flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  )
}
