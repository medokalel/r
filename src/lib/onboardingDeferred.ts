import { getAuthSession } from '@/lib/authStorage'

/**
 * "Save & continue later" lets an account into the app before its setup is finished. This is the
 * record of that choice, so the wizard stops being forced and stays reachable from the workspace.
 * Kept per account, so a different account on the same browser is not let through.
 */
const KEY_PREFIX = 'icasco_onboarding_deferred_'

/** The CAB, else the organization: whoever the setup belongs to. */
export function deferredAccountId(): string | null {
  const session = getAuthSession()
  return session?.cab?.id ?? session?.organization?.id ?? null
}

export function deferOnboarding(accountId: string | null = deferredAccountId()): void {
  if (!accountId) return
  try {
    localStorage.setItem(KEY_PREFIX + accountId, 'true')
  } catch {
    // Storage unavailable: the server's own state still decides where the account may go.
  }
}

export function clearOnboardingDeferred(accountId: string | null = deferredAccountId()): void {
  if (!accountId) return
  try {
    localStorage.removeItem(KEY_PREFIX + accountId)
  } catch {
    // Nothing stored, nothing to clear.
  }
}

export function isOnboardingDeferred(accountId: string | null = deferredAccountId()): boolean {
  if (!accountId) return false
  try {
    return localStorage.getItem(KEY_PREFIX + accountId) === 'true'
  } catch {
    return false
  }
}
