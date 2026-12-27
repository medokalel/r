import { Fragment, useSyncExternalStore } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { CabAccessGate } from '@/components/auth/CabAccessGate'
import { getAuthSession, getAuthToken, getClientTimeZone, isAuditClientSession, isSuperAdminSession, onClientTimeZone } from '@/lib/authStorage'
import { ROUTES } from '@/lib/routes'
import { SUPER_ADMIN_HOME } from '@/lib/subscription/access'

interface RequireAuthProps {
  children: React.ReactNode
}

export function RequireAuth({ children }: RequireAuthProps) {
  const location = useLocation()
  const clientZone = useSyncExternalStore(onClientTimeZone, getClientTimeZone)

  if (!getAuthToken()) {
    // keep where the user was going (an email link), so login can send them there
    const next = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`${ROUTES.login}?next=${next}`} replace />
  }

  const session = getAuthSession()
  const isAdminRoute = location.pathname.startsWith('/admin/')
  if (isSuperAdminSession(session) !== isAdminRoute) {
    return <Navigate to={isAdminRoute ? '/' : SUPER_ADMIN_HOME} replace />
  }

  const isCab =
    !isAuditClientSession(session) &&
    (Boolean(session?.cab) || session?.organization?.type === 'CERTIFICATION_BODY')
  const isCabRoute = location.pathname.startsWith('/cab/')
  const isAuditClientRoute = [
    ROUTES.dashboard,
    ROUTES.certificationRequestNew,
    ROUTES.certificationRequests,
    ROUTES.dashboardTasks,
    ROUTES.dashboardActivities,
    ROUTES.companyProfile,
    ROUTES.users,
    ROUTES.wallet,
    ROUTES.periodicVisits,
    ROUTES.invoices,
    ROUTES.audits,
    ROUTES.agreements,
    ROUTES.findings,
    ROUTES.certificates,
  ].some(
    (route) =>
      location.pathname === route || location.pathname.startsWith(`${route}/`)
  )

  // a new audit client finishes the company profile before anything else, so the CAB sees all their data
  if (
    isAuditClientSession(session) &&
    session?.organization?.onboardingCompleted === false &&
    !location.pathname.startsWith(ROUTES.companyProfile)
  ) {
    return <Navigate to={ROUTES.companyProfile} replace />
  }

  if (!isCab && isCabRoute) {
    return <Navigate to={ROUTES.dashboard} replace />
  }

  if (isCab && isAuditClientRoute) {
    return <Navigate to={ROUTES.workspace} replace />
  }

  return session?.cab ? <CabAccessGate>{children}</CabAccessGate> : <Fragment key={clientZone}>{children}</Fragment> // drawn again with the new times
}
