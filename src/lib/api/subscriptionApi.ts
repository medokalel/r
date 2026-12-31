/** Subscriptions: the CAB's own access, plan and receipts, and the Super Admin's plans and approvals. */
import { API_BASE_URL } from '@/lib/api/config'
import { authorizedRequest } from '@/lib/api/authorizedClient'
import type { BankTransferDetails } from '@/lib/api/cabQuotationApi'
import i18n from '@/i18n'
import type { AccessState, CatalogueModule } from '@/lib/subscription/access'

export type BillingPeriod = 'MONTHLY' | 'YEARLY'

/** Amounts are strings like "99.00", exactly as the server keeps them. null = not sold for that period. */
export interface Prices {
  monthlyPrice: string | null
  yearlyPrice: string | null
}
export const priceFor = (item: Prices, period: BillingPeriod) => (period === 'YEARLY' ? item.yearlyPrice : item.monthlyPrice)

/** null = unlimited, 0 = not included. The last two are per month. */
export interface Limits {
  teamLimit: number | null
  certificateLimit: number | null
  iafApiCalls?: number | null
  supportHours?: number | null
}

/** Modules the Super Admin added are not in the language files: their names come with the data and join them here. */
const learn = (names: Record<string, string> = {}) => {
  for (const [code, name] of Object.entries(names)) for (const lng of ['en', 'ar']) i18n.addResource(lng, 'translation', `subscription.modules.${code}`, name)
}
const learnCatalogue = <T extends { catalogue: CatalogueModule[] }>(data: T): T => {
  learn(Object.fromEntries(data.catalogue.flatMap((m) => (m.name ? [[m.code, m.name]] : []))))
  return data
}
const learnAccess = <T extends CabAccess>(access: T): T => {
  for (const plan of [access.current, access.ended, access.request, access.request?.selection]) learn(plan?.extraNames)
  return access
}

/** What a CAB picks: a ready-made plan, or a custom one: the plan it starts from, its modules and its total team size. */
export type PlanChoice = { billingPeriod: BillingPeriod; couponCode?: string } & ({ planId: string } | { basePlanId: string; modules: string[]; teamMembers: number })
export type PriceLine =
  | { kind: 'PLAN'; name: string; amount: string }
  | { kind: 'MODULE'; code: string; amount: string }
  | { kind: 'MEMBERS'; quantity: number; unitPrice: string; amount: string }
/** A choice with every price, worked out by the server. */
export interface Selection extends Limits {
  planId: string | null
  planName: string
  /** The plan a custom one starts from: its team members are included. */
  basePlanId?: string
  basePlanName?: string
  modules: string[]
  extraNames?: Record<string, string>
  billingPeriod: BillingPeriod
  currency: string
  items: PriceLine[]
  subtotal: string
  vatRate: string
  vatAmount: string
  total: string
  /** Comes off the subtotal, before the VAT, for this one payment. */
  coupon?: { code: string; percent: number; discount: string }
}

export interface SubscriptionInfo extends Limits {
  id: string
  /** null = a custom plan */
  planId: string | null
  planName: string
  basePlanId: string | null
  modules: string[]
  extraNames?: Record<string, string>
  price: string
  currency: string
  billingPeriod: BillingPeriod
  startDate: string | null
  endDate: string | null
}

/** What was sent to pay. Payments from before the bank details were asked for have none. */
interface PaymentInfo {
  receiptName?: string
  bankDetails?: BankTransferDetails | null
}

export interface PlanRequestInfo extends SubscriptionInfo, PaymentInfo {
  state: 'PENDING' | 'REJECTED'
  /** Set when it renews the running plan: its new period is counted from this date. */
  renewsFrom: string | null
  paymentId: string | null
  submittedAt: string | null
  rejectionReason: string | null
  selection: Selection | null
}

export interface CabAccess extends AccessState {
  setupCompleted: boolean
  setupStarted?: boolean
  /** The zone every date and time is shown in; null until the CAB has chosen one. */
  timeZone: string | null
  /** The modules that are not in the plan. */
  missing: string[]
  limits: { teamMembers: number | null; certificates: number | null; iafApiCalls: number | null; supportHours: number | null }
  usage: { teamMembers: number; certificates: number }
  current: SubscriptionInfo | null
  ended: SubscriptionInfo | null
  request: PlanRequestInfo | null
}

