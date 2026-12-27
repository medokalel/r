import { useEffect, useState } from 'react'
import { getCabDisplayName } from '@/lib/api/cabApi'
import { getAuthSession, getAuthToken } from '@/lib/authStorage'

let cached: { token: string; name: string } | null = null
let inflight: Promise<string> | null = null

/** The signed-in CAB's name as every page shows it (trading name first), loaded once per session; '' until known. */
export function useCabDisplayName(): string {
  const token = getAuthToken() ?? ''
  const session = getAuthSession()
  const isCab = Boolean(session?.cab) || session?.organization?.type === 'CERTIFICATION_BODY'
  const [, setLoaded] = useState('') // re-renders once the name arrives

  useEffect(() => {
    if (!token || !isCab || cached?.token === token) return
    let cancelled = false
    const promise = (inflight ??= getCabDisplayName().finally(() => {
      inflight = null
    }))
    void promise.then((loaded) => {
      if (!loaded) return
      cached = { token, name: loaded }
      if (!cancelled) setLoaded(loaded)
    })
    return () => {
      cancelled = true
    }
  }, [token, isCab])

  return cached?.token === token ? cached.name : ''
}
