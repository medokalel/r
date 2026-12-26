/** Loads the CAB's subscription, the active plans and the team in one go. */
import { useCallback, useEffect, useState } from 'react'
import { getActivePlans, getCabAccess, getTeam } from '@/lib/api/subscriptionApi'
import { CATALOG, TIER_BASE, type Catalog, type Plan, type Subscription } from './cabSubscriptionMock'
import { toPlans, toSubscription } from './fromApi'

interface State {
  subscription: Subscription | null
  plans: Plan[]
  catalog: Catalog
  loading: boolean
  error: boolean
}

export function useSubscriptionData() {
  const [state, setState] = useState<State>({ subscription: null, plans: [], catalog: CATALOG, loading: true, error: false })
  const [nonce, setNonce] = useState(0)

  const reload = useCallback(() => setNonce((value) => value + 1), [])

  useEffect(() => {
    let cancelled = false
    setState((current) => ({ ...current, loading: true, error: false }))
    Promise.all([getCabAccess(), getActivePlans(), getTeam().catch(() => [])])
      .then(([access, apiPlans, team]) => {
        if (cancelled) return
        const plans = toPlans(apiPlans)
        setState({
          subscription: toSubscription(access, apiPlans, team),
          plans,
          // The configurator prices (plan base, module prices, extra user, VAT, FX and
          // coupons) stay the demo catalogue: the API sells one price per plan with no
          // module breakdown. A plan the demo catalogue does not know is based on its
          // own API price instead of the demo tier base.
          catalog: {
            ...CATALOG,
            tierBase: Object.fromEntries(plans.map((plan) => [plan.code, TIER_BASE[plan.code] ?? plan.priceMonthly])),
          },
          loading: false,
          error: false,
        })
      })
      .catch(() => {
        if (!cancelled) setState((current) => ({ ...current, loading: false, error: true }))
      })
    return () => {
      cancelled = true
    }
  }, [nonce])

  return { ...state, reload }
}
