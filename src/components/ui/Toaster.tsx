import { useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/utils'
import { useDirection } from '@/context/DirectionContext'
import { getToasts, subscribeToasts, toast, type ToastItem, type ToastType } from '@/lib/toast'

/**
 * One tone per toast type. The border and the icon tint stay soft, the progress bar carries the
 * stronger shade of the same hue so it reads against the white card (as in the design reference).
 */
const TONES: Record<ToastType, { card: string; iconWrap: string; bar: string }> = {
  success: {
    card: 'border-success-200',
    iconWrap: 'bg-success-50 text-success-600',
    bar: 'bg-success-500',
  },
  warning: {
    card: 'border-warning-200',
    iconWrap: 'bg-warning-50 text-warning-700',
    bar: 'bg-warning-500',
  },
  error: {
    card: 'border-error-200',
    iconWrap: 'bg-error-50 text-error-600',
    bar: 'bg-error-500',
  },
}

function ToastIcon({ type }: { type: ToastType }) {
  if (type === 'success') {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <circle cx="12" cy="12" r="9" />
        <path d="M8 12.5l2.8 2.8L16 9.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  }

  if (type === 'warning') {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <path d="M12 3.5L2.8 19.5h18.4L12 3.5z" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M12 10v4.5M12 17.5v.01" strokeLinecap="round" />
      </svg>
    )
  }

  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5v5.5M12 16.5v.01" strokeLinecap="round" />
    </svg>
  )
}

function ToastCard({ item }: { item: ToastItem }) {
  const { t } = useTranslation()
  const { dir } = useDirection()
  const tone = TONES[item.type]
  const [first, ...rest] = item.message.split('\n')
  const hasDetails = rest.length > 0

  return (
    <div
      role={item.type === 'success' ? 'status' : 'alert'}
      className={cn(
        'pointer-events-auto relative w-full max-w-[440px] overflow-hidden rounded-[14px] border bg-white',
        'p-4 pb-5 shadow-[0_10px_30px_rgba(16,24,40,0.10),0_2px_6px_rgba(16,24,40,0.05)]',
        'animate-[toastIn_220ms_ease-out]',
        tone.card,
      )}
    >
      <div className="flex items-start gap-3">
        <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-[12px]', tone.iconWrap)}>
          <ToastIcon type={item.type} />
        </span>

        <div className="min-w-0 flex-1 pt-1.5">
          <p className="text-[15px] font-semibold leading-[1.5] text-neutral-900">{first}</p>
          {hasDetails && (
            <p className="mt-1 whitespace-pre-line text-[13px] leading-[1.7] text-neutral-600">
              {rest.join('\n')}
            </p>
          )}
          {item.action && (
            <Button
              type="button"
              variant="tertiary"
              size="sm"
              className="mt-1.5 -ms-3"
              onClick={() => {
                toast.dismiss(item.id)
                item.action?.onClick()
              }}
            >
              {item.action.label}
            </Button>
          )}
        </div>

        <button
          type="button"
          onClick={() => toast.dismiss(item.id)}
          aria-label={t('common.close')}
          className="-me-1 flex size-8 shrink-0 items-center justify-center rounded-full text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-700"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      {/* Time left, inset from the card's corners. Runs for the toast's own duration. */}
      <span
        className={cn('absolute inset-x-3 bottom-2 h-[4px] rounded-full', tone.bar)}
        // The bar empties from the start edge of the active language (left in EN, right in AR).
        style={{
          transformOrigin: dir === 'rtl' ? 'right' : 'left',
          animation: `toastProgress ${item.duration}ms linear forwards`,
        }}
        aria-hidden
      />
    </div>
  )
}

/** Renders the toasts raised through `toast.success / toast.warning / toast.error`. Mount once at the app root. */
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
