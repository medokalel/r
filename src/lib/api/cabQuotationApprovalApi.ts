import { getCabDisplayName } from '@/lib/api/cabApi'
import { getQuotation, listQuotations, type Quotation } from '@/lib/api/cabQuotationApi'

export type QuotationApprovalStatus = 'inProgress' | 'approved' | 'rejected'

export interface QuotationApprovalLineItem {
  id: number
  description: string
  basis: string
  quantity: string
  rate: string
  amount: string
}

export interface CabQuotationApproval {
  applicationId: string
  client: string
  applicationType: string
  certificationBody: string
  standardScheme: string
  sitesCount: number
  requestedOnDate: string
  requestedOnTime: string
  assignedTo: { name: string; initials: string; role: string }

  quotationNo: string
  version: string
  preparedBy: string
  preparedOn: string
  validUntil: string
  validityDays: number
  currency: string
  totalExcludingTaxes: string
  taxesPercent: number
  taxesAmount: string
  totalIncludingTaxes: string

  auditScopeDescription: string
  includedInScope: string[]

  lineItems: QuotationApprovalLineItem[]
  subTotal: string
  discountLabel: string
  discountAmount: string
  breakdownTotalExcludingTaxes: string

  sites: Array<{ name: string; address: string }>

  approval: {
    reviewStatus: string
    reviewedBy: string
    reviewedOn: string
    comments: string
  }

  internalComments: Array<{
    author: string
    initials: string
    role: string
    date: string
    time: string
    text: string
  }>

  approvalHistory: Array<{
    author: string
    initials: string
    date: string
    time: string
    text: string
    tag: string
  }>
}

const money = (value: string | number | null | undefined) =>
  Number(value ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const day = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }) : ''
const time = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : ''

const EVENT_LABEL: Record<string, string> = {
  STAGE_1: 'Stage 1 audit',
  STAGE_2: 'Stage 2 audit',
  SURVEILLANCE_1: 'Surveillance audit 1',
  SURVEILLANCE_2: 'Surveillance audit 2',
  RECERTIFICATION: 'Recertification audit',
}

function fromQuotation(q: Quotation): CabQuotationApproval {
  const lineItems: QuotationApprovalLineItem[] = [
    ...q.events.map((e) => ({
      description: `${e.standardCode} · ${EVENT_LABEL[e.auditEventType] ?? e.auditEventType}`,
      basis: 'Audit days',
      quantity: e.auditDays,
      rate: money(e.dailyRate),
      amount: money(e.auditFee),
    })),
    ...(Number(q.travelExpenses) > 0
      ? [{ description: 'Travel expenses', basis: 'Estimate', quantity: '1', rate: money(q.travelExpenses), amount: money(q.travelExpenses) }]
      : []),
    ...q.additionalItems.map((i) => ({ description: i.name, basis: 'Lump sum', quantity: '1', rate: money(i.cost), amount: money(i.cost) })),
  ].map((item, index) => ({ id: index + 1, ...item }))
  const validityDays = q.offerEndDate ? Math.max(0, Math.round((new Date(q.offerEndDate).getTime() - new Date(q.startDate).getTime()) / 86_400_000)) : 0
  const afterTax = Number(q.totalAmount)
  const taxAmount = Number(q.taxAmount)
  const status = q.status === 'ACCEPTED' ? 'approved' : q.status === 'REJECTED' ? 'rejected' : 'inProgress'
  return {
    applicationId: q.applicationNumber ?? q.applicationId,
    client: q.clientName ?? '',
    applicationType: 'Initial certification',
    certificationBody: q.cabName ?? '',
    standardScheme: q.standardCodesUsed.join(', '),
    sitesCount: 0,
    requestedOnDate: day(q.createdAt),
    requestedOnTime: time(q.createdAt),
    assignedTo: { name: q.cabName ?? '', initials: (q.cabName ?? '').slice(0, 2).toUpperCase(), role: '' },
    quotationNo: q.quotationNumber ?? '',
    version: String(q.version ?? 1),
    preparedBy: q.cabName ?? '',
    preparedOn: day(q.createdAt),
    validUntil: day(q.offerEndDate),
    validityDays,
    currency: q.currency,
    totalExcludingTaxes: money(afterTax - taxAmount),
    taxesPercent: Number(q.taxRate),
    taxesAmount: money(taxAmount),
    totalIncludingTaxes: money(afterTax),
    auditScopeDescription: q.notes ?? '',
    includedInScope: q.standardCodesUsed,
    lineItems,
    subTotal: money(q.subtotalBeforeDiscount ?? Number(q.totalAuditFee) + Number(q.additionalItemsTotal) + Number(q.travelExpenses)),
    discountLabel: q.discountPercent ? `${Number(q.discountPercent)}%` : '0%',
    discountAmount: money(q.discountAmount),
    breakdownTotalExcludingTaxes: money(afterTax - taxAmount),
    sites: [],
    approval: { reviewStatus: status, reviewedBy: q.cabName ?? '', reviewedOn: day(q.updatedAt), comments: q.rejectionReason ?? '' },
    internalComments: [],
    approvalHistory: [],
  }
}

const EMPTY: CabQuotationApproval = fromQuotation({
  id: '', applicationId: '', quotationNumber: null, status: 'DRAFT', cabName: null, standardCodesUsed: [], employeeCountUsed: 0,
  currency: '', dailyRate: '0', initialAuditDays: null, initialAuditFee: null, totalAuditDays: '0', totalAuditFee: '0', travelExpenses: '0',
  additionalItems: [], additionalItemsTotal: '0', startDate: '', offerEndDate: null, taxRate: '0', taxAmount: '0', totalAmount: '0',
  isProvisional: false, provisionalDisclaimer: null, events: [], createdAt: '', updatedAt: '',
})

/** The CAB's quotation for the application (the latest one when no application is given). */
export async function getCabQuotationApproval(applicationId?: string): Promise<CabQuotationApproval> {
  const [list, cabName] = await Promise.all([
    listQuotations({ applicationId, limit: 1 }).catch(() => null),
    getCabDisplayName().catch(() => ''),
  ])
  const first = list?.items?.[0]
  if (!first) return cabName ? { ...EMPTY, certificationBody: cabName } : EMPTY
  const detail = fromQuotation(await getQuotation(first.id))
  return cabName ? { ...detail, certificationBody: cabName } : detail
}
