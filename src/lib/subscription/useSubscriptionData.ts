/**
 * Loads the CAB's subscription, the plans it can buy and the team, and shapes them
 * for the My subscription page. The access itself comes from the shared store, so
 * every page and this one read the same snapshot.
 */
import { useCallback, useEffect, useState } from 'react'
import { getOffer, getTeam, type Offer } from '@/lib/api/subscriptionApi'
import { CATALOG, TIER_BASE, type Catalog, type Plan, type Subscription } from './cabSubscriptionMock'
import { toPlans, toSubscription } from './fromApi'
import { useCabAccess } from './store'

interface State {
  subscription: Subscription | null
  plans: Plan[]
  catalog: Catalog
  loading: boolean
  error: boolean
}

const EMPTY: State = { subscription: null, plans: [], catalog: CATALOG, loading: true, error: false }

export function useSubscriptionData() {
  const { access, failed } = useCabAccess()
  const [offer, setOffer] = useState<Offer | null>(null)
  const [team, setTeam] = useState<Awaited<ReturnType<typeof getTeam>>>([])
  const [offerFailed, setOfferFailed] = useState(false)
  const [nonce, setNonce] = useState(0)

  const reload = useCallback(() => setNonce((value) => value + 1), [])

  useEffect(() => {
    let cancelled = false
    setOfferFailed(false)
    getOffer()
      .then((next) => {
        if (!cancelled) setOffer(next)
      })
      .catch(() => {
        if (!cancelled) setOfferFailed(true)
      })
    getTeam()
      .then((members) => {
        if (!cancelled) setTeam(members)
      })
      .catch(() => {
        if (!cancelled) setTeam([])
      })
    return () => {
      cancelled = true
    }
  }, [nonce])

  if (!access) return { ...EMPTY, loading: failed === null, error: failed !== null, reload }

  if (!offer) {
    return { ...EMPTY, loading: !offerFailed, error: offerFailed, reload }
  }

  const plans = toPlans(offer.plans ?? [])
  const subscription = toSubscription(access, offer, team)
  // The configurator prices (plan base, module prices, extra user, VAT, FX and
  // coupons) are still the demo catalogue: the platform quotes a custom plan
  // server-side through /cab/subscriptions/quote. A plan name the catalogue does
  // not know is based on its own price instead of the demo tier base.
  const catalog: Catalog = {
    ...CATALOG,
    tierBase: Object.fromEntries(plans.map((plan) => [plan.code, TIER_BASE[plan.code] ?? plan.priceMonthly])),
  }

  return { subscription, plans, catalog, loading: false, error: false, reload }
}
