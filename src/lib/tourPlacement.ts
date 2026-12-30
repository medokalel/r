/** Where a tour box goes. No imports, so the tests can run it alone. */
export interface Box { left: number; top: number; right: number; bottom: number }
export type TourSide = 'top' | 'right' | 'bottom' | 'left'

const GAP = 14
const EDGE = 16

/** The part of `target` that is in the window, with a little air around it; null when none of it is. */
export function litArea(target: Box, view: { width: number; height: number }, air = 6): Box | null {
  const lit = {
    left: Math.max(target.left - air, 0),
    top: Math.max(target.top - air, 0),
    right: Math.min(target.right + air, view.width),
    bottom: Math.min(target.bottom + air, view.height),
  }
  return lit.right - lit.left > 2 * air && lit.bottom - lit.top > 2 * air ? lit : null
}

/** Beside `lit` on the first side with room; over it, at the bottom, when no side has any. Always fully in the window. */
export function placeTourBox(
  lit: Box,
  size: { width: number; height: number },
  view: { width: number; height: number },
  side: TourSide,
  atEnd: boolean,
): { left: number; top: number } {
  const clamp = (value: number, length: number, room: number) => Math.max(EDGE, Math.min(value, room - length - EDGE))
  const room: Record<TourSide, boolean> = {
    top: lit.top - GAP - size.height >= EDGE,
    bottom: lit.bottom + GAP + size.height <= view.height - EDGE,
    left: lit.left - GAP - size.width >= EDGE,
    right: lit.right + GAP + size.width <= view.width - EDGE,
  }
  const at = ([side, 'bottom', 'top', 'right', 'left'] as TourSide[]).find((option) => room[option])
  if (!at) return { left: clamp((view.width - size.width) / 2, size.width, view.width), top: clamp(Infinity, size.height, view.height) }
  if (at === 'top' || at === 'bottom') {
    return {
      left: clamp(atEnd ? lit.right - size.width : lit.left, size.width, view.width),
      top: at === 'top' ? lit.top - GAP - size.height : lit.bottom + GAP,
    }
  }
  return {
    left: at === 'left' ? lit.left - GAP - size.width : lit.right + GAP,
    top: clamp(lit.top, size.height, view.height),
  }
}

/** The element of a step that is on the page now. A role, an empty list or a small screen can leave it out. */
export function findTourAnchor(stepId: string): HTMLElement | undefined {
  return [...document.querySelectorAll<HTMLElement>(`[data-tour-step="${stepId}"]`)].find(
    (element) => element.offsetWidth > 0 && element.offsetHeight > 0,
  )
}