export interface Plan extends Prices, Limits {
  id: string
  name: string
  description: string
  isActive: boolean
  modules: string[]
}
export interface AdminPlan extends Plan {
  subscriptions: number
}
export type PlanInput = Omit<Plan, 'id'>

/** The named users of a custom plan are those of the plan it starts from. */
export interface CustomRules extends Omit<Limits, 'teamLimit'> {
  enabled: boolean
  extraMemberMonthlyPrice: string | null
  extraMemberYearlyPrice: string | null
}
/** What CABs can buy: the visible plans and the modules sold in custom plans. */
export interface Offer {
  currency: string
  vatRate: string
  catalogue: CatalogueModule[]
  plans: Plan[]
  custom: CustomRules & { modules: (Prices & { code: string })[] }
}
/** The Super Admin's side of the same prices, with every module, sold or not. */
export interface Pricing {
  currency: string
  vatRate: string
  custom: CustomRules
  modules: (Prices & { code: string; sold: boolean })[]
}

export interface TeamMember {
  id: string
  employeeCode: string
  professionalRole: string | null
  status: 'ACTIVE' | 'INACTIVE'
  fullName: string | null
  email: string
}

export interface CabRow extends CabAccess {
  id: string
  name: string
  contactName: string
  email: string
  registeredAt: string
  /** false = the Super Admin switched the account off */
  isActive: boolean
}
export interface ReceiptRecord extends PaymentInfo {
  id: string
  status: 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED'
  amount: string
  currency: string
  planId: string | null
  planName: string
  selection: Selection | null
  billingPeriod: BillingPeriod
  startDate: string | null
  endDate: string | null
  notes: string | null
  submittedAt: string
  reviewedBy: string | null
  reviewedAt: string | null
  rejectionReason: string | null
  emailSentAt: string | null
  emailError: string | null
}
export interface CabDetails extends CabRow {
  payments: ReceiptRecord[]
}

const json = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? undefined : JSON.stringify(body) })

export const getCabAccess = () => authorizedRequest<CabAccess>('/cab/access').then(learnAccess)
export const getOffer = () => authorizedRequest<Offer>('/cab/subscriptions/plans').then(learnCatalogue)
export const getQuote = (choice: PlanChoice) => authorizedRequest<Selection & { renewsFrom: string | null }>('/cab/subscriptions/quote', json('POST', choice))
/** `total` is the total on the screen: the server refuses the request when it is not the real one. */
export const requestPlan = (choice: PlanChoice, total: string, receipt: File, details: BankTransferDetails) => {
  const body = new FormData()
  for (const [key, value] of Object.entries(choice)) for (const one of [value ?? []].flat()) body.append(key, String(one))
  body.append('expectedTotal', total)
  for (const [name, value] of Object.entries(details)) body.append(name, value ?? '')
  body.append('receipt', receipt)
  return authorizedRequest<CabAccess>('/cab/subscriptions/request', { method: 'POST', body }).then(learnAccess)
}
export const getTeam = () => authorizedRequest<TeamMember[]>('/cab/subscriptions/team')
export const saveActiveTeam = (memberIds: string[]) => authorizedRequest<CabAccess>('/cab/subscriptions/team', json('PUT', { memberIds }))

const ADMIN = '/super-admin'
export const listPlans = () => authorizedRequest<{ plans: AdminPlan[]; catalogue: CatalogueModule[] }>(`${ADMIN}/plans`).then(learnCatalogue)
export const savePlan = (id: string | null, plan: Partial<PlanInput>) =>
  authorizedRequest<AdminPlan>(id ? `${ADMIN}/plans/${id}` : `${ADMIN}/plans`, json(id ? 'PATCH' : 'POST', plan))
