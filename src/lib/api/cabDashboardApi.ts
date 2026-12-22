import { authorizedRequest } from '@/lib/api/authorizedClient'

/** CAB dashboard data layer, wired to GET /cab/dashboard. */

export type CabDashboardStatTrendDirection = 'up' | 'down'

export interface CabDashboardStatTrend {
  direction: CabDashboardStatTrendDirection
  percentage: number
}

export interface CabDashboardStats {
  newApplications: number
  pendingReviews: number
  upcomingAudits: number
  technicalReviewsPending: number
  decisionsPending: number
  certificatesToIssue: number
  outstandingPayments: number
  /** Displayed as a currency amount instead of the "View all" link. */
  outstandingPaymentsEgp: number
  /** Displayed as the card's main value (with an "EGP" unit) instead of a plain count. */
  freelancerPayablesEgp: number
  /** Week-over-week change shown under each card's main value, keyed by the fields above. */
  trends: Partial<Record<
    | 'newApplications'
    | 'pendingReviews'
    | 'upcomingAudits'
    | 'technicalReviewsPending'
    | 'decisionsPending'
    | 'certificatesToIssue'
    | 'outstandingPayments'
    | 'freelancerPayablesEgp',
    CabDashboardStatTrend
  >>
}

export interface ApplicationsByStageEntry {
  stageKey: string
  count: number
  color: string
}

export interface AuditsOverviewEntry {
  stageKey: string
  stage1: number
  stage2: number
}

export interface CertificationDecisionEntry {
  decisionKey: string
  count: number
  color: string
}

export type WorkQueuePriority = 'high' | 'medium' | 'low'

export interface WorkQueueItem {
  id: string
  titleKey: string
  clientName: string
  priority: WorkQueuePriority
  dueDate: string
}

export type CabActivityType = 'certificateIssued' | 'auditCompleted' | 'infoRequested' | 'reviewAssigned' | 'paymentReceived'

export interface CabActivityItem {
  id: string
  type: CabActivityType
  titleKey: string
  entityName: string
  actorName?: string
  occurredAt: string
}

interface CabDashboardData {
  stats: CabDashboardStats
  applicationsByStage: ApplicationsByStageEntry[]
  auditsOverview: AuditsOverviewEntry[]
  certificationDecisions: CertificationDecisionEntry[]
  workQueue: WorkQueueItem[]
  recentActivity: CabActivityItem[]
  today: string
}

// One request feeds every dashboard widget; the page asks for all of them at once.
let pending: Promise<CabDashboardData> | null = null
function load(): Promise<CabDashboardData> {
  if (!pending) {
    pending = authorizedRequest<CabDashboardData>('/cab/dashboard')
    // Drop the cache right away so the next visit shows fresh numbers.
    setTimeout(() => (pending = null), 1000)
  }
  return pending
}

export const getCabDashboardStats = () => load().then((d) => d.stats)
export const getApplicationsByStage = () => load().then((d) => d.applicationsByStage)
export const getAuditsOverview = () => load().then((d) => d.auditsOverview)
export const getCertificationDecisions = () => load().then((d) => d.certificationDecisions)
export const getWorkQueue = () => load().then((d) => d.workQueue)
export const getCabRecentActivity = () => load().then((d) => d.recentActivity)
