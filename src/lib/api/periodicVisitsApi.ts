import { authorizedRequest } from '@/lib/api/authorizedClient'

export const PERIODIC_VISIT_PROCEDURES = ['SURVEILLANCE_1', 'SURVEILLANCE_2', 'RECERTIFICATION'] as const
export type PeriodicVisitProcedure = (typeof PERIODIC_VISIT_PROCEDURES)[number]

export interface PeriodicVisit {
  id: string
  certificateNumber: string
  specificationName: string
  economicSectors: string[]
  /** The last day the audit can take place without losing the certificate. */
  visitingDate: string
  procedure: PeriodicVisitProcedure
}

export interface PaginatedResult<T> {
  items: T[]
  total: number
  page: number
  limit: number
  totalPages: number
}

/** The standards of all the client's certificates come with every page, for the filter. */
export type PeriodicVisitsPage = PaginatedResult<PeriodicVisit> & { specifications: string[] }

export interface ListPeriodicVisitsParams {
  page?: number
  limit?: number
  search?: string
  procedure?: PeriodicVisitProcedure
  specification?: string
}

export async function listPeriodicVisits(
  params: ListPeriodicVisitsParams = {}
): Promise<PeriodicVisitsPage> {
  const query = new URLSearchParams()
  if (params.page) query.set('page', String(params.page))
  if (params.limit) query.set('limit', String(params.limit))
  if (params.search?.trim()) query.set('search', params.search.trim())
  if (params.procedure) query.set('procedure', params.procedure)
  if (params.specification?.trim()) query.set('specification', params.specification.trim())

  const suffix = query.toString() ? `?${query.toString()}` : ''
  return authorizedRequest<PeriodicVisitsPage>(`/billing/periodic-visits${suffix}`)
}

export function formatVisitDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-US', {
    month: '2-digit',
    day: '2-digit',
    year: 'numeric',
  }).format(date)
}

const RED_SECTOR_CODES = new Set(['07', '14', '12'])

export function sectorBadgeVariant(code: string): 'red' | 'green' {
  return RED_SECTOR_CODES.has(code) ? 'red' : 'green'
}
