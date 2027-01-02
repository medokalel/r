import type { CabLetterhead } from '@/lib/export/exportBranding'
import type { Approval } from '@/lib/api/memberApi'
import { authorizedRequest, everyItem } from '@/lib/api/authorizedClient'
import type { FsmsDurationPayload, FsmsDurationResult } from '@/lib/api/fsmsDurationApi'
import type {
  AuditEngineTrace,
  EnmsInputsPayload,
  WorkbookQuotationInputs,
} from '@/lib/api/workbookEngineApi'

export const QUOTATION_CURRENCIES = ['SAR', 'USD', 'EGP', 'EUR', 'GBP'] as const

export type QuotationStatus = 'CREATED' | 'DRAFT' | 'ISSUED' | 'ACCEPTED' | 'REJECTED' | 'CANCELLED'
export type PaymentReceiptStatus = 'NONE' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED'

/** What the client enters about the bank transfer when paying. */
export interface BankTransferDetails {
  bankName: string
  accountHolder: string
  /** Account number or IBAN. */
  accountNumber: string
  /** YYYY-MM-DD */
  transferDate: string
  transferReference: string | null
}

export interface PaymentReceiptInfo {
  status: PaymentReceiptStatus
  fileUrl: string | null
  fileName: string | null
  originalName: string | null
  mimeType: string | null
  fileSize: number | null
  uploadedAt: string | null
  reviewNote: string | null
  reviewedAt: string | null
  bankDetails?: BankTransferDetails | null
}

export interface CabPricingConfig {
  id: string
  standardId: string | null
  /** Decimal strings, e.g. taxRate "0.1500" = 15%. */
  dailyRate: string
  taxRate: string
  currency: string
  isActive: boolean
  standard: { id: string; code: string; name: string } | null
}

export interface QuotationItem {
  name: string
  cost: number
}

export interface QuotationEvent {
  id: string
  standardCode: string
  auditEventType: 'STAGE_1' | 'STAGE_2' | 'SURVEILLANCE_1' | 'SURVEILLANCE_2' | 'RECERTIFICATION'
  sequenceOrder: number
  auditDays: string
  dailyRate: string
  auditFee: string
  manualOverride: boolean
  overrideReason?: string | null
  policyVerificationStatus: 'VERIFIED' | 'NEEDS_REVIEW' | 'BLOCKED'
}

export interface Quotation {
  id: string
  applicationId: string
  applicationNumber?: string | null
  clientName?: string | null
  quotationNumber: string | null
  version?: number
  status: QuotationStatus
  cabName: string | null
  /** The letterhead of the offer; only on a single quotation, not in a list. */
  cab?: CabLetterhead & { logoUrl?: string | null }
  standardCodesUsed: string[]
  standardBreakdown?: Array<{ standardCode: string; dailyRate: string; initialAuditDays: string; initialAuditFee: string; totalAuditDays: string; totalAuditFee: string }>
  employeeCountUsed: number
  currency: string
  dailyRate: string
  initialAuditDays: string | null
  /** Audit days of each stage, by event type; Stage 1 + Stage 2 add up to the initial audit days. */
  stageDays?: Record<string, number>
  initialAuditFee: string | null
  totalAuditDays: string
  totalAuditFee: string
  travelExpenses: string
  additionalItems: QuotationItem[]
  additionalItemsTotal: string
  startDate: string
  offerEndDate: string | null
  taxRate: string
  taxAmount: string
  totalAmount: string
  /** Optional quotation-wide discount (CAB only; stripped from the client view). */
  discountPercent?: string
  discountAmount?: string
  subtotalBeforeDiscount?: string
  /** Tax-inclusive total before the discount — visible to the client. */
  totalBeforeDiscount?: string
  /** Client view only: whether a discount was applied. */
  hasDiscount?: boolean
  isProvisional: boolean
  provisionalDisclaimer: string | null
  fsmsInputs?: FsmsDurationPayload | null
  fsmsCalculation?: FsmsDurationResult | null
  integrationReductionPct?: string | null
  integrationReductionJustification?: string | null
  auditEngineTrace?: AuditEngineTrace | null
  events: QuotationEvent[]
  createdAt: string
  updatedAt: string
  /** The technical manager's answer about the audit days as they are now (CAB only). */
  daysApproval?: Approval | null
  /** The CAB's message to the client. */
  notes?: string | null
  rejectionReason?: string | null
  rejectedAt?: string | null
  acceptedAt?: string | null
  lastRejection?: { reason: string | null; at: string } | null
  paymentReceipt?: PaymentReceiptInfo
  receiptStatus?: PaymentReceiptStatus
  receiptFileUrl?: string | null
  receiptFileName?: string | null
  receiptMimeType?: string | null
  receiptFileSize?: number | null
  receiptUploadedAt?: string | null
  receiptReviewNote?: string | null
  receiptReviewedAt?: string | null
}

export interface QuotationList {
  items: Quotation[]
  total: number
  page: number
  limit: number
  totalPages: number
}

