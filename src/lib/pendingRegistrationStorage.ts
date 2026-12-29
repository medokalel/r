import type { CountryCode } from '@/lib/countries'

const KEY = 'icasco_pending_registration'

export interface PendingRegistration {
  email: string
  password: string
  confirmPassword: string
  phone: string
  fullName: string
  country: CountryCode
  countryName: string
}

/**
 * Kept in memory only, between the email code and the choice of the organization type: it holds the
 * password, which must never be written to the browser's storage.
 */
let pending: PendingRegistration | null = null

// Earlier versions stored it, password included.
localStorage.removeItem(KEY)

const askBeforeLeaving = (event: BeforeUnloadEvent) => event.preventDefault()

export function savePendingRegistration(data: PendingRegistration): void {
  pending = data
  // only a mark, so that a reload leads back to the registration instead of the login
  sessionStorage.setItem(KEY, '1')
  window.addEventListener('beforeunload', askBeforeLeaving)
}

export const loadPendingRegistration = (): PendingRegistration | null => pending

export const hasPendingRegistration = (): boolean => pending !== null

/** The page was reloaded before the account was created: the form has to be filled in again. */
export const wasRegistering = (): boolean => sessionStorage.getItem(KEY) !== null

export function clearPendingRegistration(): void {
  pending = null
  sessionStorage.removeItem(KEY)
  window.removeEventListener('beforeunload', askBeforeLeaving)
}
