import { Navigate } from 'react-router-dom'
import { CabAccessGate } from '@/components/auth/CabAccessGate'
import { getAuthSession, getAuthToken } from '@/lib/authStorage'
import { hasPendingRegistration, wasRegistering } from '@/lib/pendingRegistrationStorage'
import { ROUTES } from '@/lib/routes'

interface RequireAuthOrPendingRegistrationProps {
  children: React.ReactNode
}

export function RequireAuthOrPendingRegistration({ children }: RequireAuthOrPendingRegistrationProps) {
  if (!getAuthToken() && !hasPendingRegistration()) {
    return <Navigate to={wasRegistering() ? ROUTES.register : ROUTES.login} replace />
  }

  // a CAB gets here only once its plan is approved
  return getAuthToken() && getAuthSession()?.cab ? <CabAccessGate>{children}</CabAccessGate> : children
}
