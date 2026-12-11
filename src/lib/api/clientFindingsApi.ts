import { syncNonconformitiesFromFindings, toItem, type NonconformityItem } from '@/lib/api/cabNonconformitiesApi'

/** Findings of the signed-in Audit Client only: the server returns just its organization's. */
export async function listClientFindings(): Promise<NonconformityItem[]> {
  return (await syncNonconformitiesFromFindings()).map((nc) => toItem(nc))
}

export async function getClientFinding(ncId: string): Promise<NonconformityItem | null> {
  const key = ncId.trim().toLowerCase()
  const items = await listClientFindings()
  return items.find((item) => item.id.toLowerCase() === key || item.ncId.toLowerCase() === key) ?? null
}
