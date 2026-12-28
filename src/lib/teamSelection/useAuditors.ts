import { useEffect, useState } from 'react'
import type { AuditTeamMember } from '@/lib/api/cabAuditPlanningApi'
import { currentCabAccess, inPlan } from '@/lib/subscription/store'
import { loadPersonnelRegister } from './personnelRegisterApi'
import { getAuditorRegister } from './teamMember'

/** The CAB employees who can audit (lead auditors, auditors, technical experts); empty until loaded. */
export function useAuditors(): AuditTeamMember[] {
  const [auditors, setAuditors] = useState<AuditTeamMember[]>([])
  useEffect(() => {
    if (!inPlan('COMPETENCE') && !currentCabAccess()?.can?.includes('listAuditors')) return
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
