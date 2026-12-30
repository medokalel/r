import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import * as Popover from '@radix-ui/react-popover'
import { DashboardTourStep } from '@/components/dashboard/DashboardTourStep'
import { useDirection } from '@/context/DirectionContext'
import { TourProvider } from '@/context/TourContext'
import { cabSetupTourId, skipCabSetupTours, useCabSetupTourSteps } from '@/config/cabSetupTour'

/**
 * The "?" beside an onboarding field. `field` is the path of the field's own label under
 * `cab.setup`; the explanation sits at the same path under `cab.setup.help`.
 */
export function SetupHelp({ field }: { field: string }) {
  const { t } = useTranslation()
  const { dir } = useDirection()
  const label = t(`cab.setup.${field}`)

  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          data-setup-help
          aria-label={t('cab.setup.help.button', { field: label })}
          className="relative inline-flex size-[18px] shrink-0 items-center justify-center rounded-full border border-primary/40 bg-white text-[11px] font-bold leading-none text-primary transition-colors before:absolute before:-inset-2 before:content-[''] hover:bg-primary hover:text-white data-[state=open]:bg-primary data-[state=open]:text-white"
        >
          <span aria-hidden>?</span>
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          dir={dir}
          data-note
          side="top"
          align="start"
          sideOffset={8}
          collisionPadding={16}
          aria-label={label}
          className="z-50 w-[320px] max-w-[calc(100vw-32px)] rounded-[12px] border border-neutral-200 bg-white p-4 text-start shadow-[0_8px_24px_rgba(18,54,163,0.14)] focus:outline-none"
        >
          <p className="text-[14px] font-semibold text-neutral-900">{label}</p>
          <p className="mt-1 text-[13px] leading-[1.6] text-neutral-600">{t(`cab.setup.help.${field}`)}</p>
          <Popover.Arrow className="fill-white" width={14} height={7} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

/** One stop of the onboarding tour (see config/cabSetupTour.ts). */
export function SetupTourStop({ id, className, children }: { id: string; className?: string; children: ReactNode }) {
  return (
    <DashboardTourStep
      stepId={id}
      className={className}
    >
      {children}
    </DashboardTourStep>
  )
}

/** Runs the tour of one onboarding screen; it opens by itself the first time that screen is seen. */
export function CabSetupTour({ screen, children }: { screen: string; children: ReactNode }) {
  const steps = useCabSetupTourSteps(screen)
  return (
    <TourProvider tourId={cabSetupTourId(screen)} steps={steps} onSkip={skipCabSetupTours}>
      {children}
    </TourProvider>
  )
}
