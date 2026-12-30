import { authorizedRequest } from '@/lib/api/authorizedClient'
import type { FeasibilityChange } from '@/lib/api/cabApplicationTechnicalFeasibilityApi'
import { listAllCabAuditClients } from '@/lib/api/clientRegistrationApi'
import type {
  ApplicationResponse,
  DraftApplicationRequest,
} from '@/lib/api/certificationApplicationApi'

export interface CabCertificationApplication extends ApplicationResponse {
  /** The CAB's technical feasibility assessment; null until someone saves one. */
  technicalFeasibility?: FeasibilityChange | null
  /** What the receipt page shows besides the client's own answers. */
  receipt?: {
    receivedBy: string | null
    accreditationBody: string | null
    clientLogoUrl: string | null
    documentsReviewed: boolean
  }
  clientName?: string | null
  organizationName?: string | null
  organization?: {
    id: string
    name: string
    city?: string | null
  }
  client?: {
    id?: string
    name?: string | null
    tradeName?: string | null
  }
}

export function extractApplicationClientName(
  item?: CabCertificationApplication | null,
): string {
  if (!item) return ''
  const candidates = [
    item.organization?.name,
    item.legalInfo?.organizationName,
    item.declarationInfo?.certificateNameEn,
    item.declarationInfo?.certificateNameAr,
    item.clientName,
    item.organizationName,
    item.client?.name,
    item.client?.tradeName,
    item.branches?.[0]?.branchName,
    item.legalInfo?.representativeName,
  ]
  for (const candidate of candidates) {
    const trimmed = candidate?.trim()
    if (trimmed && trimmed !== '—') return trimmed
  }
  return ''
}

const clientApplicationsPath = (clientId: string) =>
  `/cab-clients/${encodeURIComponent(clientId)}/certification-applications`

const LIST_TTL_MS = 60_000
let listInFlight: Promise<CabCertificationApplication[]> | null = null
let listCached: { at: number; data: CabCertificationApplication[] } | null = null

export function invalidateCabCertificationApplications(): void {
  listInFlight = null
  listCached = null
}

export function listCabCertificationApplications(): Promise<
  CabCertificationApplication[]
> {
  if (listCached && Date.now() - listCached.at < LIST_TTL_MS) {
    return Promise.resolve(listCached.data)
  }
  if (listInFlight) return listInFlight

  listInFlight = (async () => {
    const raw = await authorizedRequest<
      CabCertificationApplication[] | { items?: CabCertificationApplication[]; applications?: CabCertificationApplication[] }
    >('/cab/certification-applications')
    const rows: CabCertificationApplication[] = Array.isArray(raw)
      ? raw
      : Array.isArray(raw?.items)
        ? raw.items
        : Array.isArray(raw?.applications)
          ? raw.applications
          : []

    const clientsPromise = listAllCabAuditClients().catch(() => [])

    const hydrated = await Promise.all(
      rows.map(async (item) => {
        const hasName = Boolean(extractApplicationClientName(item))
        const hasCerts = Boolean(item.certificates && item.certificates.length > 0)
        if (hasName && hasCerts) return item
        try {
          const full = await getCabCertificationApplication(item.id)
          return {
            ...item,
            ...full,
            organization: full.organization ?? item.organization,
            legalInfo: full.legalInfo ?? item.legalInfo,
            declarationInfo: full.declarationInfo ?? item.declarationInfo,
            branches: full.branches?.length ? full.branches : item.branches,
            certificates: full.certificates?.length ? full.certificates : item.certificates,
          }
        } catch {
          return item
        }
      })
    )

    const clients = await clientsPromise
    const clientNameById = new Map(
      clients.map((c) => [c.id, (c.name || c.tradeName || '').trim()])
    )

    const enriched = hydrated.map((item) => {
      const existingName = extractApplicationClientName(item)
      const orgId = item.organization?.id ?? item.organizationId ?? ''
      const fallbackClientName = orgId ? clientNameById.get(orgId) : ''
      const resolvedName = existingName || fallbackClientName || ''
      if (resolvedName && !item.organization?.name?.trim()) {
        return {
          ...item,
          clientName: resolvedName,
          organization: {
            id: orgId,
            name: resolvedName,
            city: item.organization?.city ?? null,
          },
        }
      }
      return item
    })

    listCached = { at: Date.now(), data: enriched }
    return enriched
  })()
    .catch((error) => {
      if (listCached) return listCached.data
      throw error
    })
    .finally(() => {
      listInFlight = null
    })

  return listInFlight
}

