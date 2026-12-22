import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'

export type WalletToastVariant = 'success' | 'error'

interface WalletToastProps {
  variant: WalletToastVariant
  onClose: () => void
  onRetry?: () => void
}

export function WalletToast({ variant, onClose, onRetry }: WalletToastProps) {
  const { t } = useTranslation()
  const isSuccess = variant === 'success'

  return (
    <div
      className="flex w-full items-start gap-3 rounded-card border border-hairline bg-white py-3 ps-3.5 pe-3 shadow-pop"
      role={isSuccess ? 'status' : 'alert'}
    >
      <span
        className={cn(
          'flex size-8 shrink-0 items-center justify-center rounded-sm',
          isSuccess ? 'bg-success-50 text-success-700' : 'bg-error-50 text-error-600'
        )}
        aria-hidden
      >
        {isSuccess ? (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="9" />
            <path d="M8 12.5l2.8 2.8L16 9.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7.5v5.5M12 16.5v.01" strokeLinecap="round" />
          </svg>
        )}
      </span>

      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-bold leading-[1.4] text-neutral-900">
          {t(isSuccess ? 'wallet.toast.successTitle' : 'wallet.toast.errorTitle')}
        </p>
        <p className="mt-0.5 text-[13px] leading-[1.5] text-neutral-700">
          {t(isSuccess ? 'wallet.toast.successMessage' : 'wallet.toast.errorMessage')}
        </p>
        {!isSuccess && onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-2 inline-flex min-h-8 items-center rounded-sm border border-[#c8d3f3] bg-white px-3.5 text-[12.5px] font-semibold text-primary transition-colors hover:bg-primary-subtle"
          >
            {t('errors.retry')}
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={onClose}
        aria-label={t('common.close')}
        className="flex size-8 shrink-0 items-center justify-center rounded-sm text-neutral-500 transition-colors hover:bg-neutral-50 hover:text-neutral-900"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  )
}

/** Fixed overlay toast — floats above page content without shifting layout. */
export function WalletToastOverlay({ variant, onClose, onRetry }: WalletToastProps) {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-5 z-50 flex justify-center px-4">
      <div className="pointer-events-auto w-full max-w-[420px]">
        <WalletToast variant={variant} onClose={onClose} onRetry={onRetry} />
      </div>
    </div>
  )
}
