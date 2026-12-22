import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface FieldErrorProps {
  id?: string
  children?: ReactNode
  className?: string
}

export function FieldError({ id, children, className }: FieldErrorProps) {
  if (!children) return null
  return (
    <p
      id={id}
      role="alert"
      className={cn('mt-1.5 flex items-center gap-1.5 text-[12px] font-semibold text-error-600', className)}
    >
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        className="size-3.5 shrink-0"
        aria-hidden
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7.5v5.5M12 16.5v.01" strokeLinecap="round" />
      </svg>
      <span>{children}</span>
    </p>
  )
}
