/**
 * What colleagues and clients save shows on every open page at once: the server says "something changed" and the
 * page reads its record again. One connection per tab, open only while the tab is visible. While there is no
 * connection the pages are read once a minute instead.
 */
import { useEffect, useRef } from 'react'
import { TAB_ID } from '@/lib/api/client'
import { API_BASE_URL } from '@/lib/api/config'
import { getAuthSession, getAuthToken } from '@/lib/authStorage'

const RETRY_MS = 3000
const REFUSED_MS = 30_000
const GATHER_MS = 250 // several saves in a row are read once
const FALLBACK_MS = 60_000

type Listener = { page: () => void; ownToo: boolean }
const pages = new Set<Listener>()
let connection: AbortController | null = null
let missed = false // something may have been saved while nobody was listening
let connected = false
let fallback: number | undefined
const gathering = { own: undefined as number | undefined, others: undefined as number | undefined }

/** `own`: this tab saved it, so only what does not know about it by itself is read again. */
function announce(own = false) {
  const kind = own ? 'own' : 'others'
  window.clearTimeout(gathering[kind])
  gathering[kind] = window.setTimeout(() => pages.forEach(({ page, ownToo }) => (!own || ownToo) && page()), GATHER_MS)
}

async function connect() {
  if (connection || !pages.size || document.visibilityState !== 'visible' || !getAuthToken() || !(getAuthSession()?.cab || getAuthSession()?.organization)) return
  const mine = new AbortController()
  connection = mine
  while (!mine.signal.aborted) {
    let wait = RETRY_MS
    try {
      const response = await fetch(`${API_BASE_URL}/cab/live`, { headers: { Authorization: `Bearer ${getAuthToken()}` }, signal: mine.signal })
      if (response.ok && response.body) {
        if (missed) announce()
        missed = false
        connected = true
        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
        for (let text = ''; ; ) {
          const { done, value } = await reader.read()
          if (done) break
          const lines = (text + value).split('\n')
          text = lines.pop() ?? ''
          const tabs = lines.filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trim())
          if (tabs.some((tab) => tab !== TAB_ID)) announce()
          if (tabs.includes(TAB_ID)) announce(true)
        }
      } else wait = REFUSED_MS
    } catch {
      // the connection dropped, or the tab was hidden
    }
    missed = true
    if (connection === mine) connected = false
    if (!mine.signal.aborted) await new Promise((resolve) => window.setTimeout(resolve, wait))
  }
}
function disconnect() {
  connection?.abort()
  connection = null
  connected = false
}
const onVisibility = () => (document.visibilityState === 'visible' ? void connect() : disconnect())

/** Calls `page` whenever something was saved; `ownToo` = also by this tab. Returns how to stop. */
export function onLive(page: () => void, ownToo = false): () => void {
  if (!pages.size) {
    document.addEventListener('visibilitychange', onVisibility)
    fallback = window.setInterval(() => !connected && document.visibilityState === 'visible' && announce(), FALLBACK_MS)
  }
  const listener = { page, ownToo }
  pages.add(listener)
  void connect()
  return () => {
    pages.delete(listener)
    if (pages.size) return
    document.removeEventListener('visibilitychange', onVisibility)
    window.clearInterval(fallback)
    disconnect()
    missed = false
  }
}

/** Runs `reload` whenever a colleague or a client saved something (`ownToo`: or this tab); never twice at the same time. */
export function useLive(reload: () => unknown, ownToo = false) {
  const latest = useRef(reload)
  useEffect(() => {
    latest.current = reload
  })
  useEffect(() => {
    let running = false
    let again = false
    const page = async () => {
      again = true
      if (running) return
      running = true
      while (again) {
        again = false
        try {
          await latest.current()
        } catch {
          // the page keeps what it shows; the next change reads it again
        }
      }
      running = false
    }
    const stop = onLive(() => void page(), ownToo)
    return () => {
      again = false
      stop()
    }
  }, [ownToo])
}
