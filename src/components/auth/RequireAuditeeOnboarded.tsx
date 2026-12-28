import { Navigate } from 'react-router-dom'
import { getAuthSession, isAuditClientSession } from '@/lib/authStorage'
import { isOnboardingComplete } from '@/lib/onboardingStatus'
import { isOnboardingDeferred } from '@/lib/onboardingDeferred'
import { ROUTES } from '@/lib/routes'

interface RequireAuditeeOnboardedProps {
  children: React.ReactNode
}

export function RequireAuditeeOnboarded({ children }: RequireAuditeeOnboardedProps) {
  if (isAuditClientSession()) return children

  const org = getAuthSession()?.organization
  if (
    org?.type === 'CONSULTATION_BODY' &&
    !isOnboardingComplete(org.id, org.onboardingStatus) &&
    // "Save & continue later" was chosen: the dashboard is open, the wizard is reached on purpose.
    !isOnboardingDeferred(org.id)
  ) {
    return <Navigate to={ROUTES.onboarding} replace />
  }

  return children
}
