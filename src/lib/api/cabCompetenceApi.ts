import { authorizedRequest } from '@/lib/api/authorizedClient'
import { accountKey } from '@/lib/authStorage'

export const PERSONNEL_QUALIFICATION_OPTIONS = [
  { value: "Bachelor's Degree", key: 'bachelor' },
  { value: "Master's Degree", key: 'master' },
  { value: 'Doctorate / PhD', key: 'doctorate' },
  { value: 'Diploma', key: 'diploma' },
] as const

export interface CompetencePerson {
  id: string
  code: string
  name: string
  role: 'Auditor' | 'Lead Auditor' | 'Technical Expert' | 'Decision Maker' | 'Reviewer'
  country: string
  schemes: string[]
  authorizedScope: string
  expiryDate: string
  status: 'Authorized' | 'Under review' | 'Pending' | 'Expired' | 'Suspended'
  avatarUrl?: string
  employmentStartDate?: string
  employmentEndDate?: string
  iafCodes?: string[]
  auditLanguages?: string[]
  baseCountry?: string
  baseCity?: string
  qualifications?: string
  email: string
  phone: string
  statusDot: 'Active' | 'Inactive' | 'Suspended'
  /** Whether this person signs in to the platform. */
  /** What this person does on top of the job title. */
  extraRoles?: string[]
  signIn?: 'NONE' | 'INVITED' | 'ACTIVE'
  // Evaluation data
  evaluation?: {
    scheme: string
    proposedSector: string
    evaluationDate: string
    evaluator: string
    overallResult: 'Competent' | 'Not Yet Competent' | 'Requires Training'
    comments: string
    highestQualification: string
    fieldOfStudy: string
    relevantExperienceYears: number
    sectorExperienceYears: number
    additionalNotes: string
    status: 'In progress' | 'Submitted' | 'Authorized' | 'Rejected'
    lastSaved: string
  }
  trainings?: Array<{
    id: string
    date: string
    course: string
    provider: string
    result: 'Completed' | 'Pending' | 'Failed'
  }>
  auditLogs?: Array<{
    id: string
    date: string
    client: string
    clientCode: string
    activity: string
    role: string
    result: 'Satisfactory' | 'Needs Improvement' | 'Unsatisfactory'
  }>
  witnessings?: Array<{
    id: string
    date: string
    client: string
    clientCode: string
    auditType: string
    witnessedBy: string
    outcome: 'Positive' | 'Conditional' | 'Negative'
  }>
  restrictions?: Array<{
    id: string
    type: string
    details: string
    expiry?: string
  }>
}

const STORAGE_KEY = 'icasco_cab_competence_personnel_v1'

export const INITIAL_PERSONNEL: CompetencePerson[] = []

const MOCK_IDS = new Set(['per-1', 'per-2', 'per-3', 'per-4', 'per-5', 'per-6'])

export function getStoredPersonnel(): CompetencePerson[] {
  try {
    // once shared by every account of this browser; the server has it all
    if (accountKey(STORAGE_KEY) !== STORAGE_KEY) localStorage.removeItem(STORAGE_KEY)
    const raw = localStorage.getItem(accountKey(STORAGE_KEY))
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        const dynamicOnly = parsed.filter((p) => p && !MOCK_IDS.has(p.id))
        if (dynamicOnly.length !== parsed.length) {
          savePersonnelList(dynamicOnly)
        }
        return dynamicOnly
      }
    }
  } catch {
    // Ignore JSON parse errors
  }
  return []
}

type CompetenceSlice = Pick<CompetencePerson, 'evaluation' | 'trainings' | 'auditLogs' | 'witnessings' | 'restrictions'>

/** What the server already has per employee, so only real changes are sent. */
const pushed = new Map<string, string>()

const sliceOf = (p: CompetencePerson): CompetenceSlice => ({
  evaluation: p.evaluation,
  trainings: p.trainings,
  auditLogs: p.auditLogs,
  witnessings: p.witnessings,
  restrictions: p.restrictions,
})

/** Evaluation, trainings, audit logs, witnessings and restrictions live in the database; localStorage is only a cache. */
export function savePersonnelList(list: CompetencePerson[]): void {
  localStorage.setItem(accountKey(STORAGE_KEY), JSON.stringify(list))
  for (const person of list) {
    if (!person.id || person.id.startsWith('per-')) continue
    const slice = sliceOf(person)
    if (Object.values(slice).every((v) => v === undefined)) continue
    const json = JSON.stringify(slice)
    if (pushed.get(person.id) === json) continue
    pushed.set(person.id, json)
    authorizedRequest(`/cab-employees/${person.id}/competence`, { method: 'PUT', body: json }).catch(() => pushed.delete(person.id))
  }
}

/** Merge the competence records the server returned with the employees into the local cache. */
export function rememberServerCompetence(
  employees: { id: string; employeeCode?: string | null; fullName?: string | null; email?: string | null; competenceRecord?: CompetenceSlice | null }[],
): void {
  const list = getStoredPersonnel()
  let changed = false
  for (const e of employees) {
    const record = e.competenceRecord
    if (!record) continue
    pushed.set(e.id, JSON.stringify(sliceOf(record as CompetencePerson)))
    const i = list.findIndex((p) => p.id === e.id)
    if (i >= 0) list[i] = { ...list[i], ...record }
    else list.push({ id: e.id, code: e.employeeCode ?? '', name: e.fullName ?? '', email: e.email ?? '', phone: '', role: 'Auditor', country: '', schemes: [], authorizedScope: '', expiryDate: '', status: 'Pending', statusDot: 'Active', ...record })
    changed = true
  }
  if (changed) localStorage.setItem(accountKey(STORAGE_KEY), JSON.stringify(list))
}

export function getPersonById(idOrCode: string): CompetencePerson | undefined {
  const list = getStoredPersonnel()
  return list.find((p) => p.id === idOrCode || p.code === idOrCode)
}

export function savePersonEvaluation(idOrCode: string, updated: Partial<CompetencePerson>): CompetencePerson | undefined {
  const list = getStoredPersonnel()
  const idx = list.findIndex((p) => p.id === idOrCode || p.code === idOrCode)
  if (idx === -1) return undefined
  const merged: CompetencePerson = {
    ...list[idx],
    ...updated,
    evaluation: {
      ...list[idx].evaluation,
      ...(updated.evaluation || {}),
      lastSaved: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) + ', ' + new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
    } as CompetencePerson['evaluation'],
  }
  list[idx] = merged
  savePersonnelList(list)
  return merged
}
