import { useCallback, useEffect, useState } from 'react'
import { getCabCertificationApplication } from './cabCertificationApplicationApi'
import { useLive } from '@/lib/live'

/** Whether the application's agreement is signed by both sides. The server decides it and refuses an audit without it. */
export interface AgreementGate {
  ready: boolean
  /** What is missing: a key of `cab.auditPlanning.gate`. */
  step: 'agreementPreparing' | 'agreementSent' | 'agreementSigned' | 'agreementEnded' | null
  /** Number of the agreement, for example `AGR-0001`; null when there is none. */
  number: string | null
  version: number | null
  /** The audit that is due now (for example `STAGE_1`); the later ones wait until its report is issued. */
  dueAudit: string | null
}

/** The gate of one application, read again when someone signs; null until it is known. */
export function useAgreementGate(applicationId: string | null | undefined): AgreementGate | null {
  const [result, setResult] = useState<{ id: string; gate: AgreementGate | null } | null>(null)
  const read = useCallback(async () => {
    if (!applicationId) return
    try {
      const { auditAgreement } = await getCabCertificationApplication(applicationId)
      setResult({ id: applicationId, gate: auditAgreement ?? null })
    } catch {
      // the page keeps what it shows; the server refuses what is not allowed
    }
  }, [applicationId])
  useEffect(() => {
    const first = window.setTimeout(read)
    window.addEventListener('focus', read)
    return () => {
      window.clearTimeout(first)
      window.removeEventListener('focus', read)
    }
  }, [read])
  useLive(read)
  return result && result.id === applicationId ? result.gate : null
}

export const agreementName = (gate: AgreementGate): string => (gate.number ? `${gate.number} v${gate.version}` : '')