export interface CreateQuotationPayload {
  travelExpenses: number
  additionalItems?: QuotationItem[]
  complexities?: Record<string, string>
  fsmsInputs?: FsmsDurationPayload | { foodCategory: string; studies: number; fteEmployees?: number | null; fsscVersion?: 'V6' | 'V7' }
  enmsInputs?: EnmsInputsPayload
  workbookInputs?: WorkbookQuotationInputs
  offerEndDate?: string | null
  notes?: string | null
  internalNotes?: string | null
}

export interface UpdateQuotationPayload {
  travelExpenses?: number
  taxRate?: number
  /** 0-100; 0 removes the discount. */
  discountPercent?: number
  additionalItems?: QuotationItem[]
  offerEndDate?: string | null
  notes?: string | null
  internalNotes?: string | null
}

const json = (body: unknown) => ({ method: 'POST', body: JSON.stringify(body) })
const quotationPath = (id: string) => `/cab/quotations/${encodeURIComponent(id)}`

// --- Pricing configuration (daily rate / tax rate / currency) ---

export function listPricingConfigs(): Promise<CabPricingConfig[]> {
  return authorizedRequest('/cab/pricing-config')
}

/** Global default when standardId is omitted. taxRate is a decimal (0.15 = 15%). */
export async function upsertPricingConfig(payload: {
  dailyRate: number
  currency: string
  taxRate: number
  standardId?: string | null
}): Promise<CabPricingConfig> {
  // The quotation API prefers per-standard pricing. Keep its currency aligned
  // with the CAB profile without changing each standard's rate or tax.
  if (payload.standardId == null) {
    const configs = await listPricingConfigs()
    for (const config of configs) {
      if (config.isActive && config.standardId && config.currency !== payload.currency) {
        await authorizedRequest('/cab/pricing-config', json({
          standardId: config.standardId,
          dailyRate: Number(config.dailyRate),
          taxRate: Number(config.taxRate),
          currency: payload.currency,
        }))
      }
    }
  }
  return authorizedRequest('/cab/pricing-config', json(payload))
}

/** Re-read the saved profile so an open quotation cannot restore an old currency. */
export async function prepareQuotationPricing(dailyRate: number): Promise<CabPricingConfig> {
  const configs = await listPricingConfigs()
  const pricing = configs.find((config) => config.isActive && config.standardId === null)
  if (!pricing) throw new Error('Save the quotation pricing in the CAB profile first.')
  return upsertPricingConfig({ dailyRate, currency: pricing.currency, taxRate: Number(pricing.taxRate) })
}

export function deactivatePricingConfig(configId: string): Promise<{ message: string }> {
  return authorizedRequest(`/cab/pricing-config/${encodeURIComponent(configId)}`, { method: 'DELETE' })
}

// --- Quotations ---

export function createQuotation(applicationId: string, payload: CreateQuotationPayload): Promise<Quotation> {
  return authorizedRequest(
    `/cab/certification-applications/${encodeURIComponent(applicationId)}/quotation`,
    json(payload),
  )
}

export function listQuotations(
  params: { applicationId?: string; status?: QuotationStatus; page?: number; limit?: number } = {},
): Promise<QuotationList> {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) if (value !== undefined) query.set(key, String(value))
  const suffix = query.toString()
  return authorizedRequest(`/cab/quotations${suffix ? `?${suffix}` : ''}`)
}

/** Every quotation, or every one with this status. */
export const listAllQuotations = (status?: QuotationStatus) =>
  everyItem<QuotationList['items'][number]>(`/cab/quotations${status ? `?status=${status}` : ''}`)

export function getQuotation(quotationId: string): Promise<Quotation> {
  return authorizedRequest(quotationPath(quotationId))
}

export function updateQuotation(quotationId: string, payload: UpdateQuotationPayload): Promise<Quotation> {
  return authorizedRequest(quotationPath(quotationId), { method: 'PATCH', body: JSON.stringify(payload) })
}

export function overrideEventDays(
  quotationId: string,
  eventId: string,
  appliedDays: number,
  overrideReason?: string | null,
): Promise<Quotation> {
  return authorizedRequest(`${quotationPath(quotationId)}/events/${encodeURIComponent(eventId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ appliedDays, ...(overrideReason ? { overrideReason } : {}) }),
  })
}

export type QuotationTransition = 'issue' | 'accept' | 'reject' | 'cancel' | 'reopen'

/** issue: CREATED|DRAFT→ISSUED · reopen: REJECTED→DRAFT · accept/reject: ISSUED→ACCEPTED/REJECTED · cancel: →CANCELLED. */
export function transitionQuotation(
  quotationId: string,
  action: QuotationTransition,
  note?: string,
): Promise<Quotation> {
  return authorizedRequest(`${quotationPath(quotationId)}/${action}`, json({ note: note?.trim() || null }))
}

export const answerAuditDays = (quotationId: string, approved: boolean, note: string): Promise<Quotation> =>
  authorizedRequest(`${quotationPath(quotationId)}/days-approval`, json({ approved, note: note.trim() || null }))

export function reviewPaymentReceipt(
  quotationId: string,
  payload: { status: 'APPROVED' | 'REJECTED'; note?: string },
): Promise<Quotation> {
  return authorizedRequest(`${quotationPath(quotationId)}/receipt/review`, json({
    status: payload.status,
    note: payload.note?.trim() || null,
  }))
}
