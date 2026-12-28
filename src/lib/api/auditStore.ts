/**
 * The audit execution data lives on the server: the findings of the audit executions (audit execution
 * service) and the nonconformities they become (with the client's corrective-action response). What the
 * audit plan itself carries (execution steps, report, history, notes) is saved with the plan. The pages
 * read this synchronously, so it is loaded once into memory (`hydrateAuditStore`) and every change is
 * written through to the server before the caller continues.
 *
 * A CAB user reads and writes both. An audit client only sees its organization's nonconformities
 * (the server scopes them) and can only send the corrective-action response.
 */

import { inPlan } from '@/lib/subscription/store'
import { authorizedRequest } from '@/lib/api/authorizedClient'
import { getAuthToken, isAuditClientSession } from '@/lib/authStorage'
import { loadFindings, saveFindingOnServer } from '@/lib/api/auditExecutionApi'
import { currentFindingsOwner, type FindingRecord } from '@/lib/api/cabAuditReportingApi'
import { blankRecord, type StoredNonconformity } from '@/lib/api/nonconformityRegister'

interface State {
  findings: FindingRecord[]
  ncs: StoredNonconformity[]
}

const FRESH_MS = 5_000
let state: State = { findings: [], ncs: [] }
let loadedAt = 0
let loading: Promise<void> | null = null
let loadedFor = ''

const CAB = '/cab/audit-nonconformities'

/** A record saved without some field has it empty: one such record must not break the whole list. */
const loadNcs = async (path: string): Promise<StoredNonconformity[]> =>
  (await authorizedRequest<StoredNonconformity[]>(path)).map((nc) => ({ ...blankRecord(), ...nc }))

/** Loads the data when it is older than a few seconds. Pass `force` after a change made elsewhere. */
export function hydrateAuditStore(force = false): Promise<void> {
  const mode = isAuditClientSession() ? 'client' : 'cab'
  const who = `${mode}:${getAuthToken() ?? ''}`
  if (who !== loadedFor) {
    state = { findings: [], ncs: [] }
    loadedAt = 0
    loadedFor = who
  }
  if (!force && Date.now() - loadedAt < FRESH_MS) return Promise.resolve()
  loading ??= (async () => {
    if (mode === 'client') {
      state = { findings: [], ncs: await loadNcs('/audit-nonconformities') }
    } else {
      const [findings, ncs] = await Promise.all([
        loadFindings(currentFindingsOwner()),
        inPlan('NONCONFORMITIES') ? loadNcs(CAB) : [],
      ])
      state = { findings, ncs }
    }
    loadedAt = Date.now()
  })().finally(() => {
    loading = null
  })
  return loading
}

/** Forget what was loaded (sign-out, sign-in as someone else). */
export function resetAuditStore(): void {
  state = { findings: [], ncs: [] }
  loadedAt = 0
  loadedFor = ''
}

const put = <T>(path: string, data: T) =>
  authorizedRequest<T>(path, { method: 'PUT', body: JSON.stringify({ data }) })

const upsert = <T extends { id: string }>(list: T[], item: T): T[] =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item]

export const getFindings = () => state.findings
export const getNonconformities = () => state.ncs

/** Creates or updates a finding on the server; returns it with the id the server gave it. */
export async function saveFinding(finding: FindingRecord): Promise<FindingRecord> {
  const isNew = !state.findings.some((f) => f.id === finding.id)
  const saved = await saveFindingOnServer(finding, isNew)
  state.findings = upsert(state.findings.filter((f) => f.id !== finding.id), saved)
  return saved
}

/** Writes the nonconformities that are new or changed compared with what was loaded. */
export async function saveNonconformities(list: StoredNonconformity[]): Promise<void> {
  const known = new Map(state.ncs.map((nc) => [nc.id, JSON.stringify(nc)]))
  const changed = list.filter((nc) => known.get(nc.id) !== JSON.stringify(nc))
  for (const nc of changed) {
    // the server gives a new one another number when this one is taken by an audit this person does not see
    state.ncs = upsert(state.ncs, await put(`${CAB}/${encodeURIComponent(nc.id)}`, nc))
  }
}

/** The audit client sends its corrective-action response for one nonconformity. */
export async function sendClientResponse(nc: StoredNonconformity): Promise<StoredNonconformity> {
  const body = {
    correction: nc.correction,
    rootCause: nc.rootCause,
    correctiveAction: nc.correctiveAction,
    responsiblePerson: nc.responsiblePerson,
    targetDate: nc.targetDate,
    evidence: nc.evidence ?? [],
    status: nc.status === 'submitted' ? 'submitted' : 'in_progress',
    events: nc.events.slice(-1),
  }
  const saved = await authorizedRequest<StoredNonconformity>(`/audit-nonconformities/${encodeURIComponent(nc.id)}/response`, {
    method: 'PUT',
    body: JSON.stringify(body),
  })
  state.ncs = upsert(state.ncs, saved)
  return saved
}
