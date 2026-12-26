/**
 * The small pieces the My subscription page is built from: the section card,
 * the usage meter, the checkbox, the currency picker, the dialog and the status
 * pill. They follow the product design the page was ported from, so they live
 * next to the page rather than in the shared kit.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { cn } from '@/lib/utils'

const BUTTON_BASE =
  'inline-flex items-center justify-center whitespace-nowrap rounded-md font-semibold transition-[background-color,color,border-color,transform] duration-150 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 active:scale-[0.97] disabled:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2'

const PRIMARY_TONE =
  'bg-primary !text-white hover:bg-primary-hover active:bg-primary-hover disabled:bg-primary disabled:hover:bg-primary'
const OUTLINE_TONE =
  'bg-white text-primary border border-primary hover:bg-primary-50 hover:text-primary-hover active:bg-primary-50 active:text-primary-hover disabled:bg-white disabled:text-primary'

export const btnPrimary = (className?: string) =>
  cn(BUTTON_BASE, PRIMARY_TONE, 'h-14 gap-3 px-6 py-2.5 text-body', className)
export const btnOutline = (className?: string) =>
  cn(BUTTON_BASE, OUTLINE_TONE, 'h-14 gap-3 px-6 py-2.5 text-body', className)
export const btnPrimarySm = (className?: string) =>
  cn(BUTTON_BASE, PRIMARY_TONE, 'h-9 gap-2 px-3 text-body-sm', className)
export const btnOutlineSm = (className?: string) =>
  cn(BUTTON_BASE, OUTLINE_TONE, 'h-9 gap-2 px-3 text-body-sm', className)

export function SectionCard({
  title,
  children,
  id,
  className,
  action,
}: {
  title: string
  children: ReactNode
  id?: string
  className?: string
  action?: ReactNode
}) {
  return (
    <section id={id} className={cn('min-w-0 rounded-lg border border-neutral-100 bg-white', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 px-5 py-4">
        <h2 className="text-body font-semibold text-neutral-900">{title}</h2>
        {action}
      </div>
      <div className="p-5">{children}</div>
    </section>
  )
}

export function UsageMeter({ label, used, limit, unknown = false }: { label: string; used: number; limit: number | null; unknown?: boolean }) {
  const max = limit ?? used
  const ratio = limit ? Math.min(1, used / Math.max(1, limit)) : 0
  const tone = !limit ? 'bg-success-500' : ratio >= 0.8 ? 'bg-warning-500' : 'bg-primary'
  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="truncate text-body-sm font-medium text-neutral-800">{label}</span>
        <span className="shrink-0 text-body-sm text-neutral-600" dir="ltr">
          {unknown ? '—' : used} / {limit ?? '∞'}
        </span>
      </div>
      <div
        className="h-2 w-full overflow-hidden rounded-full bg-neutral-100"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={unknown ? 0 : used}
      >
        <div
          className={cn('h-full rounded-full transition-[width] duration-500', tone)}
          style={{ width: `${unknown ? 0 : Math.round(ratio * 100)}%` }}
        />
      </div>
    </div>
  )
}

export function Checkbox({
  checked,
  indeterminate = false,
  onChange,
  ariaLabel,
}: {
  checked: boolean
  indeterminate?: boolean
  onChange: () => void
  ariaLabel: string
}) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate && !checked
  }, [indeterminate, checked])
  return (
    <span className="relative inline-flex size-5 shrink-0">
      <input
        ref={ref}
        type="checkbox"
        checked={checked}
        onChange={onChange}
        aria-label={ariaLabel}
        aria-checked={indeterminate && !checked ? 'mixed' : checked}
        className="peer absolute inset-0 size-full cursor-pointer opacity-0"
      />
      <span
        aria-hidden="true"
        className={cn(
          'flex size-full items-center justify-center rounded-sm border transition-colors',
          checked || indeterminate
            ? 'border-primary bg-primary text-white'
            : 'border-neutral-300 bg-white',
          'peer-focus-visible:ring-2 peer-focus-visible:ring-primary-500 peer-focus-visible:ring-offset-1',
        )}
      >
        {checked ? (
          <svg width="11" height="8" viewBox="0 0 11 8" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M3.64 7.84 0.16 4.36a0.54 0.54 0 0 1 0-0.76l0.76-0.76a0.54 0.54 0 0 1 0.76 0L4.02 5.19 9.05 0.16a0.54 0.54 0 0 1 0.76 0l0.76 0.76a0.54 0.54 0 0 1 0 0.76L4.4 7.84a0.54 0.54 0 0 1-0.76 0Z" fill="currentColor" />
          </svg>
        ) : indeterminate ? (
          <span className="h-0.5 w-2.5 rounded-full bg-white" />
        ) : null}
      </span>
    </span>
  )
}

export function Select({
  value,
  options,
  onChange,
  label,
  className,
}: {
  value: string
  options: { value: string; label: string }[]
  onChange: (value: string) => void
  label: string
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (event: MouseEvent) => {
      if (host.current && !host.current.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])
  return (
    <div ref={host} className={cn('space-y-2', className)}>
      <label className="text-caption font-medium leading-[1.6] text-text-secondary">{label}</label>
      <div className="relative">
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-label={label}
          dir="ltr"
          onClick={() => setOpen((current) => !current)}
          className="flex h-14 w-full items-center justify-between gap-2 rounded-md border border-border-strong bg-white px-4 text-body text-text-primary focus:border-border-focus focus:outline-none"
        >
          <span>{options.find((option) => option.value === value)?.label ?? value}</span>
          <svg xmlns="http://www.w3.org/2000/svg" width="10" height="5" viewBox="0 0 10 5" fill="none" className="shrink-0 text-neutral-900" aria-hidden="true">
            <path d="M5 5L0 0H10L5 5Z" fill="currentColor" />
          </svg>
        </button>
        {open && (
          <ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-md border border-neutral-200 bg-white py-1 shadow-card">
            {options.map((option) => (
              <li key={option.value}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(option.value)
                    setOpen(false)
                  }}
                  className={cn(
                    'block w-full px-4 py-2 text-start text-body-sm hover:bg-primary-50',
                    option.value === value ? 'font-semibold text-primary' : 'text-neutral-800',
                  )}
                >
                  {option.label}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

export function Dialog({
  open,
  title,
  submitLabel,
  canSubmit = true,
  onClose,
  onSubmit,
  children,
}: {
  open: boolean
  title: string
  submitLabel: string
  canSubmit?: boolean
  onClose: () => void
  onSubmit: () => void
  children: ReactNode
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <DialogPrimitive.Content className="fixed start-1/2 top-1/2 z-50 flex max-h-[90vh] w-[min(640px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-3xl bg-white shadow-card focus:outline-none rtl:translate-x-1/2">
          <form
            className="flex min-h-0 flex-col"
            onSubmit={(event) => {
              event.preventDefault()
              if (canSubmit) onSubmit()
            }}
          >
            <div className="flex flex-col gap-4 overflow-y-auto p-6">
              <DialogPrimitive.Title className="text-body-lg font-semibold leading-[1.4] text-neutral-900">{title}</DialogPrimitive.Title>
              {children}
            </div>
            <div className="flex flex-wrap justify-end gap-3 border-t border-neutral-100 px-6 py-4">
              <button type="button" className={btnOutlineSm()} onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className={btnPrimarySm()} disabled={!canSubmit}>
                {submitLabel}
              </button>
            </div>
          </form>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

const STATUS_TONE: Record<string, string> = {
  TRIAL: 'bg-primary-50 text-primary',
  ACTIVE: 'bg-success-50 text-success-700',
  PAST_DUE: 'bg-warning-50 text-warning-700',
  SUSPENDED: 'bg-error-50 text-error-700',
  CANCELLED: 'bg-error-50 text-error-700',
  EXPIRED: 'bg-error-50 text-error-700',
}

export function StatusBadge({ status, label }: { status: string; label: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center justify-center whitespace-nowrap rounded-sm px-2.5 py-1 text-caption font-medium',
        STATUS_TONE[status] ?? 'bg-neutral-100 text-neutral-700',
      )}
    >
      {label}
    </span>
  )
}

export function LockIcon({ size = 18, className }: { size?: number; className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={cn('shrink-0', className)}
      aria-hidden="true"
    >
      <path
        d="M6 10V8c0-3.31 1-6 6-6s6 2.69 6 6v2M12 18.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M17 22H7c-4 0-5-1-5-5v-2c0-4 1-5 5-5h10c4 0 5 1 5 5v2c0 4-1 5-5 5Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function CheckCircleIcon({ size = 18, className }: { size?: number; className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={cn('shrink-0', className)}
      aria-hidden="true"
    >
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M22 4 12 14.01l-3-3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
