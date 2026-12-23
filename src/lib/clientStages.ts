import type { ApplicationStatus } from '@/lib/api/certificationApplicationApi'

/**
 * The seven stages of a request, in the client's own words.
 *
 * The request page used to show the accreditation body's own process (Accreditation
 * Field, File Review, Document Review, Assessment Visit, Corrective Action, Final
 * Report), which is vocabulary the client never acts on. These are the steps the
 * client actually goes through, and the labels live under `clientStages.*`.
 */
/**
 * The seven stages of a request, in the client's own words.
 *
 * All seven are on the bar from the first day, because that is the journey the
 * client is on. The request record only carries a status up to QUOTATION_ACCEPTED,
 * so the last three cannot fill yet: they stay on the bar, present and empty, until
 * the bar reads the audit plan and the certificate of the order to decide them.
 * That derivation is the follow-up; the labels are here and in both locale files.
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

export type ClientStageState = 'done' | 'active' | 'upcoming'

export interface ClientStage {
  key: ClientStageKey
  state: ClientStageState
}

/**
 * The seven stages of the bar for a request at `activeStep`, in order.
 *
 * All seven are always on the bar: the stages the request has been through fill
 * in, the stage it is on now is the active one, and the stages it has not
 * reached yet stay visible and empty rather than appearing only once reached.
 */
export function clientStageStates(activeStep: number): ClientStage[] {
  const last = Math.min(Math.max(0, Math.trunc(activeStep) || 0), CLIENT_STAGE_KEYS.length - 1)
  return CLIENT_STAGE_KEYS.map((key, index) => ({
    key,
    state: index < last ? 'done' : index === last ? 'active' : 'upcoming',
  }))
}
