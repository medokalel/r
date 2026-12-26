/** Subscriptions: the CAB's own access, plan and receipts, and the Super Admin's plans and approvals. */
import { API_BASE_URL } from '@/lib/api/config'
import { authorizedRequest } from '@/lib/api/authorizedClient'
import { getAuthToken } from '@/lib/authStorage'
import type { AccessState, CabStatus, CatalogueModule } from '@/lib/subscription/access'

export type BillingPeriod = 'MONTHLY' | 'YEARLY'

export interface SubscriptionInfo {
  id: string
  planId: string
  planName: string
  price: number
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
}

export interface CabAccess extends AccessState {
  setupCompleted: boolean
  limits: { teamMembers: number | null; certificates: number | null }
  usage: { teamMembers: number }
  current: SubscriptionInfo | null
  ended: SubscriptionInfo | null
  request: PlanRequestInfo | null
}

export interface Plan {
  id: string
  name: string
  description: string
  price: number
  currency: string
  billingPeriod: BillingPeriod
  teamLimit: number | null
  certificateLimit: number | null
  isActive: boolean
  modules: string[]
}
export interface AdminPlan extends Plan {
  subscriptions: number
}
export type PlanInput = Omit<Plan, 'id'>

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
}
export interface ReceiptRecord {
  id: string
  status: 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED'
  amount: number
  currency: string
  planName: string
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
export const getActivePlans = () => authorizedRequest<Plan[]>('/cab/subscriptions/plans')
export const requestPlan = (planId: string, receipt: File, paymentReference: string) => {
  const body = new FormData()
  body.append('planId', planId)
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
export const deletePlan = (id: string) => authorizedRequest<void>(`${ADMIN}/plans/${id}`, json('DELETE'))
export const listCabs = (query: { search: string; status: CabStatus | ''; page: number }) =>
  authorizedRequest<{ items: CabRow[]; pagination: { page: number; limit: number; total: number; totalPages: number } }>(
    `${ADMIN}/subscriptions?${new URLSearchParams({ ...query, page: String(query.page) })}`,
  )
export const getCab = (id: string) => authorizedRequest<CabDetails>(`${ADMIN}/subscriptions/${id}`)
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
