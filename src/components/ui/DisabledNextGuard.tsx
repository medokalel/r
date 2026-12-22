import type { ReactNode } from 'react'
import { HIGHLIGHT_EVENT } from '@/lib/errorMessages'

/** Wraps a Next/Continue button: while it is disabled, clicking it shows what is still missing (see ValidationFocus). */
export function DisabledNextGuard({ disabled, className, children }: { disabled?: boolean; className?: string; children: ReactNode }) {
  return (
    <div
      className={`[&>button:disabled]:pointer-events-none ${className ?? ''}`}
      onClick={disabled ? () => window.dispatchEvent(new Event(HIGHLIGHT_EVENT)) : undefined}
    >
      {children}
    </div>
  )
}
