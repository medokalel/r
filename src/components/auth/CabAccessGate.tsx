import { useEffect } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { PageLoadingSkeleton } from '@/components/routing/PageLoadingSkeleton'
import { MemberWaiting } from '@/components/auth/MemberWaiting'
import { TeamLimitDialog } from '@/components/subscription/TeamLimit'
import { ErrorState } from '@/components/ui/ErrorState'
import { clearAuthSession } from '@/lib/authStorage'
import { deferredAccountId, isOnboardingDeferred } from '@/lib/onboardingDeferred'
import { ROUTES } from '@/lib/routes'
import { cabRedirect, isLimited, mustWait } from '@/lib/subscription/access'
import { refreshCabAccess, useCabAccess } from '@/lib/subscription/store'
import { toast } from '@/lib/toast'

/** The single check for every page of a CAB account: sends it to the step it is at, or away from a page its plan lacks. */
export function CabAccessGate({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation()
  const { pathname, search } = useLocation()
  const { access, failed, deactivated } = useCabAccess()
  // "Save & continue later" lets an unfinished CAB in: from that moment the profile is the only step
  // the server insists on, and the wizard is reached on purpose rather than forced.
  const deferred = access?.status === 'ACTIVE_ONBOARDING' && !access.setupStarted && isOnboardingDeferred(deferredAccountId())
  const gate = access && deferred ? { ...access, setupStarted: true } : access
  const move = gate && cabRedirect(gate, pathname)
  const notInPlan = Boolean(move?.notInPlan)
  const needsProfile = Boolean(move?.needsProfile)
  const notInRole = Boolean(move?.notInRole)
  const isMember = Boolean(access && isLimited(access))
  const expired = failed === 401

  useEffect(() => {
    if (notInPlan) toast.warning(t('subscription.notInPlan'))
  }, [notInPlan, t])
  useEffect(() => {
    if (needsProfile) toast.warning(t(isMember ? 'memberAccess.profileUnfinished' : 'subscription.needsProfile'))
  }, [needsProfile, isMember, t])
  useEffect(() => {
    if (notInRole) toast.warning(t('memberAccess.notInRole'))
  }, [notInRole, t])
  useEffect(() => {
    if (expired) clearAuthSession()
  }, [expired])

  if (expired) return <Navigate to={`${ROUTES.login}?${deactivated ? 'inactive=1' : `next=${encodeURIComponent(pathname + search)}`}`} replace />
  if (failed !== null) return <ErrorState onRetry={() => void refreshCabAccess()} />
  if (!access) return <PageLoadingSkeleton />
  if (isMember && mustWait(access)) return <MemberWaiting ended={access.status === 'ENDED'} />
  if (move) return <Navigate to={move.sameApplication ? move.to + search : move.to} replace />
  return (
    <>
      {children}
      <TeamLimitDialog />
    </>
  )
}
