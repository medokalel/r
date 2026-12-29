/**
 * What colleagues save shows on every open page at once: the server says "something changed" and the page
 * reads its record again. One connection per tab, open only while the tab is visible.
 */
import { useEffect, useRef } from 'react'
import { TAB_ID } from '@/lib/api/client'
import { API_BASE_URL } from '@/lib/api/config'
import { getAuthSession, getAuthToken } from '@/lib/authStorage'

const RETRY_MS = 3000
const REFUSED_MS = 30_000
const GATHER_MS = 250 // several saves in a row are read once

const pages = new Set<() => void>()
let connection: AbortController | null = null
let missed = false // something may have been saved while nobody was listening
let gathering: number | undefined

function announce() {
  window.clearTimeout(gathering)
  gathering = window.setTimeout(() => pages.forEach((page) => page()), GATHER_MS)
}

async function connect() {
  if (connection || !pages.size || document.visibilityState !== 'visible' || !getAuthSession()?.cab) return
  const mine = new AbortController()
  connection = mine
  while (!mine.signal.aborted) {
    let wait = RETRY_MS
    try {
      const response = await fetch(`${API_BASE_URL}/cab/live`, { headers: { Authorization: `Bearer ${getAuthToken()}` }, signal: mine.signal })
      if (response.ok && response.body) {
        if (missed) announce()
        missed = false
        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
        for (let text = ''; ; ) {
          const { done, value } = await reader.read()
          if (done) break
          const lines = (text + value).split('\n')
          text = lines.pop() ?? ''
          if (lines.some((line) => line.startsWith('data:') && line.slice(5).trim() !== TAB_ID)) announce()
        }
      } else wait = REFUSED_MS
    } catch {
      // the connection dropped, or the tab was hidden
    }
    missed = true
    if (!mine.signal.aborted) await new Promise((resolve) => window.setTimeout(resolve, wait))
  }
}
function disconnect() {
  connection?.abort()
  connection = null
}
const onVisibility = () => (document.visibilityState === 'visible' ? void connect() : disconnect())

/** Runs `reload` whenever a colleague or a client saved something; never twice at the same time. */
export function useLive(reload: () => unknown) {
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
    if (!pages.size) document.addEventListener('visibilitychange', onVisibility)
    pages.add(page)
    void connect()
    return () => {
      again = false
      pages.delete(page)
      if (pages.size) return
      document.removeEventListener('visibilitychange', onVisibility)
      disconnect()
      missed = false
    }
  }, [])
}
