/** Subscriptions: the CAB's own access, plan and receipts, and the Super Admin's plans and approvals. */
import { API_BASE_URL } from '@/lib/api/config'
import { authorizedRequest } from '@/lib/api/authorizedClient'
import { getAuthToken } from '@/lib/authStorage'
import type { AccessState, CatalogueModule } from '@/lib/subscription/access'

export type BillingPeriod = 'MONTHLY' | 'YEARLY'

/** Amounts are strings like "99.00", exactly as the server keeps them. null = not sold for that period. */
export interface Prices {
  monthlyPrice: string | null
  yearlyPrice: string | null
}
export const priceFor = (item: Prices, period: BillingPeriod) => (period === 'YEARLY' ? item.yearlyPrice : item.monthlyPrice)

/** What a CAB picks: a ready-made plan, or a custom one: the plan it starts from, its modules and its total team size. */
export type PlanChoice = { billingPeriod: BillingPeriod } & ({ planId: string } | { basePlanId: string; modules: string[]; teamMembers: number })
export type PriceLine =
  | { kind: 'PLAN'; name: string; amount: string }
  | { kind: 'MODULE'; code: string; amount: string }
  | { kind: 'MEMBERS'; quantity: number; unitPrice: string; amount: string }
/** A choice with every price, worked out by the server. */
export interface Selection {
  planId: string | null
  planName: string
  /** The plan a custom one starts from: its team members are included. */
  basePlanId?: string
  basePlanName?: string
  modules: string[]
  teamLimit: number | null
  certificateLimit: number | null
  billingPeriod: BillingPeriod
  currency: string
  items: PriceLine[]
  subtotal: string
  vatRate: string
  vatAmount: string
  total: string
}

export interface SubscriptionInfo {
  id: string
  /** null = a custom plan */
  planId: string | null
  planName: string
  basePlanId: string | null
  modules: string[]
  teamLimit: number | null
  certificateLimit: number | null
  price: string
  currency: string
  billingPeriod: BillingPeriod
  startDate: string | null
  endDate: string | null
}

export interface PlanRequestInfo extends SubscriptionInfo {
  state: 'PENDING' | 'REJECTED' | 'SCHEDULED'
  /** null = as soon as it is approved */
  effectiveDate: string | null
  paymentId: string | null
  submittedAt: string | null
  rejectionReason: string | null
  selection: Selection | null
}

export interface CabAccess extends AccessState {
  setupCompleted: boolean
  /** The modules that are not in the plan. */
  missing: string[]
  limits: { teamMembers: number | null; certificates: number | null }
  usage: { teamMembers: number; certificates: number }
  current: SubscriptionInfo | null
  ended: SubscriptionInfo | null
  request: PlanRequestInfo | null
}

export interface Plan extends Prices {
  id: string
  name: string
  description: string
  teamLimit: number | null
  certificateLimit: number | null
  isActive: boolean
  modules: string[]
}
export interface AdminPlan extends Plan {
  subscriptions: number
}
export type PlanInput = Omit<Plan, 'id'>

export interface CustomRules {
  enabled: boolean
  certificateLimit: number | null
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
export interface ReceiptRecord {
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
  paymentReference: string | null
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

export const getCabAccess = () => authorizedRequest<CabAccess>('/cab/access')
export const getOffer = () => authorizedRequest<Offer>('/cab/subscriptions/plans')
export const getQuote = (choice: PlanChoice) => authorizedRequest<Selection>('/cab/subscriptions/quote', json('POST', choice))
/** `total` is the total on the screen: the server refuses the request when it is not the real one. */
export const requestPlan = (choice: PlanChoice, total: string, receipt: File, paymentReference: string) => {
  const body = new FormData()
  for (const [key, value] of Object.entries(choice)) for (const one of [value].flat()) body.append(key, String(one))
  body.append('expectedTotal', total)
  body.append('paymentReference', paymentReference)
  body.append('receipt', receipt)
  return authorizedRequest<CabAccess>('/cab/subscriptions/request', { method: 'POST', body })
}
export const getTeam = () => authorizedRequest<TeamMember[]>('/cab/subscriptions/team')
export const saveActiveTeam = (memberIds: string[]) => authorizedRequest<CabAccess>('/cab/subscriptions/team', json('PUT', { memberIds }))

const ADMIN = '/super-admin'
export const listPlans = () => authorizedRequest<{ plans: AdminPlan[]; catalogue: CatalogueModule[] }>(`${ADMIN}/plans`)
export const savePlan = (id: string | null, plan: Partial<PlanInput>) =>
  authorizedRequest<AdminPlan>(id ? `${ADMIN}/plans/${id}` : `${ADMIN}/plans`, json(id ? 'PATCH' : 'POST', plan))
export const getPricing = () => authorizedRequest<Pricing & { catalogue: CatalogueModule[] }>(`${ADMIN}/pricing`)
export const savePricing = (pricing: Pricing) => authorizedRequest<Pricing>(`${ADMIN}/pricing`, json('PUT', pricing))
export const deletePlan = (id: string) => authorizedRequest<void>(`${ADMIN}/plans/${id}`, json('DELETE'))
/** Empty values are ignored. `planId` is a plan's id or CUSTOM; a "to" is the first moment that no longer counts. */
export const listCabs = (query: Record<'search' | 'status' | 'planId' | 'startFrom' | 'startTo' | 'registeredFrom' | 'registeredTo' | 'page', string>) =>
  authorizedRequest<{ items: CabRow[]; pagination: { page: number; limit: number; total: number; totalPages: number } }>(
    `${ADMIN}/subscriptions?${new URLSearchParams(query)}`,
  )
export const getCab = (id: string) => authorizedRequest<CabDetails>(`${ADMIN}/subscriptions/${id}`)
export const setCabActive = (id: string, isActive: boolean) => authorizedRequest<CabDetails>(`${ADMIN}/subscriptions/${id}/active`, json('PUT', { isActive }))
export const saveCustomPlan = (cabId: string, plan: { modules: string[]; teamLimit: number | null; certificateLimit: number | null }) =>
  authorizedRequest<CabDetails>(`${ADMIN}/subscriptions/${cabId}/custom-plan`, json('PUT', plan))
export const approveReceipt = (id: string) => authorizedRequest<CabDetails>(`${ADMIN}/subscriptions/payments/${id}/approve`, json('POST'))
export const rejectReceipt = (id: string, reason: string) => authorizedRequest<CabDetails>(`${ADMIN}/subscriptions/payments/${id}/reject`, json('POST', { reason }))
export const resendDecisionEmail = (id: string) => authorizedRequest<{ emailSentAt: string }>(`${ADMIN}/subscriptions/payments/${id}/resend-email`, json('POST'))

/** Opens a private receipt in a new tab. The tab is opened first, so the browser does not block it as a pop-up. */
export async function openReceipt(paymentId: string, owner: 'cab' | 'admin'): Promise<void> {
  const tab = window.open('', '_blank')
  try {
    const path = owner === 'admin' ? `${ADMIN}/subscriptions/payments` : '/cab/subscriptions/payments'
    const response = await fetch(`${API_BASE_URL}${path}/${paymentId}/receipt`, { headers: { Authorization: `Bearer ${getAuthToken()}` } })
    if (!response.ok) throw new Error('Receipt not available')
    const url = URL.createObjectURL(await response.blob())
    if (tab) tab.location.href = url
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch (error) {
    tab?.close()
    throw error
  }
}
