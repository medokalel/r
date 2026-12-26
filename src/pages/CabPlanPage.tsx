/** The only page of a CAB without access: choose a plan, wait for the review, send a new receipt, or resubscribe. */
import { useTranslation } from 'react-i18next'
import { PlanRequest } from '@/components/subscription/PlanRequest'
import { Card, Facts, PlainShell, SelectionSummary, StatusPill } from '@/components/subscription/SubscriptionParts'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { openReceipt } from '@/lib/api/subscriptionApi'
import { useSubscriptionFormat } from '@/lib/subscription/format'
import { useCabAccess } from '@/lib/subscription/store'
import { toast } from '@/lib/toast'

export function CabPlanPage() {
  const { t } = useTranslation()
  const format = useSubscriptionFormat()
  const { access } = useCabAccess()
  if (!access) return null
  const { request, ended } = access
  const isEnded = access.status === 'ENDED'
  const waiting = request?.state === 'PENDING'

  return (
    <PlainShell>
      <div>
        <h1 className="text-h2 text-neutral-900">{t(waiting ? 'subscription.pendingTitle' : isEnded ? 'subscription.endedTitle' : 'subscription.choosePlan')}</h1>
        <p className="mt-2 text-body-2 text-neutral-500">
          {t(waiting ? 'subscription.pendingBody' : isEnded ? 'subscription.endedBody' : 'subscription.chooseBody')}
        </p>
      </div>
      {isEnded && ended && (
        <Card>
          <Facts
            items={[
              [t('subscription.lastPlan'), format.planName(ended)],
              [t('subscription.endedOn'), format.date(ended.endDate)],
            ]}
          />
        </Card>
      )}
      {request?.state === 'REJECTED' && (
        <Alert tone="error" title={t('subscription.rejectedTitle', { plan: format.planName(request) })}>
          {request.rejectionReason}
        </Alert>
      )}
      {waiting ? (
        <Card>
          <div className="flex flex-col items-start gap-5">
            <StatusPill status="PENDING_REVIEW" />
            <Facts
              items={[
                [t('subscription.plan'), format.planName(request)],
                [t('subscription.price'), format.price(request)],
                [t('subscription.sentOn'), format.date(request.submittedAt)],
              ]}
            />
            {request.selection && <SelectionSummary selection={request.selection} />}
            {request.paymentId && (
              <Button variant="secondary" size="sm" onClick={() => void openReceipt(request.paymentId!, 'cab').catch(() => toast.error(t('errors.generic')))}>
                {t('subscription.viewReceipt')}
              </Button>
            )}
          </div>
        </Card>
      ) : (
        <PlanRequest />
      )}
    </PlainShell>
  )
}
