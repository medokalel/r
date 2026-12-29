import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { AuditPlanLifecycleDialog } from '@/components/cab/auditPlanning/AuditPlanLifecycleDialog'
import { AuditStatusBadge } from '@/components/cab/auditPlanning/shared'
import type { AuditPlan } from '@/lib/api/cabAuditPlanningApi'
import {
  getLifecycleBlock,
  hasAuditReport,
  type LifecycleAction,
} from '@/lib/api/auditPlanLifecycleApi'
import {
  LIFECYCLE_ACTIONS,
  lifecycleActionLabel,
  lifecycleBlockMessage,
} from '@/lib/auditPlanLifecycleCopy'
import { cabAuditReportingPath } from '@/lib/routes'
import { isoToday } from '@/lib/timeZone'

interface AuditPlanLifecycleBarProps {
  plan: AuditPlan
  onChanged: (plan: AuditPlan) => void
  onStartExecution: () => void
}

const MAX_VISIBLE_EVENTS = 4

function formatWhen(value: string | undefined, locale: string) {
  if (!value) return ''
  return new Date(value).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })
}

/**
 * One place for the audit's lifecycle state: what the client was sent and decided, the two
 * review/completion steps, and the single button that opens the execution workspace.
 *
 * Starting the audit is not a status change on the plan: it happens on the execution start
 * screen, where the prerequisites (plan sent, client approval, declarations, agreement) are
 * checked and the checklists are generated. This bar only offers that one entry, so the same
 * screen never shows two different "start" buttons.
 */
export function AuditPlanLifecycleBar({
  plan,
  onChanged,
  onStartExecution,
}: AuditPlanLifecycleBarProps) {
  const { t, i18n } = useTranslation()
  const [pending, setPending] = useState<LifecycleAction | null>(null)

  const locale = i18n.language.startsWith('ar') ? 'ar-EG' : 'en-GB'
  const blockFor = (action: LifecycleAction): string | null => {
    const block = getLifecycleBlock(plan, action)
    return block ? lifecycleBlockMessage(t, block) : null
  }

  const sentAt = plan.events?.find((event) => event.action === 'plan.sent')?.at
  const clientDecision = plan.execution?.preparation?.clientResponse
  const planSent = Boolean(plan.execution?.preparation?.planSentToClient)
  const executionStarted = Boolean(plan.execution?.started)
  // The start screen and the service apply the same rule; an audit that already started stays open.
  const startBlock = !planSent
    ? lifecycleBlockMessage(t, 'notSent')
    : !executionStarted && !plan.execution?.preparation?.planConfirmedByClient
      ? t('execution.blockers.clientNotConfirmed')
      : ''
  const events = (plan.events ?? []).slice(-MAX_VISIBLE_EVENTS).reverse()

  const executionLabel =
    plan.status === 'Completed'
      ? t('cab.auditPlanning.lifecycle.viewExecution', 'View execution')
      : executionStarted
        ? t('cab.auditPlanning.lifecycle.continueExecution', 'Continue execution')
        : t('cab.auditPlanning.lifecycle.startExecution', 'Start audit')

  return (
    <section className="space-y-4 rounded-[12px] border border-[#ececec] bg-white p-5 shadow-none">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
        <div>
          <h3 className="text-[15px] font-bold text-neutral-900">
            {t('cab.auditPlanning.lifecycle.title', 'Audit lifecycle')}
          </h3>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-neutral-500">
            <span>{t('cab.auditPlanning.lifecycle.currentStatus', 'Current status')}</span>
            <AuditStatusBadge status={plan.status} />
          </p>
          {(sentAt || clientDecision) && (
            <div className="mt-2 space-y-0.5 text-[12px]">
              {sentAt && (
                <p className="text-neutral-500">
                  {t('cab.auditPlanning.lifecycle.sentAt', 'Sent to the client')}
                  {' · '}
                  <bdi dir="ltr">{formatWhen(sentAt, locale)}</bdi>
                </p>
              )}
              {clientDecision?.decision === 'confirmed' && (
                <p className="font-medium text-[#15803d]">
                  {t('cab.auditPlanning.lifecycle.clientApproved', 'Approved by the client')}
                  {' · '}
                  <bdi dir="ltr">{formatWhen(clientDecision.at, locale)}</bdi>
                </p>
              )}
              {clientDecision?.decision === 'objection' && (
                <p className="font-medium text-[#b91c1c]">
                  {t('cab.auditPlanning.lifecycle.clientObjected', 'The client objected')}
                  {' · '}
                  <bdi dir="ltr">{formatWhen(clientDecision.at, locale)}</bdi>
                </p>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-start gap-2.5">
          {LIFECYCLE_ACTIONS.map((action) => {
            const reason = blockFor(action)
            return (
              <div key={action} className="flex flex-col items-center">
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 px-5 text-[13px]"
                  disabled={Boolean(reason)}
                  onClick={() => setPending(action)}
                >
                  {lifecycleActionLabel(t, action)}
                </Button>
                {reason && (
                  <span className="mt-1 max-w-[180px] text-center text-[11px] text-neutral-400">{reason}</span>
                )}
              </div>
            )
          })}

          <div className="flex flex-col items-center">
            <Button
              type="button"
              variant="primary"
              className="h-11 px-5 text-[13px]"
              disabled={Boolean(startBlock)}
              title={startBlock || undefined}
              onClick={onStartExecution}
            >
              {executionLabel}
            </Button>
            {(startBlock || (!executionStarted && isoToday() < plan.proposedStartDate)) && (
              <span className="mt-1 max-w-[180px] text-center text-[11px] text-neutral-400">
                {startBlock || t('execution.start.earlyHint')}
              </span>
            )}
          </div>

          {hasAuditReport(plan) && (
            <Button asChild variant="tertiary" className="h-11 px-3 text-[13px]">
              <Link to={cabAuditReportingPath(plan.planNumber)}>
                {t('cab.auditPlanning.lifecycle.openReport', 'Open audit report')}
              </Link>
            </Button>
          )}
        </div>
      </div>

      {events.length > 0 && (
        <div className="border-t border-[#f0f0f0] pt-3">
          <p className="text-[12px] font-semibold uppercase tracking-wide text-neutral-400">
            {t('cab.auditPlanning.history.title', 'Plan history')}
          </p>
          <ul className="mt-2 space-y-1.5">
            {events.map((event) => (
              <li key={event.id} className="flex flex-wrap items-center gap-x-3 text-[13px] text-neutral-600">
                <span className="font-medium text-neutral-800">
                  {t(`cab.auditPlanning.history.events.${event.action}`, { defaultValue: event.action })}
                </span>
                {event.detail && <span className="text-neutral-500">{event.detail}</span>}
                <span className="text-[12px] text-neutral-400" dir="ltr">
                  {formatWhen(event.at, locale)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <AuditPlanLifecycleDialog
        plan={pending ? plan : null}
        action={pending}
        onClose={() => setPending(null)}
        onDone={onChanged}
      />
    </section>
  )
}
