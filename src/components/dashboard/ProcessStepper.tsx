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

const steps: { key: string; icon: ProcessStepIconComponent }[] = [
  { key: 'grantApplication', icon: GrantApplicationStepIcon },
  { key: 'accreditationField', icon: AccreditationFieldStepIcon },
  { key: 'checklists', icon: ChecklistsStepIcon },
  { key: 'fileReview', icon: FileReviewStepIcon },
  { key: 'documentReview', icon: DocumentReviewStepIcon },
  { key: 'assessmentVisit', icon: AssessmentVisitStepIcon },
  { key: 'correctiveAction', icon: CorrectiveActionStepIcon },
  { key: 'finalReport', icon: FinalReportStepIcon },
]

interface ProcessStepperProps {
  activeStep?: number
}

export function ProcessStepper({ activeStep = 0 }: ProcessStepperProps) {
  const { t } = useTranslation()

  return (
    <div className="shrink-0 border-b-2 border-[#ececec] bg-white p-4 sm:p-5">
      {/* Phone: compact step strip plus the active step's full name. */}
      <div className="sm:hidden">
        <div className="flex items-center gap-1">
          {steps.map(({ key, icon: Icon }, index) => {
            const isHighlighted = index <= activeStep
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
          <span dir="ltr" className="shrink-0 text-[12px] font-semibold text-neutral-500">
            {activeStep + 1}/{steps.length}
          </span>
          <span className="text-[15px] font-semibold leading-snug text-primary">
            {t(`accreditation.steps.${steps[activeStep].key}`)}
          </span>
        </p>
      </div>

      <div className="hidden gap-2 sm:flex">
      {steps.map(({ key, icon: Icon }, index) => {
        const isActive = index === activeStep
        const isCompleted = index < activeStep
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
                isActive ? 'text-primary' : 'text-[#7c7c7c]'
              )}
            >
              {t(`accreditation.steps.${key}`)}
            </p>
          </button>
        )
      })}
      </div>
    </div>
  )
}
