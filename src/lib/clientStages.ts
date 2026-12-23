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

/**
 * What the request's records say about the stages past the agreement.
 *
 * `ApplicationStatus` stops at QUOTATION_ACCEPTED, so the last three stages cannot
 * come from it. They come from the records the client portal already reads: the audit
 * plan of the order, the recorded certification decision and the issued certificate.
 * A record that is missing leaves its stage empty rather than guessing.
 */
export interface ClientStageRecords {
  /** An audit plan exists for the request's order. */
  auditPlan?: boolean
  /** A certification decision was recorded: the certificate record exists because of it. */
  decision?: boolean
  /** The certificate was issued. */
  certificate?: boolean
}

const STAGE_INDEX: Record<ClientStageKey, number> = {
  request: 0,
  review: 1,
  offer: 2,
  agreement: 3,
  audit: 4,
  decision: 5,
  certificate: 6,
}

/** Index of that stage in CLIENT_STAGE_KEYS, for the step bar. */
export function clientStageIndex(
  status: ApplicationStatus | string | null | undefined,
  records: ClientStageRecords = {},
): number {
  const fromStatus = STAGE_INDEX[clientStageKey(status)] ?? 0
  // The records only ever move the bar forward: a request cannot be at the audit
  // stage and back at its agreement.
  let index = fromStatus
  if (records.auditPlan) index = Math.max(index, STAGE_INDEX.audit)
  if (records.decision) index = Math.max(index, STAGE_INDEX.decision)
  if (records.certificate) index = Math.max(index, STAGE_INDEX.certificate)
  return index
}

/** The minimum an audit plan has to say for the stage to count. */
export interface ClientAuditPlanLike {
  applicationNumber?: string | null
}

/** The minimum a certificate record has to say for its stages to count. */
export interface ClientCertificateLike {
  clientId?: string | null
  clientName?: string | null
  standard?: string | null
  status?: string | null
}

export interface ClientStageRecordSources {
  orderNumber?: string | null
  standards?: readonly string[]
  clientId?: string | null
  clientName?: string | null
  auditPlans?: readonly ClientAuditPlanLike[]
  certificates?: readonly ClientCertificateLike[]
}

const same = (a: string | null | undefined, b: string | null | undefined) =>
  Boolean(a && b && a.trim().toLowerCase() === b.trim().toLowerCase())

/**
 * Which of the last three stages the request's records support.
 *
 * Audit: an audit plan whose application number is this request's order number.
 * Decision: a certificate record for this client and standard, because a certificate
 * can only be prepared from a recorded GRANT (`cabCertificatesApi`). There is no
 * client-readable decisions endpoint to read the decision itself from.
 * Certificate: that record's status is ISSUED.
 *
 * Matching a certificate to one request is done on the client and the standard: the
 * certificate register carries no application number. Two requests for the same
 * standard can therefore both read as decided, which is the limit of the record.
 */
export function clientStageRecordsFor(sources: ClientStageRecordSources): ClientStageRecords {
  const auditPlans = sources.auditPlans ?? []
  const certificates = sources.certificates ?? []
  // 'ISO_9001' and the register's 'ISO 9001:2015' have to compare: the standard key
  // uses an underscore, the certificate prints the edition.
  const normalise = (value: string) => value.toLowerCase().replace(/_/g, ' ').trim()
  const standards = (sources.standards ?? []).map(normalise)
  const forThisClient = certificates.filter((certificate) => {
    if (sources.clientId && certificate.clientId) return certificate.clientId === sources.clientId
    if (sources.clientName && certificate.clientName) return same(certificate.clientName, sources.clientName)
    return true
  })
  const forThisStandard = forThisClient.filter(
    (certificate) =>
      standards.length === 0 ||
      standards.some((standard) => normalise(certificate.standard ?? '').includes(standard)),
  )
  return {
    auditPlan: auditPlans.some((plan) => same(plan.applicationNumber, sources.orderNumber)),
    decision: forThisStandard.length > 0,
    certificate: forThisStandard.some((certificate) => certificate.status === 'ISSUED'),
  }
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
