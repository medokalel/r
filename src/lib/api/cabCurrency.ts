import { onAccountChange } from '@/lib/authStorage'
import { listPricingConfigs } from './cabQuotationApi'

const TTL_MS = 60_000
let cached: { at: number; value: string | null } | null = null
onAccountChange(() => {
  cached = null
})

/**
 * The currency the CAB chose in its profile (the default pricing of CAB settings), or null when it has not
 * set one. Pages that show money use it, so every amount of a CAB is in the same currency.
 */
export async function getCabCurrency(): Promise<string | null> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.value
  try {
    const pricing = (await listPricingConfigs()).find((config) => config.isActive && config.standardId === null)
    cached = { at: Date.now(), value: pricing?.currency ?? null }
  } catch {
    return cached?.value ?? null
  }
  return cached.value
}