export function createCabClientCertificationApplication(
  clientId: string,
  payload: DraftApplicationRequest,
): Promise<CabCertificationApplication> {
  invalidateCabCertificationApplications()
  return authorizedRequest(clientApplicationsPath(clientId), {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function listCabClientCertificationApplications(
  clientId: string,
): Promise<CabCertificationApplication[]> {
  return authorizedRequest(clientApplicationsPath(clientId))
}

export function updateCabClientCertificationApplicationDraft(
  clientId: string,
  applicationId: string,
  payload: DraftApplicationRequest,
): Promise<CabCertificationApplication> {
  return authorizedRequest(
    `${clientApplicationsPath(clientId)}/${encodeURIComponent(applicationId)}/draft`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  )
}

export function submitCabClientCertificationApplication(
  clientId: string,
  applicationId: string,
): Promise<CabCertificationApplication> {
  invalidateCabCertificationApplications()
  return authorizedRequest(
    `${clientApplicationsPath(clientId)}/${encodeURIComponent(applicationId)}/submit`,
    { method: 'POST' },
  )
}

export function getCabClientCertificationApplication(
  _clientId: string,
  applicationId: string,
): Promise<CabCertificationApplication> {
  return getCabCertificationApplication(applicationId)
}

export function getCabCertificationApplication(
  applicationId: string,
): Promise<CabCertificationApplication> {
  return authorizedRequest(
    `/cab/certification-applications/${encodeURIComponent(applicationId)}`,
  )
}

export function clientIdOf(
  application: CabCertificationApplication,
): string {
  return application.organization?.id ?? application.organizationId ?? ''
}

export async function startCabClientApplication(
  clientId: string,
): Promise<CabCertificationApplication> {
  const existing = await listCabClientCertificationApplications(clientId)
  const draft = existing.find((item) => item.status === 'DRAFT')
  if (draft) return draft
  return createCabClientCertificationApplication(clientId, {})
}

export async function resolveCabCertificationApplication(
  applicationId?: string | null,
  _clientId?: string | null,
): Promise<CabCertificationApplication | null> {
  if (!applicationId) return null
  try {
    return await getCabCertificationApplication(applicationId)
  } catch {
    const applications = await listCabCertificationApplications()
    const match = applications.find(
      (item) => item.id === applicationId || item.orderNumber === applicationId,
    )
    return match ?? null
  }
}

export interface CabApplicationOverlay {
  application: CabCertificationApplication
  clientId: string
  clientName: string
  standards: string[]
  submittedDate: Date
}

export async function loadCabApplicationOverlay(
  applicationId?: string | null,
  clientId?: string | null,
): Promise<CabApplicationOverlay | null> {
  try {
    const application = await resolveCabCertificationApplication(
      applicationId,
      clientId,
    )
    if (!application) return null
    const submitted =
      application.submittedAt || application.updatedAt || application.createdAt
    return {
      application,
      clientId: clientIdOf(application),
      clientName: extractApplicationClientName(application),
      standards: (application.certificates ?? [])
        .map(
          (certificate) =>
            certificate.certificateName || certificate.certificateCode || '',
        )
        .filter(Boolean),
      submittedDate: submitted ? new Date(submitted) : new Date(),
    }
  } catch {
    return null
  }
}
