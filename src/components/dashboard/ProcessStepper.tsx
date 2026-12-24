import { useTranslation } from 'react-i18next'
import {
  AccreditationFieldStepIcon,
  AssessmentVisitStepIcon,
  ChecklistsStepIcon,
  CorrectiveActionStepIcon,
  DocumentReviewStepIcon,
  FileReviewStepIcon,
  FinalReportStepIcon,
  GrantApplicationStepIcon,
  type ProcessStepIconComponent,
} from '@/components/dashboard/processStepIcons'
import { cn } from '@/lib/utils'
import { requestStageStates } from '@/lib/clientStages'

interface ProcessStep {
  key: string
  icon: ProcessStepIconComponent
}

const CAB_STEPS: ProcessStep[] = [
  { key: 'grantApplication', icon: GrantApplicationStepIcon },
  { key: 'accreditationField', icon: AccreditationFieldStepIcon },
  { key: 'checklists', icon: ChecklistsStepIcon },
  { key: 'fileReview', icon: FileReviewStepIcon },
  { key: 'documentReview', icon: DocumentReviewStepIcon },
  { key: 'assessmentVisit', icon: AssessmentVisitStepIcon },
  { key: 'correctiveAction', icon: CorrectiveActionStepIcon },
  { key: 'finalReport', icon: FinalReportStepIcon },
]

/**
 * The client's request stages, in the order a request goes through them: the same ten
 * as `CLIENT_WORKFLOW_STEP_KEYS` in `workflowSteps.ts`, so the bar and the request's
 * own stages cannot drift apart. Keys match `REQUEST_STAGE_KEYS` in
 * `src/lib/clientStages.ts`, and the labels live under `clientRequestStages.*`.
 *
 * All ten are always on the bar. The stages the request has been through fill in, the
 * one it is on is active, and the ones still ahead stay visible and empty.
 */
const CLIENT_STEPS: ProcessStep[] = [
  { key: 'application', icon: GrantApplicationStepIcon },
  { key: 'applicationReview', icon: FileReviewStepIcon },
  { key: 'quotation', icon: DocumentReviewStepIcon },
  { key: 'contracting', icon: ChecklistsStepIcon },
  { key: 'financial', icon: DocumentReviewStepIcon },
  { key: 'auditPlanning', icon: ChecklistsStepIcon },
  { key: 'auditExecution', icon: AssessmentVisitStepIcon },
  { key: 'auditReporting', icon: FinalReportStepIcon },
  { key: 'certificationDecision', icon: CorrectiveActionStepIcon },
  { key: 'surveillanceProgramme', icon: AccreditationFieldStepIcon },
]

interface ProcessStepperProps {
  activeStep?: number
  /** 'client' shows the client's seven stages; the default keeps the CAB's process. */
  variant?: 'cab' | 'client'
}

export function ProcessStepper({ activeStep = 0, variant = 'cab' }: ProcessStepperProps) {
  const { t } = useTranslation()
  const isClient = variant === 'client'
  // Both bars always show every step. The client's bar fills the stages the request
  // has been through and the one it is on; the stages still ahead stay visible, empty.
  const clientStages = isClient ? requestStageStates(activeStep) : null
  const steps = isClient ? CLIENT_STEPS : CAB_STEPS
  const currentStep = Math.min(Math.max(0, activeStep), steps.length - 1)
  const stageState = (index: number) => clientStages?.[index]?.state
  const stepLabel = (key: string) =>
    t(`${isClient ? 'clientRequestStages' : 'accreditation.steps'}.${key}`)

  return (
    <div className="shrink-0 border-b-2 border-[#ececec] bg-white p-4 sm:p-5">
      {/* Phone: compact step strip plus the active step's full name. */}
      <div className="sm:hidden">
        <div className="flex items-center gap-1">
          {steps.map(({ key, icon: Icon }, index) => {
            const state = stageState(index)
            const isHighlighted = state ? state !== 'upcoming' : index <= activeStep
            return (
              <div key={key} className="flex flex-1 flex-col items-center gap-1">
                <span
                  className={cn(
                    'flex size-8 items-center justify-center rounded-full',
                    isHighlighted ? 'bg-[#e8edfc]' : 'bg-[#ececec]'
                  )}
                >
                  <Icon className={isHighlighted ? 'text-primary' : 'text-neutral-600'} />
                </span>
                <span
                  className={cn(
                    'h-1 w-full rounded-[var(--radius-sm)]',
                    isHighlighted ? 'bg-primary' : 'bg-[#ececec]'
                  )}
                  aria-hidden
                />
              </div>
            )
          })}
        </div>
        <p className="mt-3 flex items-baseline gap-2" aria-current="step">
          {!isClient && (
            <span dir="ltr" className="shrink-0 text-[12px] font-semibold text-neutral-500">
              {currentStep + 1}/{steps.length}
            </span>
          )}
          <span className="text-[15px] font-semibold leading-snug text-primary">
            {stepLabel(steps[currentStep].key)}
          </span>
        </p>
      </div>

      <div className="hidden gap-2 sm:flex">
      {steps.map(({ key, icon: Icon }, index) => {
        const state = stageState(index)
        const isActive = state ? state === 'active' : index === currentStep
        const isCompleted = state ? state === 'done' : index < currentStep
        const isHighlighted = isActive || isCompleted

        return (
          <button
            key={key}
            type="button"
            aria-current={isActive ? 'step' : undefined}
            className="flex min-w-[84px] shrink-0 cursor-pointer flex-col gap-4 text-start sm:min-w-0 sm:flex-1"
          >
            <div
              className={cn(
                'flex size-10 shrink-0 items-center justify-center rounded-full',
                isHighlighted ? 'bg-[#e8edfc]' : 'bg-[#ececec]'
              )}
            >
              <Icon className={isHighlighted ? 'text-primary' : 'text-neutral-600'} />
            </div>

            <div
              className={cn(
                'h-1 w-full rounded-[var(--radius-sm)]',
                isHighlighted ? 'bg-primary' : 'bg-[#ececec]'
              )}
            />

            <p
              className={cn(
                'truncate text-[16px] font-semibold leading-[1.6]',
                isActive
                  ? 'text-primary'
                  : isClient && isCompleted
                    ? 'text-neutral-800'
                    : 'text-[#7c7c7c]'
              )}
            >
              {stepLabel(key)}
            </p>
          </button>
        )
      })}
      </div>
    </div>
  )
}