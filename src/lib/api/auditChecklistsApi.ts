import { authorizedRequest } from '@/lib/api/authorizedClient'
import type { AuditChecklist, AuditChecklistDraft } from '@/lib/auditChecklistTypes'

export interface AuditChecklistsData {
  /** Read-only checklists that ship with the platform. */
  library: AuditChecklist[]
  /** The CAB's own editable checklists. */
  mine: AuditChecklist[]
}

const BASE = '/cab/audit-checklists'

const send = <T>(path: string, method: string, body?: unknown) =>
  authorizedRequest<T>(`${BASE}${path}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })

/** GET /cab/audit-checklists: the CAB's own checklists, default first. */
export const fetchMyAuditChecklists = () => send<AuditChecklist[]>('', 'GET')

/** GET /cab/audit-checklists/library and /cab/audit-checklists: both lists the checklists page shows. */
export const fetchAuditChecklists = async (): Promise<AuditChecklistsData> => {
  const [library, mine] = await Promise.all([send<AuditChecklist[]>('/library', 'GET'), fetchMyAuditChecklists()])
  return { library, mine }
}

/** GET /cab/audit-checklists/match: the checklists for one standard at one stage (for the audit execution). */
export const fetchMatchingAuditChecklists = (standard: string, stage?: string) => {
  const query = new URLSearchParams({ standard })
  if (stage) query.set('stage', stage)
  return send<AuditChecklist[]>(`/match?${query}`, 'GET')
}

export const createAuditChecklist = (input: { name: string; standardCode: string }) => send<AuditChecklist>('', 'POST', input)

export const saveAuditChecklist = (id: string, draft: AuditChecklistDraft) => send<AuditChecklist>(`/${id}`, 'PUT', draft)

export const copyAuditChecklist = (id: string, suffix: { en: string; ar: string }) =>
  send<AuditChecklist>(`/${id}/copy`, 'POST', { suffix })

export const setDefaultAuditChecklist = (id: string) => send<AuditChecklist>(`/${id}/default`, 'POST')

export const archiveAuditChecklist = (id: string) => send<AuditChecklist>(`/${id}/archive`, 'POST')

export const restoreAuditChecklist = (id: string) => send<AuditChecklist>(`/${id}/restore`, 'POST')

export const deleteAuditChecklist = (id: string) => send<null>(`/${id}`, 'DELETE')
