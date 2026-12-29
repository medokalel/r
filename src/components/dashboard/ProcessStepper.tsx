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
import { REQUEST_STAGE_KEYS, type RequestStageKey } from '@/lib/applicationPhase'
import { cn } from '@/lib/utils'

const STAGE_ICONS: Record<RequestStageKey, ProcessStepIconComponent> = {
  application: GrantApplicationStepIcon,
  applicationReview: FileReviewStepIcon,
  quotation: DocumentReviewStepIcon,
  financial: DocumentReviewStepIcon,
  contracting: ChecklistsStepIcon,
  auditPlanning: ChecklistsStepIcon,
  auditExecution: AssessmentVisitStepIcon,
  auditReporting: FinalReportStepIcon,
  certificationDecision: CorrectiveActionStepIcon,
  surveillanceProgramme: AccreditationFieldStepIcon,
}

/**
 * The steps of an application, with the ones it went through and the one it is on filled in. It only shows where the
 * application is: nothing on it can be pressed. `message` says what the application waits for, where the page does not.
 */
export function ProcessStepper({ stage, message }: { stage: RequestStageKey; message?: string }) {
  const { t } = useTranslation()
  const current = REQUEST_STAGE_KEYS.indexOf(stage)

  return (
    <div className="shrink-0 border-b-2 border-[#ececec] bg-white p-4 sm:p-5">
      {/* Phone: compact step strip plus the active step's full name. */}
      <div className="sm:hidden">
        <div className="flex items-center gap-1">
          {REQUEST_STAGE_KEYS.map((key, index) => {
            const Icon = STAGE_ICONS[key]
            const reached = index <= current
            return (
              <div key={key} className="flex flex-1 flex-col items-center gap-1">
                <span className={cn('flex size-8 items-center justify-center rounded-full', reached ? 'bg-[#e8edfc]' : 'bg-[#ececec]')}>
                  <Icon className={reached ? 'text-primary' : 'text-neutral-600'} />
                </span>
                <span className={cn('h-1 w-full rounded-[var(--radius-sm)]', reached ? 'bg-primary' : 'bg-[#ececec]')} aria-hidden />
              </div>
            )
          })}
        </div>
        <p className="mt-3 text-[15px] font-semibold leading-snug text-primary" aria-current="step">
          {t(`clientRequestStages.${stage}`)}
        </p>
      </div>

      <ol className="hidden gap-2 sm:flex">
        {REQUEST_STAGE_KEYS.map((key, index) => {
          const Icon = STAGE_ICONS[key]
          const reached = index <= current
          return (
            <li key={key} aria-current={index === current ? 'step' : undefined} className="flex min-w-0 flex-1 flex-col gap-4 text-start">
              <div className={cn('flex size-10 shrink-0 items-center justify-center rounded-full', reached ? 'bg-[#e8edfc]' : 'bg-[#ececec]')}>
                <Icon className={reached ? 'text-primary' : 'text-neutral-600'} />
              </div>
              <div className={cn('h-1 w-full rounded-[var(--radius-sm)]', reached ? 'bg-primary' : 'bg-[#ececec]')} />
              <p
                className={cn(
                  'truncate text-[16px] font-semibold leading-[1.6]',
                  index === current ? 'text-primary' : reached ? 'text-neutral-800' : 'text-[#7c7c7c]',
                )}
              >
                {t(`clientRequestStages.${key}`)}
              </p>
            </li>
          )
        })}
      </ol>

      {message && (
        <p role="status" className="mt-4 rounded-[8px] bg-[#e8edfc] px-4 py-2.5 text-[14px] font-semibold leading-[1.6] text-[#1236a3]">
          {message}
        </p>
      )}
    </div>
  )
}
