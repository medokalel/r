import { DisabledNextGuard } from '@/components/ui/DisabledNextGuard'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/utils'

interface DashboardFooterProps {
  onBack?: () => void
  onNext?: () => void
  onSaveDraft?: () => void
  backDisabled?: boolean
  nextDisabled?: boolean
  saveDraftDisabled?: boolean
  saveDraftLoading?: boolean
  nextLabel?: string
  startContent?: ReactNode
  className?: string
}

export function DashboardFooter({
  onBack,
  onNext,
  onSaveDraft,
  backDisabled = true,
  nextDisabled = false,
  saveDraftDisabled = false,
  saveDraftLoading = false,
  nextLabel,
  startContent,
  className,
}: DashboardFooterProps) {
  const { t } = useTranslation()

  return (
    <footer
      className={cn(
        'flex shrink-0 flex-wrap items-center gap-3 border-t-2 border-[#ececec] bg-white px-3 py-3 sm:gap-4 sm:px-6',
        startContent ? 'justify-between' : 'justify-end',
        className
      )}
    >
      {startContent}
      <div className="flex w-full flex-nowrap gap-2 sm:w-auto sm:flex-wrap sm:gap-5">
        {onSaveDraft && (
          <Button
            variant="tertiary"
            disabled={saveDraftDisabled}
            onClick={onSaveDraft}
            className="min-w-0 flex-1 rounded-[var(--radius-sm)] px-3 text-[14px] max-sm:h-11 sm:min-w-[200px] sm:flex-none sm:px-6 sm:text-[16px] bg-[#F3F6FD] disabled:opacity-50"
          >
            {saveDraftLoading ? t('common.loading') : t('common.saveDraft')}
          </Button>
        )}
        <Button
          variant="secondary"
          disabled={backDisabled}
          onClick={onBack}
          className="min-w-0 flex-1 rounded-[var(--radius-sm)] px-3 text-[14px] max-sm:h-11 sm:min-w-[200px] sm:flex-none sm:px-6 sm:text-[16px] disabled:opacity-50"
        >
          {t('common.back')}
        </Button>
        <DisabledNextGuard disabled={nextDisabled}>
        <Button
          variant="primary"
          disabled={nextDisabled}
          onClick={onNext}
          className="min-w-0 flex-1 rounded-[var(--radius-sm)] px-3 text-[14px] max-sm:h-11 sm:min-w-[200px] sm:flex-none sm:px-6 sm:text-[16px] disabled:opacity-50"
        >
          {nextLabel ?? t('common.next')}
        </Button>
        </DisabledNextGuard>
      </div>
    </footer>
  )
}