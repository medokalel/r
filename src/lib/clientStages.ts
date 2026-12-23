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
  /** A certification decision was recorded: a granted certificate exists for this request. */
  decision?: boolean
  /** The certificate was issued, for every standard the request asks for. */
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

/**
 * Index of that stage in CLIENT_STAGE_KEYS, for the step bar.
 *
 * The records only ever move the bar forward: a request cannot be at the audit stage
 * and back at its agreement.
 */
export function clientStageIndex(
  status: ApplicationStatus | string | null | undefined,
  records: ClientStageRecords = {},
): number {
  const fromStatus = STAGE_INDEX[clientStageKey(status)] ?? 0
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
  /** The application the certificate was prepared from. The record carries it. */
  applicationId?: string | null
  standard?: string | null
  status?: string | null
}

export interface ClientStageRecordSources {
  /** This request's application id, the key a certificate is matched on. */
  applicationId?: string | null
  /** This request's order number, the key an audit plan is matched on. */
  orderNumber?: string | null
  standards?: readonly string[]
  auditPlans?: readonly ClientAuditPlanLike[]
  certificates?: readonly ClientCertificateLike[]
  /** The request's status: a status that goes backwards wins over the records. */
  status?: ApplicationStatus | string | null
}

/**
 * Certificate states that only exist after a certification decision was recorded.
 *
 * A certificate can only be prepared from a recorded GRANT (`cabCertificatesApi`), so
 * the record's existence is the decision. Withdrawn and expired certificates are not a
 * grant in force and do not count, and a client who already holds the certificate from
 * an earlier cycle is a different application, not this one.
 */
export const GRANTED_CERTIFICATE_STATUSES = ['DRAFT', 'ISSUED', 'SUSPENDED', 'SUPERSEDED'] as const

/** The state that means the certificate itself is out. */
export const ISSUED_CERTIFICATE_STATUS = 'ISSUED'

const same = (a: string | null | undefined, b: string | null | undefined) =>
  Boolean(a && b && a.trim().toLowerCase() === b.trim().toLowerCase())

const normaliseStandard = (value: string) => value.toLowerCase().replace(/_/g, ' ').trim()

/**
 * Which of the last three stages the request's records support.
 *
 * Audit: an audit plan whose application number is this request's order number.
 * Decision and Certificate: certificate records of **this application** (`applicationId`),
 * because a certificate from an earlier cycle for the same client and standard says
 * nothing about this request. Every standard the request asks for has to be covered;
 * one certificate does not decide a two-standard request. Decision counts a granted
 * certificate, Certificate counts an issued one.
 *
 * A rejected request keeps the stage its status gives: a plan or a certificate left on
 * file from before the rejection must not push the bar past it.
 */
export function clientStageRecordsFor(sources: ClientStageRecordSources): ClientStageRecords {
  if (sources.status === 'REJECTED') return {}
  const auditPlans = sources.auditPlans ?? []
  const standards = (sources.standards ?? []).map(normaliseStandard).filter(Boolean)
  // Fail closed: without this request's application id no certificate can be attached
  // to it, so nothing is claimed.
  const forThisRequest = sources.applicationId
    ? (sources.certificates ?? []).filter(
        (certificate) => certificate.applicationId === sources.applicationId,
      )
    : []
  const covering = (predicate: (certificate: ClientCertificateLike) => boolean) => {
    if (forThisRequest.length === 0) return false
    if (standards.length === 0) return forThisRequest.some(predicate)
    // Every standard has to be covered by a record of its own.
    return standards.every((standard) =>
      forThisRequest.some(
        (certificate) =>
          predicate(certificate) &&
          normaliseStandard(certificate.standard ?? '').includes(standard),
      ),
    )
  }
  return {
    auditPlan: auditPlans.some((plan) => same(plan.applicationNumber, sources.orderNumber)),
    decision: covering((certificate) =>
      GRANTED_CERTIFICATE_STATUSES.includes(
        certificate.status as (typeof GRANTED_CERTIFICATE_STATUSES)[number],
      ),
    ),
    certificate: covering((certificate) => certificate.status === ISSUED_CERTIFICATE_STATUS),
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
