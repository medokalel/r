/** The team limit of the CAB's plan: how much of it is used, and the popup when it is reached. */
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { UsageMeter } from '@/components/subscription/SubscriptionParts'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { TEAM_LIMIT_EVENT } from '@/lib/api/client'
import { ROUTES } from '@/lib/routes'
import { useSubscriptionFormat } from '@/lib/subscription/format'
import { useCabAccess } from '@/lib/subscription/store'

export function TeamUsage() {
  const { t } = useTranslation()
  const { access } = useCabAccess()
  if (!access) return null
  const used = access.usage.teamMembers
  const limit = access.limits.teamMembers
  return (
    <div role="status" className="mt-3 w-full max-w-[320px]">
      <UsageMeter label={t('subscription.teamMembers')} used={used} limit={limit} />
      {limit !== null && used >= limit && <p className="mt-1.5 text-[13px] text-[#92400e]">{t('subscription.teamFull')}</p>}
    </div>
  )
}

/** Opens by itself whenever the server refuses a team member because the plan is full, or on showTeamLimit(). */
export function TeamLimitDialog() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const format = useSubscriptionFormat()
  const { access } = useCabAccess()
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const show = () => setOpen(true)
    window.addEventListener(TEAM_LIMIT_EVENT, show)
    return () => window.removeEventListener(TEAM_LIMIT_EVENT, show)
  }, [])
  if (!access?.current) return null

  const { current, request, limits, usage } = access
  const waiting = request && request.state !== 'REJECTED' ? request : null
  const next = waiting
    ? waiting.state === 'SCHEDULED'
      ? t('subscription.scheduled', { plan: format.planName(waiting), date: format.date(waiting.effectiveDate) })
      : t('subscription.limitWaiting', { plan: format.planName(waiting) })
    : current.endDate
      ? t('subscription.limitWhen', { date: format.date(current.endDate) })
      : t('subscription.changeNow')

  return (
    <ConfirmDialog
      open={open}
      title={t('subscription.limitTitle')}
      description={t(waiting ? 'subscription.limitUsed' : 'subscription.limitUpgrade', { used: usage.teamMembers, limit: limits.teamMembers })}
      confirmLabel={t(waiting ? 'subscription.title' : 'subscription.upgradePlan')}
      cancelLabel={t('subscription.notNow')}
      onConfirm={() => {
        setOpen(false)
        navigate(ROUTES.cabSubscription, { state: { choosePlan: true } })
      }}
      onClose={() => setOpen(false)}
    >
      <p className="text-[14px] leading-[1.7] text-neutral-600">{next}</p>
    </ConfirmDialog>
  )
}
