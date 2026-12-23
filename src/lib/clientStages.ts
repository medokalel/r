import type { ApplicationStatus } from '@/lib/api/certificationApplicationApi'

/**
 * The seven stages of a request, in the client's own words.
 *
 * The request page used to show the accreditation body's own process (Accreditation
 * Field, File Review, Document Review, Assessment Visit, Corrective Action, Final
 * Report), which is vocabulary the client never acts on. These are the steps the
 * client actually goes through, and the labels live under `clientStages.*`.
 */
export const CLIENT_STAGE_KEYS = [
  'request',
  'review',
  'offer',
  'agreement',
  'audit',
  'decision',
  'certificate',
] as const

export type ClientStageKey = (typeof CLIENT_STAGE_KEYS)[number]

/** Which stage a request has reached, from the status the client's request carries. */
const STAGE_BY_STATUS: Record<ApplicationStatus, ClientStageKey> = {
  DRAFT: 'request',
  SUBMITTED: 'review',
  UNDER_REVIEW: 'review',
  // Approved means the file is accepted and the offer is what comes next.
  APPROVED: 'offer',
  // A rejected request was stopped at the review.
  REJECTED: 'review',
  QUOTATION_CREATED: 'offer',
  QUOTATION_ISSUED: 'offer',
  QUOTATION_REJECTED: 'offer',
  // Accepting the offer is what opens the agreement.
  QUOTATION_ACCEPTED: 'agreement',
}

export function clientStageKey(status: ApplicationStatus | string | null | undefined): ClientStageKey {
  return (status && STAGE_BY_STATUS[status as ApplicationStatus]) || 'request'
}

/** Index of that stage in CLIENT_STAGE_KEYS, for the step bar. */
export function clientStageIndex(status: ApplicationStatus | string | null | undefined): number {
  const index = CLIENT_STAGE_KEYS.indexOf(clientStageKey(status))
  return index < 0 ? 0 : index
}

/**
 * The stages the bar shows for a request at `activeStep`: everything it has been
 * through, ending with the stage it is on now. A stage the request has not reached
 * is not part of its journey yet, so it is not shown.
 */
export function visibleClientStages(activeStep: number): ClientStageKey[] {
  const last = Math.min(Math.max(0, Math.trunc(activeStep) || 0), CLIENT_STAGE_KEYS.length - 1)
  return CLIENT_STAGE_KEYS.slice(0, last + 1)
}
