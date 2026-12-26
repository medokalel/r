/** My subscription: the current plan, its usage and modules, and a request to renew or change it. */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CabHeader } from '@/components/dashboard/cab/CabHeader'
import { CabLayout } from '@/components/layout/CabLayout'
import { PlanRequest } from '@/components/subscription/PlanRequest'
import { Card, Facts, ModuleList, StatusPill } from '@/components/subscription/SubscriptionParts'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { openReceipt } from '@/lib/api/subscriptionApi'
import { useSubscriptionFormat } from '@/lib/subscription/format'
import { useCabAccess } from '@/lib/subscription/store'
import { toast } from '@/lib/toast'

export function CabSubscriptionPage() {
  const { t } = useTranslation()
  const format = useSubscriptionFormat()
  const { access } = useCabAccess()
  const [choosing, setChoosing] = useState(false)
  if (!access?.current) return null
  const { current, request, limits, usage } = access
  const open = request && request.state !== 'REJECTED'

  return (
    <CabLayout>
      <CabHeader title={t('subscription.title')} subtitle={t('subscription.subtitle')} />
      <div className="flex flex-1 flex-col gap-5 overflow-auto p-5">
        <Card title={t('subscription.currentPlan')}>
          <Facts
            items={[
              [t('subscription.plan'), current.planName],
              [t('subscription.price'), current.price ? format.price(current) : '—'],
              [t('subscription.period'), `${format.date(current.startDate)} – ${current.endDate ? format.date(current.endDate) : t('subscription.noEnd')}`],
              [t('subscription.teamMembers'), limits.teamMembers === null ? `${usage.teamMembers} (${t('subscription.unlimited')})` : t('subscription.usage', { used: usage.teamMembers, limit: limits.teamMembers })],
              [t('subscription.certificates'), format.limit(limits.certificates)],
            ]}
          />
        </Card>

        {request && (
          <Card title={t('subscription.requestedPlan')}>
            <div className="flex flex-col items-start gap-4">
              <StatusPill status={request.state} />
              <Facts
                items={[
                  [t('subscription.plan'), request.planName],
                  [t('subscription.price'), format.price(request)],
                  [t('subscription.startsOn'), request.effectiveDate ? format.date(request.effectiveDate) : t('subscription.onApproval')],
                ]}
              />
              {request.state === 'REJECTED' && (
                <Alert tone="error" title={t('subscription.rejectedTitle', { plan: request.planName })}>
                  {request.rejectionReason}
                </Alert>
              )}
              {request.state === 'PENDING' && request.effectiveDate && <p className="text-body-3 text-neutral-600">{t('subscription.pendingChange', { plan: current.planName, date: format.date(request.effectiveDate) })}</p>}
              {request.state === 'SCHEDULED' && <p className="text-body-3 text-neutral-600">{t('subscription.scheduled', { plan: request.planName, date: format.date(request.effectiveDate) })}</p>}
              {request.paymentId && (
                <Button variant="secondary" size="sm" onClick={() => void openReceipt(request.paymentId!, 'cab').catch(() => toast.error(t('errors.generic')))}>
                  {t('subscription.viewReceipt')}
                </Button>
              )}
            </div>
          </Card>
        )}

        <Card title={t('subscription.modulesTitle')}>
          <ModuleList modules={access.modules} />
        </Card>

        {!open && (
          <Card title={t('subscription.changeTitle')}>
            <p className="text-body-3 text-neutral-600">{current.endDate ? t('subscription.changeBody', { date: format.date(current.endDate) }) : t('subscription.changeNow')}</p>
            {!choosing && (
              <Button className="mt-4" onClick={() => setChoosing(true)}>
                {t(request ? 'subscription.sendAgain' : 'subscription.change')}
              </Button>
            )}
          </Card>
        )}
        {!open && choosing && <PlanRequest preselected={request?.planId ?? current.planId} />}
      </div>
    </CabLayout>
  )
}
