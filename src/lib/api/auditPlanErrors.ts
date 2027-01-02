import type { TFunction } from 'i18next'
import { ApiError } from '@/lib/api/client'
import { getUserErrorMessage } from '@/lib/errorMessages'

/** Names of the fields the audit plan service validates, so a refusal reads "Start date: ..." and not "startDate". */
const FIELD_LABELS = {
  startDate: 'cab.auditSchedule.startDate',
  endDate: 'cab.auditSchedule.endDate',
  leadAuditorId: 'cab.auditSchedule.leadAuditor',
  specialAuditReason: 'cab.auditPlanning.create.specialReason',
}

/**
 * Text for an audit plan call that failed. The service answers a refused step (409, 422) with a
 * sentence written for the CAB ("Cannot send audit plan: leadAuditorId must be assigned."), so that
 * sentence is shown as it is; every other failure goes through the shared error text.
 */
export function planErrorMessage(error: unknown, t: TFunction): string {
  if (error instanceof ApiError && error.code === 'NOT_PAID') return t('memberAccess.blocked.NOT_PAID')
  if (error instanceof ApiError && error.code === 'AGREEMENT_NOT_SIGNED') return t('cab.auditPlanning.gate.title')
  if (error instanceof ApiError && error.code === 'AUDIT_NOT_DUE') return t('cab.auditPlanning.gate.auditOrder')
  if (error instanceof ApiError && (error.status === 409 || error.status === 422) && error.message) return error.message
  return getUserErrorMessage(error, t, { fieldLabels: FIELD_LABELS })
}
