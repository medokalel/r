import type { LoginResponseData, OrganizationType } from '@/lib/api/authApi'
import { isOnboardingComplete } from '@/lib/onboardingStatus'
import { AUTHENTICATED_HOME, ROUTES } from '@/lib/routes'
import { SUPER_ADMIN_HOME } from '@/lib/subscription/access'
const TOKEN_KEY = 'icasco_auth_token'
const SESSION_KEY = 'icasco_auth_session'

/** The key of something one account keeps in this browser, so the next account to sign in here does not see it. */
export const accountKey = (key: string): string => {
  const id = getAuthSession()?.user?.id
  return id ? `${key}:${id}` : key
}

const forgetters: (() => void)[] = []
/** Runs when the account changes: whatever a module holds in memory belongs to the one that left. */
export const onAccountChange = (forget: () => void): void => {
  forgetters.push(forget)
}

export function saveAuthSession(data: LoginResponseData, remember: boolean): void {
  if (getAuthSession()?.user?.id !== data.user?.id) forgetters.forEach((forget) => forget())
  // Always clear the other storage first: otherwise a stale token in
  // localStorage would shadow the fresh sessionStorage token (getAuthToken
  // reads localStorage first) and the user gets kicked back to /login.
  if (remember) {
    sessionStorage.removeItem(TOKEN_KEY)
    sessionStorage.removeItem(SESSION_KEY)
    localStorage.setItem(TOKEN_KEY, data.token)
    localStorage.setItem(SESSION_KEY, JSON.stringify(data))
  } else {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(SESSION_KEY)
    sessionStorage.setItem(TOKEN_KEY, data.token)
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(data))
  }
}

export function getAuthToken(): string | null {
  return localStorage.getItem(TOKEN_KEY) ?? sessionStorage.getItem(TOKEN_KEY)
}

export function getAuthSession(): LoginResponseData | null {
  const raw =
    localStorage.getItem(SESSION_KEY) ?? sessionStorage.getItem(SESSION_KEY)
  if (!raw) return null

  try {
    return JSON.parse(raw) as LoginResponseData
  } catch {
    return null
  }
}

const TIME_ZONE_EVENT = 'icasco-time-zone'

/** The time zone the CAB of the signed-in audit client chose: the client sees the same times as its CAB. */
export const getClientTimeZone = () => getAuthSession()?.organization?.timeZone ?? null

/** Keeps it when the CAB has changed it since the client signed in. */
export function saveClientTimeZone(timeZone: string | null = null): void {
  const session = getAuthSession()
  if (!session?.organization || timeZone === getClientTimeZone()) return
  saveAuthSession(
    { ...session, organization: { ...session.organization, timeZone } },
    localStorage.getItem(TOKEN_KEY) !== null,
  )
  window.dispatchEvent(new Event(TIME_ZONE_EVENT))
}

export function onClientTimeZone(listener: () => void): () => void {
  window.addEventListener(TIME_ZONE_EVENT, listener)
  return () => window.removeEventListener(TIME_ZONE_EVENT, listener)
}

export function isAuditClientOrganization(
  organization?: { type?: string | null; legalCapacity?: string | null } | null,
): boolean {
  if (!organization?.type) return false
  const type = organization.type.toUpperCase()
  if (type === 'AUDIT_CLIENT') return true
  return (
    type === 'CONSULTATION_BODY' &&
    organization.legalCapacity?.trim().toLowerCase() === 'audit client'
  )
}

export function isAuditClientSession(session = getAuthSession()): boolean {
  return isAuditClientOrganization(session?.organization)
}

export function isSuperAdminSession(session = getAuthSession()): boolean {
  return (session?.user?.role?.name ?? session?.role?.name) === 'SUPER_ADMIN'
}

/** After login, unfinished onboarding goes to the shared wizard. Every
 *  onboarded account lands in the application workspace. */
export function getPostLoginRedirect(session: LoginResponseData): string {
  if (isSuperAdminSession(session)) return SUPER_ADMIN_HOME
  if (isAuditClientSession(session)) {
    return session.organization?.onboardingCompleted === false ? ROUTES.companyProfile : ROUTES.dashboard
  }

  const roleName = (session?.user?.role?.name ?? session?.role?.name)?.toUpperCase()
  const isOwnerOrCabAdmin =
    roleName === 'OWNER' ||
    roleName === 'CAB_ADMIN' ||
    roleName === 'ADMIN' ||
    roleName === 'CAB_MEMBER' ||
    session.organization?.type === 'CERTIFICATION_BODY'

  // CAB admin / OWNER with completed setup goes straight to the workspace
  if (session.cab?.setupCompleted || isOwnerOrCabAdmin) {
    if (session.cab && session.cab.setupCompleted === false && !isOwnerOrCabAdmin) {
      return ROUTES.onboarding
    }
    return ROUTES.workspace
  }

  if (session.cab && !session.cab.setupCompleted) {
    return ROUTES.onboarding
  }

  const org = session.organization
  if (org && !isOnboardingComplete(org.id, org.onboardingStatus)) {
    return ROUTES.onboarding
  }
  if (org?.type === 'ACCREDITATION_BODY') {
    return ROUTES.abDashboard
  }
  return AUTHENTICATED_HOME
}

export function clearAuthSession(): void {
  forgetters.forEach((forget) => forget())
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(SESSION_KEY)
  sessionStorage.removeItem(TOKEN_KEY)
  sessionStorage.removeItem(SESSION_KEY)
}

export function patchAuthOrganizationType(type: OrganizationType): void {
  const session = getAuthSession()
  if (!session?.organization) return

  const nextSession: LoginResponseData = {
    ...session,
    organization: { ...session.organization, type },
  }

  if (localStorage.getItem(SESSION_KEY)) {
    localStorage.setItem(SESSION_KEY, JSON.stringify(nextSession))
    return
  }

  sessionStorage.setItem(SESSION_KEY, JSON.stringify(nextSession))
}

/** The company profile was submitted: the audit client may use the rest of the portal. */
export function patchOrganizationOnboarded(): void {
  const session = getAuthSession()
  if (!session?.organization) return
  const next: LoginResponseData = { ...session, organization: { ...session.organization, onboardingCompleted: true, onboardingStatus: 'COMPLETED' } }
  const store = localStorage.getItem(SESSION_KEY) ? localStorage : sessionStorage
  store.setItem(SESSION_KEY, JSON.stringify(next))
}

export function patchCabSetupCompleted(setupCompleted: boolean): void {
  const session = getAuthSession()
  if (!session?.cab) return

  const nextSession: LoginResponseData = {
    ...session,
    cab: { ...session.cab, setupCompleted },
  }

  if (localStorage.getItem(SESSION_KEY)) {
    localStorage.setItem(SESSION_KEY, JSON.stringify(nextSession))
    return
  }

  sessionStorage.setItem(SESSION_KEY, JSON.stringify(nextSession))
}

export function isCabUserOnboarded(): boolean {
  const session = getAuthSession()
  const roleName = (session?.user?.role?.name ?? session?.role?.name)?.toUpperCase()
  if (roleName === 'OWNER' || roleName === 'CAB_ADMIN' || roleName === 'ADMIN' || roleName === 'CAB_MEMBER') {
    return true
  }
  return session?.cab?.setupCompleted === true
}
