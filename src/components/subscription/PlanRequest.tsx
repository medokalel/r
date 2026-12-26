/** Choose an active plan, attach the payment receipt and send both for review. */
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FileUploadField } from '@/components/auth/FileUploadField'
import { Card, PlanSummary } from '@/components/subscription/SubscriptionParts'
import { Button } from '@/components/ui/Button'
import { ErrorState } from '@/components/ui/ErrorState'
import { TextField } from '@/components/ui/TextField'
import { getActivePlans, requestPlan, type Plan } from '@/lib/api/subscriptionApi'
import { getUserErrorMessage } from '@/lib/errorMessages'
import { refreshCabAccess, setCabAccess } from '@/lib/subscription/store'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

export function PlanRequest({ preselected }: { preselected?: string }) {
  const { t } = useTranslation()
  const [plans, setPlans] = useState<Plan[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [planId, setPlanId] = useState(preselected ?? '')
  const [file, setFile] = useState<File | null>(null)
  const [reference, setReference] = useState('')
  const [busy, setBusy] = useState(false)

  const load = () =>
    getActivePlans().then(
      (list) => {
        setPlans(list)
        setFailed(false)
      },
      () => setFailed(true),
    )
  useEffect(() => {
    void load()
  }, [])

  const chosen = plans?.find((plan) => plan.id === planId)
  const send = async () => {
    if (!chosen || !file) return
    setBusy(true)
    try {
      setCabAccess(await requestPlan(chosen.id, file, reference.trim()))
      toast.success(t('subscription.sent'))
    } catch (error) {
      toast.error(getUserErrorMessage(error, t))
      void load()
      void refreshCabAccess()
    } finally {
      setBusy(false)
    }
  }

  if (failed) return <ErrorState onRetry={() => void load()} />
  if (!plans) return <Card>{t('common.loading')}</Card>
  if (!plans.length) return <Card>{t('subscription.noPlans')}</Card>

  return (
    <>
      <div role="radiogroup" aria-label={t('subscription.choosePlan')} className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {plans.map((plan) => (
          <button
            key={plan.id}
            type="button"
            role="radio"
            aria-checked={plan.id === planId}
            onClick={() => setPlanId(plan.id)}
            className={cn(
              'flex flex-col items-stretch rounded-[var(--radius-md)] border-2 bg-white p-5 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
              plan.id === planId ? 'border-primary' : 'border-neutral-100 hover:border-neutral-300',
            )}
          >
            <PlanSummary plan={plan} />
          </button>
        ))}
      </div>
      <Card title={t('subscription.receiptTitle')}>
        <div className="flex max-w-[620px] flex-col gap-4">
          <FileUploadField label={t('subscription.receipt')} required accept=".pdf,.jpg,.jpeg,.png" hint={t('subscription.receiptHint')} file={file} onChange={setFile} />
          <TextField id="payment-reference" label={t('subscription.paymentReference')} value={reference} maxLength={150} onChange={(event) => setReference(event.target.value)} />
          <Button onClick={() => void send()} disabled={!chosen || !file || busy}>
            {busy ? t('common.saving') : chosen ? t('subscription.sendFor', { plan: chosen.name }) : t('subscription.choosePlan')}
          </Button>
        </div>
      </Card>
    </>
  )
}
