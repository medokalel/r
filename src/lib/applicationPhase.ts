/**
 * Where an application stands: the step of the bar and what it is waiting for. The server decides it from the
 * application's records (`application-phase.js`), so the client's page and the CAB's always show the same step.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { TFunction } from 'i18next'
import type { ApplicationPhase, ApplicationResponse, ApplicationStatus } from '@/lib/api/certificationApplicationApi'
import { useLive } from '@/lib/live'

/** The bar's steps, in the order an application goes through them; labels under `clientRequestStages.*`. */
export const REQUEST_STAGE_KEYS = [
  'application',
  'applicationReview',
  'quotation',
  'financial',
  'contracting',
  'auditPlanning',
  'auditExecution',
  'auditReporting',
  'certificationDecision',
  'surveillanceProgramme',
] as const

export type RequestStageKey = (typeof REQUEST_STAGE_KEYS)[number]

const DRAFT_PHASE: ApplicationPhase = { stage: 'application', step: 'draft', audit: null }

const auditName = (t: TFunction, phase: ApplicationPhase) => ({ audit: phase.audit ? t(`memberAccess.stages.${phase.audit}`) : '' })

/** What the client reads: what the application waits for, and what to do about it. */
export const clientPhaseText = (t: TFunction, phase: ApplicationPhase) => ({
  title: t(`accreditation.phase.${phase.step}.title`, auditName(t, phase)),
  subtitle: t(`accreditation.phase.${phase.step}.subtitle`, auditName(t, phase)),
})

/** The same step in the CAB's words. */
export const cabPhaseText = (t: TFunction, phase: ApplicationPhase) => t(`cab.applicationPhase.${phase.step}`, auditName(t, phase))

/**
 * The application's phase, kept up to date while the page is open: read again when its status changes here, when
 * someone saves something, and when the page is looked at again.
 */
export function useApplicationPhase(
  id: string | null,
  status: ApplicationStatus,
  read: (id: string) => Promise<ApplicationResponse>,
): { phase: ApplicationPhase | null; status: ApplicationStatus } {
  const [latest, setLatest] = useState<ApplicationResponse | null>(null)
  const asked = useRef(0)

  const reread = useCallback(async () => {
    if (!id || status === 'DRAFT' || document.visibilityState !== 'visible') return
    const mine = ++asked.current
    try {
      const answer = await read(id)
      if (mine === asked.current) setLatest(answer) // a slow older answer never replaces a newer one
    } catch {
      // the bar keeps what it shows; the next reading corrects it
    }
  }, [id, read, status])

  useEffect(() => {
    const first = window.setTimeout(reread)
    document.addEventListener('visibilitychange', reread)
    return () => {
      window.clearTimeout(first)
      document.removeEventListener('visibilitychange', reread)
    }
  }, [reread])
  useLive(reread)

  if (status === 'DRAFT') return { phase: DRAFT_PHASE, status }
  return latest?.id === id ? { phase: latest.phase ?? null, status: latest.status } : { phase: null, status }
}
