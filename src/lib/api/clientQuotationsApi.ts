/**
 * Audit-client side of quotations, and the comment thread between the CAB and the client.
 *
 * A quotation the CAB issues shows up in the client's Offers page (GET /client/quotations). The
 * client accepts it, rejects it with a reason, or comments for the CAB; the CAB's own quotation
 * screens read the same quotation, so a decision is visible to both sides.
 */

import { authorizedRequest } from '@/lib/api/authorizedClient'
import { ApiError } from '@/lib/api/client'
import type { BankTransferDetails, Quotation } from '@/lib/api/cabQuotationApi'

export type ClientQuotationDecision = 'accepted' | 'rejected'
export type ClientQuotationState = 'pending' | 'accepted' | 'rejected' | 'expired'

export interface ClientQuotationRecord {
  quotationId: string
  applicationId: string
  applicationNumber: string
  clientName: string
  organizationId: string
  version?: number
  /** ISO timestamp of when the CAB issued it to the client. */
  publishedAt: string
  /** The quotation as the CAB issued it (`notes` is the CAB's message to the client). */
  quotation: Quotation
  decision?: { decision: ClientQuotationDecision; reason?: string; at: string }
  /** The CAB's account to transfer to, once accepted; null while the CAB has not added one. */
  bankAccount?: CabBankAccount | null
}

export interface CabBankAccount {
  bankName: string | null
  bankAccountHolder: string | null
  bankAccountNumber: string | null
  bankSwiftCode: string | null
}

export interface QuotationComment {
  id: string
  author: 'cab' | 'client'
  authorName: string
  body: string
  createdAt: string
}

/** Minimum reason length for a rejection, mirroring the plan objection rule (and the backend). */
export const QUOTATION_REJECTION_REASON_MIN_LENGTH = 10

/** True once the offer's last valid day has passed. */
export function isQuotationExpired(quotation: Quotation, now: Date = new Date()): boolean {
  return Boolean(quotation.offerEndDate) && quotation.offerEndDate!.slice(0, 10) < now.toLocaleDateString('sv-SE')
}

/** The client's current state on an issued quotation. A recorded decision wins. */
export function getClientQuotationState(
  record: ClientQuotationRecord,
  now: Date = new Date(),
): ClientQuotationState {
  if (record.decision) return record.decision.decision
  if (record.quotation.status === 'ACCEPTED') return 'accepted'
  if (record.quotation.status === 'REJECTED') return 'rejected'
  return isQuotationExpired(record.quotation, now) ? 'expired' : 'pending'
}

const clientPath = (id: string) => `/client/quotations/${encodeURIComponent(id)}`
const post = (body?: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body ?? {}) })

/** Every quotation issued to THIS client, newest first. */
export const listClientQuotations = () => authorizedRequest<ClientQuotationRecord[]>('/client/quotations')

/** One issued quotation by id; null when it does not exist or belongs to another client. */
export async function getClientQuotation(id: string): Promise<ClientQuotationRecord | null> {
  if (!id) return null
  try {
    return await authorizedRequest<ClientQuotationRecord>(clientPath(id))
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null
    throw error
  }
}

/** The client accepts the quotation as issued. Throws when it can no longer be decided. */
export const acceptClientQuotation = (id: string) =>
  authorizedRequest<ClientQuotationRecord>(`${clientPath(id)}/accept`, post())

/** The client rejects the quotation with a reason (10+ characters). */
export const rejectClientQuotation = (id: string, reason: string) =>
  authorizedRequest<ClientQuotationRecord>(`${clientPath(id)}/reject`, post({ note: reason.trim() }))

/** Send or re-send the payment of an accepted quotation: its bank transfer details and receipt (PDF or image). */
export const uploadClientPaymentReceipt = (id: string, file: File, details: BankTransferDetails) => {
  const formData = new FormData()
  for (const [name, value] of Object.entries(details)) formData.append(name, value ?? '')
  formData.append('file', file)
  return authorizedRequest<ClientQuotationRecord>(`${clientPath(id)}/receipt`, {
    method: 'POST',
    body: formData,
  })
}

export function quotationVersion(record: ClientQuotationRecord): number {
  return record.version ?? record.quotation.version ?? 1
}

// --- Comments: the same thread, read from either side ---

const commentsPath = (scope: 'cab' | 'client', id: string) =>
  scope === 'cab' ? `/cab/quotations/${encodeURIComponent(id)}/comments` : `${clientPath(id)}/comments`

export const listQuotationComments = (scope: 'cab' | 'client', id: string) =>
  authorizedRequest<QuotationComment[]>(commentsPath(scope, id))

export const addQuotationComment = (scope: 'cab' | 'client', id: string, body: string) =>
  authorizedRequest<QuotationComment>(commentsPath(scope, id), post({ body: body.trim() }))

export type ClientQuotationActivityKind = 'quotationIssued' | 'quotationAccepted' | 'quotationRejected'

export interface ClientQuotationActivity {
  id: string
  kind: ClientQuotationActivityKind
  reference: string
  occurredAt: string
}

export function quotationReference(record: ClientQuotationRecord): string {
  return record.quotation.quotationNumber ?? record.quotationId.slice(0, 8).toUpperCase()
}

/** Quotation events for this client's home activity feed: issued, then the client's own decision. */
export async function listClientQuotationActivities(): Promise<ClientQuotationActivity[]> {
  const activities: ClientQuotationActivity[] = []
  for (const record of await listClientQuotations()) {
    const reference = quotationReference(record)
    activities.push({
      id: `quotation-issued-${record.quotationId}`,
      kind: 'quotationIssued',
      reference,
      occurredAt: record.publishedAt,
    })
    if (record.decision) {
      activities.push({
        id: `quotation-${record.decision.decision}-${record.quotationId}`,
        kind: record.decision.decision === 'accepted' ? 'quotationAccepted' : 'quotationRejected',
        reference,
        occurredAt: record.decision.at,
      })
    }
  }
  return activities
}