export const getPricing = () => authorizedRequest<Pricing & { catalogue: CatalogueModule[] }>(`${ADMIN}/pricing`).then(learnCatalogue)
export const savePricing = (pricing: Pricing) => authorizedRequest<Pricing>(`${ADMIN}/pricing`, json('PUT', pricing))
/** A module that is not on the website yet: it can be put in plans and priced like the others. */
export const createModule = (name: string) => authorizedRequest<{ id: string; code: string; name: string }>(`${ADMIN}/modules`, json('POST', { name }))
export const deleteModule = (id: string) => authorizedRequest<void>(`${ADMIN}/modules/${id}`, json('DELETE'))
export const deletePlan = (id: string) => authorizedRequest<void>(`${ADMIN}/plans/${id}`, json('DELETE'))
export interface Coupon {
  id: string
  code: string
  discountPercentage: number
  /** How many CABs can use it: each CAB once. */
  usageLimit: number
  usedCount: number
  expiresAt: string
  isActive: boolean
}
export const listCoupons = (page: number, limit: number) =>
  authorizedRequest<{ items: Coupon[]; pagination: { totalPages: number } }>(`${ADMIN}/coupons?page=${page}&limit=${limit}`)
export const saveCoupon = (id: string | null, coupon: Partial<Omit<Coupon, 'id' | 'usedCount'>>) =>
  authorizedRequest<Coupon>(id ? `${ADMIN}/coupons/${id}` : `${ADMIN}/coupons`, json(id ? 'PATCH' : 'POST', coupon))
/** Emails it to these CABs. `failed` holds the names of those that did not get it. */
export const sendCoupon = (id: string, cabIds: string[]) => authorizedRequest<{ sent: number; failed: string[] }>(`${ADMIN}/coupons/${id}/send`, json('POST', { cabIds }))

/** Empty values are ignored. `planId` is a plan's id or CUSTOM; a "to" is the first moment that no longer counts. */
export const listCabs = (query: Partial<Record<'search' | 'status' | 'planId' | 'startFrom' | 'startTo' | 'registeredFrom' | 'registeredTo' | 'page' | 'limit', string>>) =>
  authorizedRequest<{ items: CabRow[]; pagination: { page: number; limit: number; total: number; totalPages: number } }>(
    `${ADMIN}/subscriptions?${new URLSearchParams(query)}`,
  )
/** One approved payment. `number` is null for those from before invoices existed; the days are YYYY-MM-DD. */
export interface SubscriptionInvoice {
  id: string
  number: string | null
  date: string
  currency: string
  cabId: string
  cabName: string
  cabEmail: string
  planId: string | null
  planName: string
  billingPeriod: BillingPeriod
  from: string | null
  to: string | null
  /** before tax */
  revenue: number
  tax: number
  total: number
}
export const listSubscriptionInvoices = () => authorizedRequest<SubscriptionInvoice[]>(`${ADMIN}/invoices`)
export const getCab = (id: string) =>
  authorizedRequest<CabDetails>(`${ADMIN}/subscriptions/${id}`).then((cab) => {
    for (const payment of cab.payments) learn(payment.selection?.extraNames)
    return learnAccess(cab)
  })
export const setCabActive = (id: string, isActive: boolean) => authorizedRequest<CabDetails>(`${ADMIN}/subscriptions/${id}/active`, json('PUT', { isActive }))
export const saveCustomPlan = (cabId: string, plan: Limits & { modules: string[] }) =>
  authorizedRequest<CabDetails>(`${ADMIN}/subscriptions/${cabId}/custom-plan`, json('PUT', plan))
export const approveReceipt = (id: string) => authorizedRequest<CabDetails>(`${ADMIN}/subscriptions/payments/${id}/approve`, json('POST'))
export const rejectReceipt = (id: string, reason: string) => authorizedRequest<CabDetails>(`${ADMIN}/subscriptions/payments/${id}/reject`, json('POST', { reason }))
export const resendDecisionEmail = (id: string) => authorizedRequest<{ emailSentAt: string }>(`${ADMIN}/subscriptions/payments/${id}/resend-email`, json('POST'))

/** A private receipt: only `fetchFile` can read it, with the sign-in. */
export const receiptLink = (paymentId: string, owner: 'cab' | 'admin') =>
  `${API_BASE_URL}${owner === 'admin' ? ADMIN : '/cab'}/subscriptions/payments/${paymentId}/receipt`
