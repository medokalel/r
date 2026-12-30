import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { CabHeader } from '@/components/dashboard/cab/CabHeader'
import { SetupTourStop } from '@/components/auth/cab/setup/SetupHelp'
import { OnboardingStepTransition } from '@/components/auth/OnboardingStepTransition'

interface CabSetupShellProps {
  /** Wordmark shown next to the counter, e.g. "CAB Setup" / "AB Setup". */
  badge: string
  /** 1-based screen number within the 10-screen deck. */
  current: number
  total: number
  title: string
  subtitle: string
  children: ReactNode
  onBack?: () => void
  onNext: () => void
  nextLabel: string
  nextDisabled?: boolean
  onSaveAndExit: () => void
  error?: ReactNode
  direction?: 'forward' | 'back'
}

/**
 * Chrome for every setup deck, the same one the intro, the "what are you" step and the success
 * screen already use (OnboardingFlowShell): the app header with the time, the bell, the language and
 * the account, the patterned background, and the same content column. Only the step itself, the
 * counter, the progress rail and the Back / Next / Save row are the wizard's own.
 */
export function CabSetupShell({
  badge,
  current,
  total,
  title,
  subtitle,
  children,
  onBack,
  onNext,
  nextLabel,
  nextDisabled,
  onSaveAndExit,
  error,
  direction = 'forward',
}: CabSetupShellProps) {
  const { t } = useTranslation()

  return (
    <div
      className="flex min-h-screen flex-col bg-[#f7f8fa] bg-cover bg-fixed bg-center bg-no-repeat"
      style={{ backgroundImage: "url('/Group.png')" }}
    >
      <CabHeader title="" />

      <main className="mx-auto w-full max-w-[876px] flex-1 px-6 py-10">
        <p className="mb-4 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.08em] text-primary">
          <span className="inline-flex items-center rounded-full bg-primary-subtle px-3 py-1">{badge}</span>
          <span lang="en" dir="ltr" className="text-neutral-500">
            {current}/{total}
          </span>
        </p>

        <h1 className="text-[28px] font-bold leading-[1.25] text-neutral-900">{title}</h1>
        <p className="mt-2 text-[15px] leading-[1.5] text-neutral-500">{subtitle}</p>

        {/* Progress rail */}
        <div className="mt-6">
          <SetupTourStop id="progress">
            <div
              className="h-[6px] w-full overflow-hidden rounded-full bg-neutral-200"
              role="progressbar"
              aria-valuenow={current}
              aria-valuemin={1}
              aria-valuemax={total}
            >
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-300"
                style={{ width: `${(current / total) * 100}%` }}
              />
            </div>
          </SetupTourStop>
        </div>

        <OnboardingStepTransition key={current} direction={direction} className="mt-8">
          {children}
        </OnboardingStepTransition>

        {error}

        {/* Footer — save link left, Back + Next right, the same pair the other steps use */}
        <div className="mt-10">
          <SetupTourStop id="footer">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <button
                type="button"
                onClick={onSaveAndExit}
                className="text-body-3-medium text-neutral-500 underline underline-offset-2 hover:text-primary"
              >
                {t('common.saveAndContinueLater')}
              </button>

              <div className="flex items-center gap-5">
                {onBack && (
                  <button
                    type="button"
                    onClick={onBack}
                    className="h-12 min-w-0 rounded-[var(--radius-sm)] border border-primary px-6 text-body-2-semibold text-primary transition-colors hover:bg-neutral-50 sm:min-w-[150px]"
                  >
                    {t('common.back')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onNext}
                  disabled={nextDisabled}
                  className="h-12 w-full min-w-0 rounded-[var(--radius-sm)] bg-primary text-body-2-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 max-sm:px-3 sm:min-w-[267px] sm:w-[267px]"
                >
                  {nextLabel}
                </button>
              </div>
            </div>
          </SetupTourStop>
        </div>
      </main>
    </div>
  )
}
