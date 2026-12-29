import { useEffect, useMemo, useState } from 'react'
import type { TFunction } from 'i18next'
import { cabWorkflowStepsForStatus, type CabWorkflowOptions, type WorkflowStep } from '@/lib/workflowSteps'
import { isStoredFeasibilityComplete } from '@/lib/api/cabApplicationTechnicalFeasibilityApi'
import { getCabCertificationApplication } from '@/lib/api/cabCertificationApplicationApi'
import { listQuotations } from '@/lib/api/cabQuotationApi'
import { listCertificationAgreements } from '@/lib/api/cabCertificationAgreementsApi'
import { fetchAuditPlans } from '@/lib/api/cabAuditPlanningApi'
import { getCertificationCycles } from '@/lib/api/cabCertificationApi'

interface CachedReality {
  at: number
  data: CabWorkflowOptions
}

const CACHE_TTL_MS = 20_000
const realityCache = new Map<string, CachedReality>()

export function invalidateCabWorkflowReality(applicationId?: string) {
  if (!applicationId) {
    realityCache.clear()
    return
  }
  for (const key of realityCache.keys()) {
    if (key.startsWith(`${applicationId}|`)) realityCache.delete(key)
  }
}

export async function loadCabWorkflowReality(
  applicationId: string,
  orderNumber?: string | null,
  organizationId?: string | null,
): Promise<CabWorkflowOptions> {
  const cacheKey = `${applicationId}|${orderNumber ?? ''}|${organizationId ?? ''}`
  const hit = realityCache.get(cacheKey)
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.data

  const [application, quotationsRes, agreementsRes, plansRes, cyclesRes] = await Promise.all([
    getCabCertificationApplication(applicationId).catch(() => null),
    listQuotations({ applicationId, limit: 20 }).catch(() => null),
    listCertificationAgreements().catch(() => []),
    fetchAuditPlans().catch(() => []),
    getCertificationCycles().catch(() => []),
  ])

  const liveQuotation = [...(quotationsRes?.items ?? [])]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .find((q) => q.status !== 'CANCELLED')

  const receiptStatus =
    liveQuotation?.paymentReceipt?.status ?? liveQuotation?.receiptStatus ?? null

  const matchingAgreements = agreementsRes.filter((agr) => {
    if (orderNumber && agr.values?.applicationNumber === orderNumber) return true
    if (
      liveQuotation?.status === 'ACCEPTED' &&
      !agr.values?.applicationNumber &&
      organizationId &&
      agr.clientId === organizationId
    ) {
      return true
    }
    return false
  })
  const activeAgreement =
    matchingAgreements.find((agr) => agr.status === 'active') ??
    matchingAgreements.find((agr) => agr.status !== 'terminated') ??
    null

  const matchingPlans = plansRes.filter(
    (plan) =>
      (orderNumber && plan.applicationNumber === orderNumber) ||
      plan.applicationNumber === applicationId,
  )

  const hasAuditPlan = matchingPlans.length > 0
  const auditExecutionStarted = matchingPlans.some(
    (plan) =>
      plan.execution?.started ||
      plan.status === 'In progress' ||
      plan.status === 'Under review' ||
      plan.status === 'Completed',
  )
  const auditExecutionCompleted = matchingPlans.some(
    (plan) =>
      plan.status === 'Under review' ||
      plan.status === 'Completed' ||
      Boolean(plan.stageReport),
  )
  const hasReportOrDecision = matchingPlans.some(
    (plan) => plan.stageReport?.status === 'approved' || plan.stageReport?.status === 'issued',
  )

  const hasIssuedCertificate = cyclesRes.some(
    (cycle) =>
      cycle.applicationId === applicationId ||
      (Boolean(orderNumber) && cycle.applicationId === orderNumber),
  )

  const data: CabWorkflowOptions = {
    feasibilityComplete: application ? isStoredFeasibilityComplete(application.technicalFeasibility) : undefined,
    quotationStatus: liveQuotation?.status ?? null,
    paymentReceiptStatus: receiptStatus,
    hasInvoice: receiptStatus === 'APPROVED',
    agreementStatus: activeAgreement?.status ?? null,
    hasAuditPlan,
    auditExecutionStarted,
    auditExecutionCompleted,
    hasReportOrDecision,
    hasIssuedCertificate,
  }
  realityCache.set(cacheKey, { at: Date.now(), data })
  return data
}

export function useCabApplicationWorkflow(
  t: TFunction,
  params: {
    applicationId?: string | null
    orderNumber?: string | null
    organizationId?: string | null
    status?: string | null
    overrides?: CabWorkflowOptions
  },
): WorkflowStep[] {
  const { applicationId, orderNumber, organizationId, status, overrides } = params
  const [fetched, setFetched] = useState<CabWorkflowOptions>({})

  useEffect(() => {
    if (!applicationId) return
    let cancelled = false
    void loadCabWorkflowReality(applicationId, orderNumber, organizationId).then((result) => {
      if (!cancelled) setFetched(result)
    })
    return () => {
      cancelled = true
    }
  }, [applicationId, orderNumber, organizationId, status, overrides?.quotationStatus, overrides?.paymentReceiptStatus])

  const merged = useMemo<CabWorkflowOptions>(() => {
    const next: CabWorkflowOptions = { ...fetched }
    if (overrides) {
      for (const [k, v] of Object.entries(overrides)) {
        if (v !== undefined) (next as Record<string, unknown>)[k] = v
      }
    }
    return next
  }, [fetched, overrides])

  return useMemo(() => cabWorkflowStepsForStatus(t, status, merged), [t, status, merged])
}
