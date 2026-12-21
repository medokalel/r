import { useEffect } from 'react'

let lockCount = 0
let previousOverflow = ''
let previousPaddingInlineEnd = ''

/**
 * Stops the page behind an overlay from scrolling while that overlay is open. The lock is reference
 * counted so stacked overlays (a sheet opened from a drawer) release only when the last one closes,
 * and the previous inline styles are restored so closing never leaves the page shifted or stuck.
 */
export function useScrollLock(active = true) {
  useEffect(() => {
    if (!active) return
    const body = document.body
    if (lockCount === 0) {
      previousOverflow = body.style.overflow
      previousPaddingInlineEnd = body.style.paddingInlineEnd
      const scrollbar = window.innerWidth - document.documentElement.clientWidth
      body.style.overflow = 'hidden'
      if (scrollbar > 0) body.style.paddingInlineEnd = `${scrollbar}px`
    }
    lockCount += 1
    return () => {
      lockCount -= 1
      if (lockCount === 0) {
        body.style.overflow = previousOverflow
        body.style.paddingInlineEnd = previousPaddingInlineEnd
      }
    }
  }, [active])
}

/** Locks page scrolling for as long as the overlay that renders it stays mounted. */
export function ScrollLock() {
  useScrollLock(true)
  return null
}
