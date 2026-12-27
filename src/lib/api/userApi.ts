import { authorizedRequest } from '@/lib/api/authorizedClient'

export interface UserProfile {
  id: string
  email: string
  phone: string | null
  status: 'ACTIVE' | 'PENDING' | 'SUSPENDED'
  /** `timeZone`: the one its CAB chose */
  organization?: { timeZone?: string | null } | null
}

export function updateUserPhone(phone: string): Promise<UserProfile> {
  return authorizedRequest('/users/profile', { method: 'PUT', body: JSON.stringify({ phone }) })
}

export function getUserProfile(): Promise<UserProfile> {
  return authorizedRequest('/users/profile')
}
