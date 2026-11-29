import { useEffect, useState } from 'react'
import type { AuditTeamMember } from '@/lib/api/cabAuditPlanningApi'
import { loadPersonnelRegister } from './personnelRegisterApi'
import { getAuditorRegister } from './teamMember'

/** The CAB employees who can audit (lead auditors, auditors, technical experts); empty until loaded. */
export function useAuditors(): AuditTeamMember[] {
  const [auditors, setAuditors] = useState<AuditTeamMember[]>([])
  useEffect(() => {
    let active = true
    loadPersonnelRegister()
      .then(() => active && setAuditors(getAuditorRegister()))
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [])
  return auditors
}
