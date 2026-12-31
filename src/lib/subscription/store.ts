/**
 * The signed-in CAB's access, shared by every page and re-read from the server while a page is open: when
 * something is saved (lib/live.ts), on returning to the tab, at once when a request is refused, and now and then
 * for what nobody saves, like an end date that passes.
 */
import { useSyncExternalStore } from 'react'
import { getCabAccess, type CabAccess } from '@/lib/api/subscriptionApi'
import { onLive } from '@/lib/live'
import { ACCESS_DENIED_EVENT, ACCOUNT_DEACTIVATED, ApiError } from '@/lib/api/client'
import { getAuthSession, getAuthToken } from '@/lib/authStorage'
import { may, waitsForProfile } from '@/lib/subscription/access'

const POLL_MS = 60_000
const RETURN_MS = 5000 // coming back to the tab reads again, but not twice in a row

interface Snapshot {
  token: string | null
  access: CabAccess | null
  /** HTTP status of a failed first load (0 = no connection), so the page can say so. */
  failed: number | null
  deactivated?: boolean
}
const EMPTY: Snapshot = { token: null, access: null, failed: null }

let snapshot = EMPTY
let asked = 0
let answered = 0
let lastRefresh = 0
let timer: number | undefined
let stopLive: (() => void) | undefined
const listeners = new Set<() => void>()

function publish(next: Snapshot) {
  if (JSON.stringify(next) === JSON.stringify(snapshot)) return
  snapshot = next
  listeners.forEach((listener) => listener())
}

/** Use the access an API call just returned. */
export function setCabAccess(access: CabAccess) {
  answered = ++asked
  publish({ token: getAuthToken(), access, failed: null })
}

export async function refreshCabAccess(): Promise<void> {
  const token = getAuthToken()
  if (!token || !getAuthSession()?.cab) return // the CAB sidebar is also drawn in the client portal preview
  const mine = ++asked
  lastRefresh = Date.now()
  const current = () => token === getAuthToken() && mine > answered
  try {
    const access = await getCabAccess()
    if (!current()) return // an older answer, or someone else signed in meanwhile
    answered = mine
    publish({ token, access, failed: null })
  } catch (error) {
    if (!current()) return
    const status = error instanceof ApiError ? error.status : 0
    // a short outage keeps the page; an expired session does not
    if (status === 401 || snapshot.token !== token || !snapshot.access) publish({ token, access: null, failed: status, deactivated: error instanceof ApiError && error.code === ACCOUNT_DEACTIVATED })
  }
}

const refreshIfDue = () => {
  if (document.visibilityState === 'visible' && Date.now() - lastRefresh >= RETURN_MS) void refreshCabAccess()
}
const refreshNow = () => void refreshCabAccess()

function subscribe(listener: () => void) {
  if (!listeners.size) {
    timer = window.setInterval(refreshIfDue, POLL_MS)
    stopLive = onLive(refreshNow, true)
    document.addEventListener('visibilitychange', refreshIfDue)
    window.addEventListener(ACCESS_DENIED_EVENT, refreshNow)
  }
  listeners.add(listener)
  if (snapshot.token !== getAuthToken()) refreshNow()
  else refreshIfDue()
  return () => {
    listeners.delete(listener)
    if (listeners.size) return
    window.clearInterval(timer)
    stopLive?.()
    document.removeEventListener('visibilitychange', refreshIfDue)
    window.removeEventListener(ACCESS_DENIED_EVENT, refreshNow)
  }
}

const getSnapshot = () => (snapshot.token === getAuthToken() ? snapshot : EMPTY)

/** The access last read, without asking the server: null for anyone who is not a CAB. */
export const currentCabAccess = () => getSnapshot().access

/** False only when the module is known to be closed, by the plan or an unfinished company profile: its data is then not asked for. */
export const inPlan = (code: string): boolean => {
  const { access } = getSnapshot()
  return !access || ((access.modules.includes(code) || Boolean(access.reads?.includes(code))) && !waitsForProfile(access, code))
}

export const useCabAccess = () => useSyncExternalStore(subscribe, getSnapshot)

/** Whether the signed-in person may do something (see `may`). Always true for anyone who is not a CAB. */
export function useMay(): (what: string) => boolean {
  const { access } = useCabAccess()
  return (what) => !access || may(access, what)
}

/** Whether the plan has a module or feature, for parts inside a page. */
export function useHasModule(): (code: string) => boolean {
  const { access } = useCabAccess()
  return (code) => Boolean(access?.modules.includes(code))
}
