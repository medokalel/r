import { createContext, useContext, useState, useEffect, type ReactNode } from 'react'
import { findTourAnchor } from '@/lib/tourPlacement'
import { getAuthSession } from '@/lib/authStorage'

export interface TourStepConfig {
  id: string
  step: number
  totalSteps: number
  title: string
  description: string
  side?: 'top' | 'right' | 'bottom' | 'left'
  align?: 'start' | 'center' | 'end'
}

const TOUR_STATUS_KEY_PREFIX = 'icasco_tour_status'
const TOUR_PENDING_KEY_PREFIX = 'icasco_pending_tour'

export function getTourUserKey(): string | null {
  const session = getAuthSession()
  // colleagues can share a computer: everyone has their own tours
  if (session?.user?.role?.name === 'CAB_MEMBER') return session.user.id
  return session?.cab?.id ?? session?.organization?.id ?? session?.user?.id ?? null
}

export function getTourStatusKey(tourId: string): string {
  const id = getTourUserKey()
  const base = `${TOUR_STATUS_KEY_PREFIX}_${tourId}`
  return id ? `${base}_${id}` : base
}

export function setTourStatus(tourId: string, status: 'completed' | 'skipped'): void {
  localStorage.setItem(getTourStatusKey(tourId), status)
}

/**
 * Call this from wherever a tour's onboarding flow finishes, so the tour
 * auto-starts the first time the user lands on the page it belongs to.
 * `tourId` must match the `tourId` passed to that page's <TourProvider>.
 */
export function markTourPending(tourId: string): void {
  localStorage.setItem(`${TOUR_PENDING_KEY_PREFIX}_${tourId}`, 'true')
  localStorage.removeItem(getTourStatusKey(tourId))
}

interface TourContextType {
  steps: TourStepConfig[]
  /** Place of the current step among the steps that are on the page. */
  currentStepIndex: number
  activeStepId: string | null
  /** How many steps are on the page. */
  totalSteps: number
  isTourActive: boolean
  /** The last button leads to the tour of another page. */
  hasNextSection: boolean
  nextStep: () => void
  prevStep: () => void
  skipTour: () => void
  startTour: () => void
}

const TourContext = createContext<TourContextType | undefined>(undefined)

interface TourProviderProps {
  /** Unique id for this tour (e.g. 'cab-dashboard', 'auditee-dashboard'). Namespaces its storage keys. */
  tourId: string
  /** Ordered steps this tour walks through. Those whose element is not on the page are left out. */
  steps: TourStepConfig[]
  children: ReactNode
  hasNextSection?: boolean
  /** Called after the user clicks Finish on the last step. */
  onComplete?: () => void
  /** Called after the user skips the tour (in addition to persisting skipped status). */
  onSkip?: () => void
}

const LOOK_EVERY_MS = 200

export function TourProvider({ tourId, steps, children, hasNextSection = false, onComplete, onSkip }: TourProviderProps) {
  const [running, setRunning] = useState(false)
  const [activeStepId, setActiveStepId] = useState<string | null>(null)
  const [onPage, setOnPage] = useState<string[]>([])
  const allIds = steps.map((step) => step.id).join('|')

  useEffect(() => {
    const pendingKey = `${TOUR_PENDING_KEY_PREFIX}_${tourId}`
    const statusKey = getTourStatusKey(tourId)
    if (localStorage.getItem(pendingKey) === 'true') {
      localStorage.removeItem(pendingKey)
      localStorage.removeItem(statusKey)
    }
    setActiveStepId(null)
    setRunning(!localStorage.getItem(statusKey))
  }, [tourId])

  // Which steps are on the page changes while it loads: the tour begins once that settles, and moves on from a step that goes away.
  useEffect(() => {
    if (!running) return
    const ids = allIds.split('|')
    let before = ''
    let unchanged = 0
    let looks = 0
    const look = () => {
      const now = ids.filter(findTourAnchor)
      unchanged = now.join('|') === before ? unchanged + 1 : 0
      before = now.join('|')
      looks += 1
      setOnPage((current) => (current.join('|') === before ? current : now))
      if (activeStepId) {
        if (now.includes(activeStepId) || unchanged < 3) return
        const next = now.find((id) => ids.indexOf(id) > ids.indexOf(activeStepId))
        if (next) setActiveStepId(next)
        else setRunning(false)
      } else if (now.length === ids.length || (now.length && unchanged * LOOK_EVERY_MS >= 1200)) {
        setActiveStepId(now[0])
      } else if (looks * LOOK_EVERY_MS > 20_000) setRunning(false)
    }
    look()
    const timer = setInterval(look, LOOK_EVERY_MS)
    return () => clearInterval(timer)
  }, [running, activeStepId, allIds])

  const stop = (status: 'completed' | 'skipped') => {
    setRunning(false)
    setActiveStepId(null)
    setTourStatus(tourId, status)
    if (status === 'completed') onComplete?.()
    else onSkip?.()
  }

  const currentStepIndex = activeStepId ? onPage.indexOf(activeStepId) : -1
  const isTourActive = running && currentStepIndex >= 0

  const nextStep = () => {
    const next = onPage[currentStepIndex + 1]
    if (next) setActiveStepId(next)
    else stop('completed')
  }

  const prevStep = () => {
    if (currentStepIndex > 0) setActiveStepId(onPage[currentStepIndex - 1])
  }

  const startTour = () => {
    localStorage.removeItem(getTourStatusKey(tourId))
    setActiveStepId(null)
    setRunning(true)
  }

  return (
    <TourContext.Provider
      value={{
        steps,
        currentStepIndex,
        activeStepId: isTourActive ? activeStepId : null,
        totalSteps: onPage.length,
        isTourActive,
        hasNextSection,
        nextStep,
        prevStep,
        skipTour: () => stop('skipped'),
        startTour,
      }}
    >
      {children}
    </TourContext.Provider>
  )
}

export function useTour() {
  const context = useContext(TourContext)
  if (!context) {
    throw new Error('useTour must be used within a TourProvider')
  }
  return context
}

/**
 * Same context, but returns `undefined` instead of throwing when there's no
 * TourProvider above. For components reused across many pages (e.g. a shared
 * header) where only some of those pages actually run a tour — lets them
 * render a "take the tour" affordance only where one exists.
 */
export function useOptionalTour(): TourContextType | undefined {
  return useContext(TourContext)
}
