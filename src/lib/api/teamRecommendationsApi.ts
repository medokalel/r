import { useEffect, useState } from 'react'
import { authorizedRequest } from '@/lib/api/authorizedClient'

export interface TeamRecommendation {
  employeeProfileId: string
  fullName: string | null
  professionalRole: string | null
  /** 0-100: half for the application's standards covered, half for its IAF codes covered. */
  score: number
  standardsCovered: number
  standardsTotal: number
  iafCovered: number
  iafTotal: number
  eligible: boolean
  issues: { code: 'UNAVAILABLE' | 'BOOKED' | 'CONFLICT'; message: string }[]
}

export type TeamRecommendationRole = 'TEAM_LEADER' | 'AUDITOR' | 'TECHNICAL_EXPERT'

/** GET /cab/team-recommendations: employees ranked for the audit of one application, best first. */
export function fetchTeamRecommendations(
  applicationId: string,
  options: { startDate?: string; endDate?: string; role?: TeamRecommendationRole } = {},
): Promise<{ standards: string[]; iafCodes: string[]; items: TeamRecommendation[] }> {
  const query = new URLSearchParams({ applicationId })
  if (options.startDate) query.set('startDate', options.startDate)
  if (options.endDate) query.set('endDate', options.endDate)
  if (options.role) query.set('role', options.role)
  return authorizedRequest(`/cab/team-recommendations?${query}`)
}

/** The recommendations for the audit, or null while loading, when there is no application, or when the call fails. */
export function useTeamRecommendations(
  applicationId: string | null | undefined,
  startDate: string | undefined,
  endDate: string | undefined,
  role: TeamRecommendationRole = 'TEAM_LEADER',
): TeamRecommendation[] | null {
  const key = `${applicationId}|${startDate}|${endDate}|${role}`
  const [result, setResult] = useState<{ key: string; items: TeamRecommendation[] } | null>(null)
  useEffect(() => {
    if (!applicationId) return
    let active = true
    fetchTeamRecommendations(applicationId, { startDate, endDate, role })
      .then((data) => active && setResult({ key, items: data.items }))
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [applicationId, startDate, endDate, role, key])
  return applicationId && result?.key === key ? result.items : null
}
