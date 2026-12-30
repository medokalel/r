import type { ReactNode } from 'react'
import { DashboardTourStep } from '@/components/dashboard/DashboardTourStep'
import { useCabDashboardTourSteps } from '@/config/cabTourSteps'
import type { TourStepConfig } from '@/context/TourContext'

interface CabTourStepProps {
  steps: TourStepConfig[]
  stepId?: string
  children: ReactNode
  /** Extra classes for the tour anchor's wrapper div — e.g. to center a
   *  fixed-size child instead of letting it sit at the wrapper's start edge. */
  className?: string
}

export function CabTourStep({ steps, stepId, children, className }: CabTourStepProps) {
  if (!stepId) return <>{children}</>
  return (
    <DashboardTourStep steps={steps} stepId={stepId} className={className}>
      {children}
    </DashboardTourStep>
  )
}

interface CabDashboardTourStepProps {
  stepId: string
  children: ReactNode
  steps?: TourStepConfig[]
  className?: string
}

/** CAB tour anchor — defaults to dashboard steps when `steps` is omitted. */
export function CabDashboardTourStep({
  stepId,
  children,
  steps,
  className,
}: CabDashboardTourStepProps) {
  const dashboardSteps = useCabDashboardTourSteps()
  return (
    <CabTourStep steps={steps ?? dashboardSteps} stepId={stepId} className={className}>
      {children}
    </CabTourStep>
  )
}
