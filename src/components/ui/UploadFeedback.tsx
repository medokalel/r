import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'

/**
 * The upload feedback pair used by every file picker: a spinner with the
 * "uploading" wording while the request is in flight, and an error that stays
 * under the picker until the next attempt or a dismiss.
 */

export function UploadingStatus({
  label,
  className,
  children,
}: {
  /** Overrides the default "Uploading..." wording. */
  label?: string
  className?: string
  children?: ReactNode
}) {
  const { t } = useTranslation()
  return (
    <span
      role="status"
      className={cn(
        'flex items-center gap-2 text-[14px] font-medium text-primary',
        className
      )}
    >
      <span
        className="size-4 shrink-0 animate-spin rounded-full border-2 border-primary border-t-transparent"
        aria-hidden
      />
      {label ?? t('upload.uploading')}
      {children}
    </span>
  )
}

export function UploadErrorBanner({
  message,
  onDismiss,
  className,
}: {
  message?: string | null
  onDismiss?: () => void
  className?: string
}) {
  const { t } = useTranslation()
  if (!message) return null

  return (
    <div
      role="alert"
      className={cn(
        'flex items-start justify-between gap-3 rounded-[8px] border border-[#f5c0b8] bg-[#fceae8] px-3 py-2 text-start',
        className
      )}
    >
      <p className="text-[14px] leading-[1.6] text-error-500">{message}</p>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={t('common.close')}
          className="shrink-0 text-[16px] leading-none text-error-500 hover:opacity-70"
        >
          <span aria-hidden>×</span>
        </button>
      )}
    </div>
  )
}
