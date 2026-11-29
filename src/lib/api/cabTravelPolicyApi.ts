import { authorizedRequest } from '@/lib/api/authorizedClient'
import { getCabCurrency } from '@/lib/api/cabCurrency'
import type { TravelPolicyInput } from '@/lib/travelPolicyTypes'

/** The CAB's saved travel policy, or null when it has not saved one yet. */
export async function getTravelPolicy(): Promise<TravelPolicyInput | null> {
  const [policy, currency] = await Promise.all([authorizedRequest<TravelPolicyInput | null>('/cab/travel-policy'), getCabCurrency()])
  return policy && currency ? { ...policy, currency } : policy
}

/** Creates or replaces the whole policy. */
export async function saveTravelPolicy(policy: TravelPolicyInput): Promise<TravelPolicyInput> {
  const currency = (await getCabCurrency()) ?? policy.currency
  return authorizedRequest('/cab/travel-policy', { method: 'PUT', body: JSON.stringify({ ...policy, currency }) })
}
