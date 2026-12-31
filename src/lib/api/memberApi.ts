/** A CAB's team members who sign in: the invitation they accept, and the home page of their role. */
import { apiRequest } from '@/lib/api/client'
import { authorizedRequest } from '@/lib/api/authorizedClient'
import type { NotificationDto } from '@/lib/api/notificationsApi'

export interface MemberInvite {
  email: string
  fullName: string | null
  roles: string[]
  cabName: string
  logoUrl: string | null
}

const post = (path: string, body: object) => apiRequest<MemberInvite>(path, { method: 'POST', body: JSON.stringify(body) })
export const readMemberInvite = (token: string) => post('/auth/member-invite', { token })
export const acceptMemberInvite = (token: string, password: string, confirmPassword: string) => post('/auth/member-invite/accept', { token, password, confirmPassword })

export type MemberCard =
  | 'newApplications' | 'applicationsInReview' | 'quotationsWithClient' | 'agreementsWithClient'
  | 'reportsToReview' | 'decisionsToRecord' | 'agreementsToCountersign'
  | 'daysToApprove' | 'teamsToCheck' | 'agreementsToApprove' | 'auditsToPlan'
  | 'myUpcomingAudits' | 'myRunningAudits' | 'reportsReturned' | 'myOpenFindings'
  | 'receiptsToReview' | 'waitingForPayment' | 'paymentsApproved'

export interface MemberTask {
  kind: 'reviewReport' | 'issueReport' | 'recordDecision' | 'fixReport' | 'continueAudit'
    | 'approveDays' | 'fixDays' | 'sendQuotation'
    | 'approveAgreement' | 'fixAgreement' | 'sendAgreement'
    | 'approveTeam' | 'fixTeam' | 'answerAssignment' | 'planAudit' | 'planStage2' | 'prepareAgreement'
  /** The decision's id, the application's id (quotations), the agreement number, or the plan number. */
  id: string
  reference: string
  client: string
  since: string
}

export interface MemberHome {
  cards: { key: MemberCard; count: number }[]
  tasks: MemberTask[]
  /** null for roles that do not work on audits. */
  audits: { planNumber: string; client: string; stage: string; startDate: string; endDate: string }[] | null
  notifications: NotificationDto[]
}

/** An answer inside the CAB before something goes to the client: the audit days, the agreement or the audit team. */
export interface Approval {
  status: 'APPROVED' | 'RETURNED'
  name: string
  at: string
  note: string | null
}

export interface ActivityEntry {
  id: string
  name: string
  roles: string[]
  action: string
  module: string
  target: string
  createdAt: string
}
export const getActivityLog = (page: number) => authorizedRequest<{ items: ActivityEntry[]; page: number; pages: number; total: number }>(`/cab/activity-log?page=${page}`)

export const getMemberHome = () => authorizedRequest<MemberHome>('/cab/member-dashboard')
