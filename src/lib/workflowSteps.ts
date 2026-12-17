import type { TFunction } from 'i18next'

export type WorkflowStepStatus = 'completed' | 'inProgress' | 'pending'

export interface WorkflowStep {
  key: string
  label: string
  description: string
  status: WorkflowStepStatus
}

/**
 * Canonical CAB workflow — same 12 steps shown on every CAB application page.
 *
 * The order follows the stages as they actually happen: the application is
 * received and logged (page 4 of the flow) before it is reviewed (page 5), and
 * the quotation (page 8) is prepared after that review. Application Receipt
 * used to sit after Quotation here, which made a received application look
 * unreceived while its review was under way.
 */
export const CAB_WORKFLOW_STEP_KEYS = [
  'application',
  'applicationReceipt',
  'applicationReview',
  'quotation',
  'quotationApproval',
  'payment',
  'invoicing',
  'contracting',
  'auditPlanning',
  'auditExecution',
  'reporting',
  'surveillance',
] as const

export type CabWorkflowStepKey = (typeof CAB_WORKFLOW_STEP_KEYS)[number]

/** Steps shown while registering a new client (before an application exists yet). */
export const CLIENT_WORKFLOW_STEP_KEYS = [
  'application',
  'applicationReview',
  'quotation',
  'contracting',
  'financial',
  'auditPlanning',
  'auditExecution',
  'auditReporting',
  'certificationDecision',
  'surveillanceProgramme',
] as const

export type ClientWorkflowStepKey = (typeof CLIENT_WORKFLOW_STEP_KEYS)[number]

function statusFor(index: number, activeIndex: number): WorkflowStepStatus {
  return index < activeIndex ? 'completed' : index === activeIndex ? 'inProgress' : 'pending'
}

/**
 * Where an application stands in the workflow.
 * `completedThrough` is the last finished step (-1 = nothing done yet) and
 * `active` is the step in progress, or null when the flow has stopped (a
 * rejected application or a rejected quotation has no current step).
 */
interface CabWorkflowProgress {
  completedThrough: number
  active: number | null
}

/**
 * Progress per application status. Keep this in step with the statuses in
 * `ApplicationStatus`; anything unknown falls back to a received application.
 *
 * The receipt is not its own server record — the receipt page renders the
 * submitted application (`orderNumber` + `submittedAt`). So every status past
 * DRAFT means the application was received, and the receipt step is done.
 */
const RECEIVED_PROGRESS: CabWorkflowProgress = { completedThrough: 1, active: 2 }

const CAB_WORKFLOW_PROGRESS: Record<string, CabWorkflowProgress> = {
  DRAFT: { completedThrough: -1, active: 0 },
  SUBMITTED: RECEIVED_PROGRESS,
  UNDER_REVIEW: RECEIVED_PROGRESS,
  APPROVED: { completedThrough: 2, active: 3 },
  REJECTED: { completedThrough: 2, active: null },
  QUOTATION_CREATED: { completedThrough: 2, active: 3 },
  QUOTATION_ISSUED: { completedThrough: 4, active: 5 },
  QUOTATION_ACCEPTED: { completedThrough: 4, active: 5 },
  QUOTATION_REJECTED: { completedThrough: 4, active: null },
}

/**
 * Workflow steps for a page that knows the application's real status.
 * `RECEIVED` covers the receipt page when it has no application status to read.
 */
export function cabWorkflowStepsForStatus(
  t: TFunction,
  status?: string | null,
): WorkflowStep[] {
  const progress =
    CAB_WORKFLOW_PROGRESS[(status ?? 'RECEIVED').toUpperCase()] ?? RECEIVED_PROGRESS

  return CAB_WORKFLOW_STEP_KEYS.map((key, index) => ({
    key,
    label: t(`cab.applications.receipt.workflowSteps.${key}`),
    description: t(`cab.applications.receipt.workflowStepDescriptions.${key}`),
    status:
      index <= progress.completedThrough
        ? 'completed'
        : index === progress.active
          ? 'inProgress'
          : 'pending',
  }))
}

/**
 * Steps up to and including a fixed step, for pages that do not read the
 * application status themselves.
 */
export function buildCabWorkflowSteps(t: TFunction, activeStep: CabWorkflowStepKey): WorkflowStep[] {
  const activeIndex = CAB_WORKFLOW_STEP_KEYS.indexOf(activeStep)
  return CAB_WORKFLOW_STEP_KEYS.map((key, index) => ({
    key,
    label: t(`cab.applications.receipt.workflowSteps.${key}`),
    description: t(`cab.applications.receipt.workflowStepDescriptions.${key}`),
    status: statusFor(index, activeIndex),
  }))
}

export function buildClientWorkflowSteps(t: TFunction, activeStep: ClientWorkflowStepKey): WorkflowStep[] {
  const activeIndex = CLIENT_WORKFLOW_STEP_KEYS.indexOf(activeStep)
  return CLIENT_WORKFLOW_STEP_KEYS.map((key, index) => ({
    key,
    label: t(`cab.clientRegistration.workflow.steps.${key}.title`),
    description: t(`cab.clientRegistration.workflow.steps.${key}.description`),
    status: statusFor(index, activeIndex),
  }))
}
