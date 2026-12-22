import { getAuthSession } from '@/lib/authStorage'
import type { SsoAdmin, SsoConnection, SsoEvent, SsoOptions, SsoServiceProvider } from '@/lib/api/ssoTypes'

/**
 * Initial state & helpers for single sign-on settings until backend endpoints exist.
 * Starts clean with zero pre-populated connections and derives admin options from the real signed-in CAB session.
 */

export const SSO_MOCK_ADMINS: SsoAdmin[] = []

function displayNameFromEmail(email: string): string {
  const local = email.split('@')[0] ?? email
  return (
    local
      .split(/[.\s_-]+/)
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ') || email
  )
}

export function getSsoAdmins(): SsoAdmin[] {
  const session = getAuthSession()
  const email = session?.user?.email?.trim()
  if (!email) return []
  const name =
    session?.organization?.name?.trim() ||
    displayNameFromEmail(email)
  return [
    {
      id: session?.user?.id || 'cab-session-admin',
      name,
      email,
    },
  ]
}

export function getSsoMockOptions(): SsoOptions {
  return {
    roles: ['CAB_ADMIN'],
    admins: getSsoAdmins(),
  }
}

export const SSO_MOCK_OPTIONS: SsoOptions = {
  roles: ['CAB_ADMIN'],
  admins: [],
}

/** A domain containing this word always fails the DNS check, so the "not verified" path can be seen. */
export const SSO_MOCK_UNVERIFIABLE_WORD = 'unverified'

const SP_BASE_URL = 'https://api.icasco.co/api/v1/auth/sso'

export function buildMockServiceProvider(connectionId: string): SsoServiceProvider {
  return {
    redirectUri: `${SP_BASE_URL}/${connectionId}/callback`,
    acsUrl: `${SP_BASE_URL}/${connectionId}/acs`,
    entityId: `${SP_BASE_URL}/${connectionId}/metadata`,
    metadataUrl: `${SP_BASE_URL}/${connectionId}/metadata`,
    loginUrl: `${SP_BASE_URL}/${connectionId}/login`,
  }
}

export function createInitialSsoMockState(): { connections: SsoConnection[]; events: SsoEvent[] } {
  return { connections: [], events: [] }
}
