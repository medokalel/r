import {
  getClientQuotationState,
  type ClientQuotationRecord,
} from '@/lib/api/clientQuotationsApi'
import type { ApplicationResponse, ApplicationStatus } from '@/lib/api/certificationApplicationApi'

/** The status a client reads on a request card. */
export type RequestStatus =
  | 'underConstruction'
  | 'submitted'
  | 'underReview'
  | 'closedByDirector'
  | 'approved'
  | 'rejected'
  | 'issued'
  | 'quotationIssued'
  | 'quotationAccepted'
  | 'quotationRejected'
  | 'quotationExpired'

export const API_STATUS_TO_UI: Record<ApplicationStatus, RequestStatus> = {
  DRAFT: 'underConstruction',
  SUBMITTED: 'submitted',
  UNDER_REVIEW: 'underReview',
  // Finding 6: approval is not a certificate, and a rejection is a rejection.
  APPROVED: 'approved',
  REJECTED: 'rejected',
  QUOTATION_CREATED: 'underReview',
  QUOTATION_ISSUED: 'quotationIssued',
  QUOTATION_ACCEPTED: 'quotationAccepted',
  QUOTATION_REJECTED: 'quotationRejected',
}

/** Statuses where a quotation decision made in the local demo bridge can refine the request status. */
const QUOTATION_OVERLAY_STATUSES: ApplicationStatus[] = [
  'SUBMITTED',
  'UNDER_REVIEW',
  'QUOTATION_CREATED',
  'QUOTATION_ISSUED',
  'QUOTATION_ACCEPTED',
  'QUOTATION_REJECTED',
]

/** The request status as the client should read it: the quotation the CAB
 *  issued (and the client's own decision on it) wins over the backend's
 *  generic "under review".
 *
 *  An accepted offer IS the approval: the card reads Approved, never an offer
 *  label, and that holds even when the backend left the application at
 *  APPROVED. An open, refused or expired offer keeps its own label. */
export function resolveRequestStatus(
  app: Pick<ApplicationResponse, 'id' | 'status'>,
  quotations: ClientQuotationRecord[],
): { status: RequestStatus; quotationId?: string } {
  const base = API_STATUS_TO_UI[app.status] ?? 'underConstruction'
  // A rejected request is rejected. An accepted quotation left over from before the
  // rejection cannot make the card read Approved.
  if (app.status === 'REJECTED') return { status: 'rejected' }
  const record = quotations.find((item) => item.applicationId === app.id) // newest first
  if (!record) return { status: base }
  const state = getClientQuotationState(record)
  if (state === 'accepted') return { status: 'approved', quotationId: record.quotationId }
  if (!QUOTATION_OVERLAY_STATUSES.includes(app.status)) return { status: base }
  const status: RequestStatus =
    state === 'rejected'
      ? 'quotationRejected'
      : state === 'expired'
        ? 'quotationExpired'
        : 'quotationIssued'
  return { status, quotationId: record.quotationId }
}
