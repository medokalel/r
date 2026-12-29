import type { TFunction } from 'i18next'

export type WorkflowStepStatus = 'completed' | 'inProgress' | 'pending'

export interface WorkflowStep {
  key: string
  label: string
  description: string
  status: WorkflowStepStatus
}

/**
 * Canonical CAB workflow — the same steps on every CAB application page, in the
 * order the product numbers them: application (1), receipt (4), review (5),
 * information required (6), technical feasibility (7), quotation (8),
 * quotation approval (9), then the delivery stages.
 *
 * Application Receipt used to sit after Quotation, which made a received
 * application look unreceived while its review was under way.
 *
 * Information Required is the one exception step: a request for more
 * information only happens when the reviewer actually asks for something, so
 * it is left out of the rendered list unless the caller knows a request exists
 * (see `CabWorkflowOptions.hasInformationRequest`). With it hidden, Technical
 * Feasibility follows Application Review directly.
 */
export const CAB_WORKFLOW_STEP_KEYS = [
  'application',
  'applicationReceipt',
  'applicationReview',
  'informationRequired',
  'technicalFeasibility',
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

/** The conditional step: shown only when an information request exists. */
export const CAB_INFORMATION_REQUEST_STEP_KEY = 'informationRequired' as const

const STEP_INDEX = Object.fromEntries(
  CAB_WORKFLOW_STEP_KEYS.map((key, index) => [key, index]),
) as Record<CabWorkflowStepKey, number>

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
 * `completedThrough` is the last finished step (null = nothing done yet) and
 * `active` is the step in progress, or null when the flow has stopped (a
 * rejected application or a rejected quotation has no current step).
 *
 * Progress is expressed in step keys, not positions, so hiding a step from the
 * rendered list cannot shift what counts as done.
 */
interface CabWorkflowProgress {
  completedThrough: CabWorkflowStepKey | null
  active: CabWorkflowStepKey | null
}

export interface CabWorkflowOptions {
  /**
   * Render the Information Required step. It is an exception path, not a
   * mandatory stage, so it stays out of the list unless the caller knows an
   * information request exists for this application — in practice the request
   * payload came back non-empty. Defaults to false.
   *
   * This is the single switch for the step: pages that only read the
   * application status leave it alone and never show the step.
   */
  hasInformationRequest?: boolean
  /** False while the technical feasibility of an approved application is unfinished: that is then the current step. */
  feasibilityComplete?: boolean
  /** Live quotation status when loaded, so Quotation Approval is never marked completed unless ACCEPTED (#12). */
  quotationStatus?: string | null
  /** Live payment receipt review status ('NONE' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED'). */
  paymentReceiptStatus?: string | null
  hasInvoice?: boolean
  /** Latest certification agreement status ('draft' | 'sent' | 'signed_by_client' | 'active' | 'terminated'). */
  agreementStatus?: string | null
  hasAuditPlan?: boolean
  auditExecutionStarted?: boolean
  auditExecutionCompleted?: boolean
  hasReportOrDecision?: boolean
  hasIssuedCertificate?: boolean
}

/** Statuses that can only be reached once an information request exists. */
const STATUS_IMPLIES_INFORMATION_REQUEST = new Set<string>(['INFORMATION_REQUIRED'])

/**
 * The steps to render, in order. Numbering is the position in this list, so
 * dropping Information Required renumbers the rest (Review 3, Technical
 * Feasibility 4, Quotation 5) instead of leaving a gap.
 */
function visibleStepKeys(hasInformationRequest: boolean): CabWorkflowStepKey[] {
  return CAB_WORKFLOW_STEP_KEYS.filter(
    (key) =>
      key !== 'invoicing' &&
      (hasInformationRequest || key !== CAB_INFORMATION_REQUEST_STEP_KEY),
  )
}

/**
 * Progress per application status. Keep this in step with the statuses in
 * `ApplicationStatus`.
 *
 * The receipt is not its own server record — the receipt page renders the
 * submitted application (`orderNumber` + `submittedAt`). So every status past
 * DRAFT means the application was received, and the receipt step is done.
 *
 * Information Required and Technical Feasibility are stages of the review
 * pipeline: the application keeps the status UNDER_REVIEW while they run, so
 * only the pages that read the information request or the feasibility
 * assessment can show them as the current step (see `cabWorkflowStepsForStage`).
 * Every status past review means the pipeline is finished, so both steps are
 * complete.
 *
 * A quotation is sent before the client approves it, so QUOTATION_ISSUED still
 * has Quotation Approval in progress; only QUOTATION_ACCEPTED has passed it.
 */
const RECEIVED_PROGRESS: CabWorkflowProgress = {
  completedThrough: 'applicationReceipt',
  active: 'applicationReview',
}

const REVIEWED_PROGRESS: CabWorkflowProgress = {
  completedThrough: 'technicalFeasibility',
  active: 'quotation',
}

const CAB_WORKFLOW_PROGRESS: Record<string, CabWorkflowProgress> = {
  DRAFT: { completedThrough: null, active: 'application' },
  SUBMITTED: RECEIVED_PROGRESS,
  UNDER_REVIEW: RECEIVED_PROGRESS,
  INFORMATION_REQUIRED: {
    completedThrough: 'applicationReview',
    active: 'informationRequired',
  },
  TECHNICAL_FEASIBILITY: {
    completedThrough: 'informationRequired',
    active: 'technicalFeasibility',
  },
  APPROVED: REVIEWED_PROGRESS,
  REJECTED: { completedThrough: 'applicationReview', active: null },
  QUOTATION_CREATED: REVIEWED_PROGRESS,
  QUOTATION_ISSUED: {
    completedThrough: 'quotation',
    active: 'quotationApproval',
  },
  QUOTATION_ACCEPTED: {
    completedThrough: 'quotationApproval',
    active: 'payment',
  },
  // #12: A rejected quotation was NOT approved — stop after 'quotation', never mark 'quotationApproval' completed.
  QUOTATION_REJECTED: { completedThrough: 'quotation', active: null },
}

function advanceProgressWithReality(
  base: CabWorkflowProgress,
  options: CabWorkflowOptions,
): CabWorkflowProgress {
  let progress = { ...base }
  const qStatus = options.quotationStatus?.toUpperCase()

  if (options.feasibilityComplete === false && base.active === 'quotation' && !qStatus) {
    return { completedThrough: 'informationRequired', active: 'technicalFeasibility' }
  }

  if (qStatus === 'CREATED' || qStatus === 'DRAFT') {
    progress = { completedThrough: 'technicalFeasibility', active: 'quotation' }
  } else if (qStatus === 'ISSUED') {
    progress = { completedThrough: 'quotation', active: 'quotationApproval' }
  } else if (qStatus === 'REJECTED' || qStatus === 'CANCELLED') {
    progress = { completedThrough: 'quotation', active: null }
  } else if (qStatus === 'ACCEPTED') {
    progress = { completedThrough: 'quotationApproval', active: 'payment' }
  }

  const pastApproval =
    qStatus === 'ACCEPTED' ||
    (progress.completedThrough != null &&
      STEP_INDEX[progress.completedThrough] >= STEP_INDEX.quotationApproval)

  if (!pastApproval) {
    return progress
  }

  if (options.paymentReceiptStatus?.toUpperCase() === 'APPROVED' || options.hasInvoice) {
    progress = { completedThrough: 'invoicing', active: 'contracting' }
  }

  const agr = options.agreementStatus?.toLowerCase()
  if (agr === 'active') {
    progress = { completedThrough: 'contracting', active: 'auditPlanning' }
  } else if (agr === 'draft' || agr === 'sent' || agr === 'signed_by_client') {
    progress = {
      completedThrough: 'payment',
      active: 'contracting',
    }
  }

  if (options.hasAuditPlan) {
    progress = { completedThrough: 'contracting', active: 'auditPlanning' }
  }
  if (options.auditExecutionStarted) {
    progress = { completedThrough: 'auditPlanning', active: 'auditExecution' }
  }
  if (options.auditExecutionCompleted || options.hasReportOrDecision) {
    progress = { completedThrough: 'auditExecution', active: 'reporting' }
  }
  if (options.hasIssuedCertificate) {
    progress = { completedThrough: 'reporting', active: 'surveillance' }
  }

  return progress
}

function stepsFromProgress(
  t: TFunction,
  progress: CabWorkflowProgress,
  hasInformationRequest: boolean,
): WorkflowStep[] {
  const completedThrough = progress.completedThrough ? STEP_INDEX[progress.completedThrough] : -1
  const active = progress.active ? STEP_INDEX[progress.active] : -1

  return visibleStepKeys(hasInformationRequest).map((key) => {
    const index = STEP_INDEX[key]
    return {
      key,
      label: t(`cab.applications.receipt.workflowSteps.${key}`),
      description: t(`cab.applications.receipt.workflowStepDescriptions.${key}`),
      status:
        index <= completedThrough
          ? 'completed'
          : index === active
            ? 'inProgress'
            : 'pending',
    }
  })
}

/**
 * Workflow steps for a page that knows the application's real status.
 * `RECEIVED` covers the receipt page when it has no application status to read.
 *
 * The status alone cannot say whether an information request is open, so the
 * Information Required step stays out unless the caller passes
 * `hasInformationRequest`.
 */
export function cabWorkflowStepsForStatus(
  t: TFunction,
  status?: string | null,
  options: CabWorkflowOptions = {},
): WorkflowStep[] {
  const key = (status ?? 'RECEIVED').toUpperCase()
  const baseProgress = CAB_WORKFLOW_PROGRESS[key] ?? RECEIVED_PROGRESS
  const progress = key === 'REJECTED' ? baseProgress : advanceProgressWithReality(baseProgress, options)

  return stepsFromProgress(
    t,
    progress,
    options.hasInformationRequest ?? STATUS_IMPLIES_INFORMATION_REQUEST.has(key),
  )
}

/**
 * Workflow steps for a page that knows its own stage — the information request
 * and the feasibility assessment keep the application at UNDER_REVIEW, so their
 * pages pass the stage they are on instead of the status.
 *
 * `completed` marks the stage finished and nothing else started yet (the flow
 * is waiting for the next stage to be opened).
 *
 * Asking for the Information Required stage is itself proof that a request
 * exists, so that stage shows the step by default. Every other stage hides it
 * unless `hasInformationRequest` says otherwise.
 */
export function cabWorkflowStepsForStage(
  t: TFunction,
  stage: CabWorkflowStepKey,
  { completed = false, hasInformationRequest }: CabWorkflowOptions & { completed?: boolean } = {},
): WorkflowStep[] {
  const index = STEP_INDEX[stage]

  return stepsFromProgress(
    t,
    {
      completedThrough: completed ? stage : index > 0 ? CAB_WORKFLOW_STEP_KEYS[index - 1] : null,
      active: completed ? null : stage,
    },
    hasInformationRequest ?? stage === CAB_INFORMATION_REQUEST_STEP_KEY,
  )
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
