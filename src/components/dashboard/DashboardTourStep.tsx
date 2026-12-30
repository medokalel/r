import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { TourTooltip } from '@/components/ui/TourTooltip'
import { useOptionalTour, type TourStepConfig } from '@/context/TourContext'

interface DashboardTourStepProps {
  /** Ordered steps for the tour this stepId belongs to. Defaults to active tour's steps. */
  steps?: TourStepConfig[]
  stepId: string
  children: ReactNode
  /** Extra classes for the tour anchor's wrapper div */
  className?: string
}

export function DashboardTourStep({ steps, stepId, children, className }: DashboardTourStepProps) {
  const tour = useOptionalTour()
  const { t } = useTranslation()
  const config = tour && (steps ?? tour.steps).find((s) => s.id === stepId)

  if (!tour || !config) return <>{children}</>

  const { currentStepIndex, totalSteps } = tour
  const nextLabel =
    currentStepIndex < totalSteps - 1
      ? t('cab.tour.next', 'التالي')
      : tour.hasNextSection
        ? t('cab.tour.nextSection', 'انتقل للقسم التالي')
        : t('cab.tour.finish', 'إنهاء الجولة')

  return (
    <TourTooltip
      stepId={stepId}
      step={currentStepIndex + 1}
      totalSteps={totalSteps}
      title={config.title}
      description={config.description}
      side={config.side}
      align={config.align}
      open={tour.activeStepId === stepId}
      onNext={tour.nextStep}
      nextLabel={nextLabel}
      onBack={currentStepIndex > 0 ? tour.prevStep : undefined}
      onSkip={tour.skipTour}
      className={className}
    >
      {children}
    </TourTooltip>
  )
}
