import { useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import { ValidationSummary } from '@/components/ui/ValidationSummary'
import { cn } from '@/lib/utils'
import { getToasts, subscribeToasts, toast, type ToastItem, type ToastType } from '@/lib/toast'

const TONE_ICON_STYLES: Record<ToastType, string> = {
  success: 'bg-success-50 text-success-700',
  warning: 'bg-warning-50 text-warning-700',
  error: 'bg-error-50 text-error-600',
  info: 'bg-primary-subtle text-primary',
}

function ToastIcon({ type }: { type: ToastType }) {
  if (type === 'success') {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <circle cx="12" cy="12" r="9" />
        <path d="M8 12.5l2.8 2.8L16 9.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  }

  if (type === 'warning') {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <path d="M12 3.5L2.8 19.5h18.4L12 3.5z" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M12 10v4.5M12 17.5v.01" strokeLinecap="round" />
      </svg>
    )
  }

  if (type === 'info') {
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

function ToastCard({ item }: { item: ToastItem }) {
  const { t } = useTranslation()
  const [first, ...rest] = item.message.split('\n')
  const fields = item.fields ?? []

  // Unified ValidationSummary popover card for missing/invalid fields (1 or many, no countdown bar)
  if (fields.length > 0) {
    const fieldMap = new Map<string, () => void>()
    const summaryFields = fields.map((field, idx) => {
      const id = field.id ?? `field-${idx}`
      if (field.onClick) fieldMap.set(id, field.onClick)
      return { id, label: field.label }
    })

    return (
      <div className="pointer-events-auto w-full max-w-[460px] animate-[toastIn_200ms_ease-out]">
        <ValidationSummary
          fields={summaryFields}
          title={first || undefined}
          subtitle={rest.length > 0 ? rest.join('\n') : undefined}
          actionLabel={item.action?.label}
          onClose={() => toast.dismiss(item.id)}
          onGoTo={(fieldId) => {
            toast.dismiss(item.id)
            const fn = fieldMap.get(fieldId)
            if (fn) fn()
            else item.action?.onClick()
          }}
        />
      </div>
    )
  }

  const hasDetails = rest.length > 0

  return (
    <div
      role={item.type === 'error' ? 'alert' : 'status'}
      className={cn(
        'pointer-events-auto flex w-full max-w-[420px] items-center gap-3 rounded-[12px] border border-[#dfe3ec] bg-white py-3.5 ps-4 pe-3 shadow-[0_14px_36px_rgba(16,24,40,0.16),0_4px_12px_rgba(16,24,40,0.08)]',
        'animate-[toastIn_200ms_ease-out]',
      )}
    >
      <span
        className={cn(
          'flex size-8 shrink-0 items-center justify-center rounded-[8px]',
          TONE_ICON_STYLES[item.type],
        )}
        aria-hidden
      >
        <ToastIcon type={item.type} />
      </span>

      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-bold leading-[1.4] text-neutral-900">{first}</p>
        {hasDetails && (
          <p className="mt-0.5 whitespace-pre-line text-[13px] leading-[1.5] text-neutral-700">
            {rest.join('\n')}
          </p>
        )}
        {item.action && (
          <button
            type="button"
            onClick={() => {
              toast.dismiss(item.id)
              item.action?.onClick()
            }}
            className="mt-2 inline-flex min-h-8 items-center gap-1.5 rounded-[8px] bg-primary px-3 text-[12.5px] font-semibold text-white transition-colors hover:bg-primary-hover"
          >
            <span>{item.action.label}</span>
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={() => toast.dismiss(item.id)}
        aria-label={t('common.close')}
        className="flex size-8 shrink-0 items-center justify-center rounded-[8px] text-neutral-500 transition-colors hover:bg-neutral-50 hover:text-neutral-900"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  )
}

/** Renders the toasts raised through `toast.success / toast.warning / toast.error / toast.info`. Mount once at the app root. */
export function Toaster() {
  const items = useSyncExternalStore(subscribeToasts, getToasts, getToasts)

  return (
    <div className="pointer-events-none fixed inset-x-0 top-5 z-[100] flex flex-col items-center gap-3 px-4">
      {items.map((item) => (
        <ToastCard key={item.id} item={item} />
      ))}
    </div>
  )
}
