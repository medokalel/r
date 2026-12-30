import { loadCabApplicationOverlay } from '@/lib/api/cabCertificationApplicationApi'
import { getCabDisplayName } from '@/lib/api/cabApi'
import { deriveClientCode } from '@/lib/api/clientRegistrationApi'
import type { ApplicationStatus } from '@/lib/api/certificationApplicationApi'
import { LANGUAGE_OPTIONS } from '@/lib/languages'

export interface CabApplicationReceipt {
  id: string
  /** The order number, or the id of an application that has none yet. */
  referenceNo: string
  status: ApplicationStatus
  clientName: string
  requestType: 'NEW' | 'RENEWAL'
  certificationBody: string
  accreditationBody: string
  /** The person of the CAB who took the application in; '' while nobody has. */
  receivedBy: string
  /** '' while the client has not sent the application. */
  receivedOnDate: string
  receivedOnTime: string
  standards: string[]
  /** The earliest date the client expects Stage 1, over its sites. */
  expectedStage1Date: string
  numberOfSites: number
  /** English names of the languages the management system is kept in. */
  languages: string[]
  client: {
    logoUrl: string
    code: string
    organizationType: string
    country: string
    legalEntityName: string
    registrationLicenseNo: string
    industry: string
  }
  scopeEn: string
  scopeAr: string
  documents: { total: number; reviewed: number }
}

const day = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })
const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })

/** Only what the application and the CAB's profile really hold; null when the application cannot be read. */
export async function getCabApplicationReceipt(
  applicationId: string,
  clientId?: string,
): Promise<CabApplicationReceipt | null> {
  const [overlay, cabName] = await Promise.all([loadCabApplicationOverlay(applicationId, clientId), getCabDisplayName()])
  if (!overlay) return null

  const { application, standards } = overlay
  const { legalInfo, consultantInfo, declarationInfo, receipt } = application
  const branches = application.branches ?? []
  const total = application.documents?.length ?? 0
  const received = application.submittedAt ? new Date(application.submittedAt) : null
  const stage1 = branches.flatMap((branch) => branch.phase1ExpectedDate ?? []).sort()[0]
  const codes = consultantInfo?.systemLanguages?.length
    ? consultantInfo.systemLanguages
    : [consultantInfo?.systemLanguage ?? ''].filter(Boolean)

  return {
    id: application.id,
    referenceNo: application.orderNumber || application.id,
    status: application.status,
    clientName: overlay.clientName,
    requestType: legalInfo?.requestType === 'RENEWAL' ? 'RENEWAL' : 'NEW',
    certificationBody: cabName.trim(),
    accreditationBody: receipt?.accreditationBody ?? '',
    receivedBy: receipt?.receivedBy ?? '',
    receivedOnDate: received ? day.format(received) : '',
    receivedOnTime: received ? time.format(received) : '',
    standards: standards.map((name) => name.replace(/_/g, ' ')),
    expectedStage1Date: stage1 ? day.format(new Date(stage1)) : '',
    numberOfSites: Math.max(1, branches.length),
    languages: codes.map((code) => LANGUAGE_OPTIONS.find((option) => option.code.toUpperCase() === code.toUpperCase())?.name ?? code),
    client: {
      logoUrl: receipt?.clientLogoUrl ?? '',
      code: deriveClientCode(overlay.clientId),
      organizationType: legalInfo?.organizationNature ?? '',
      country: legalInfo?.country ?? '',
      legalEntityName: legalInfo?.organizationName ?? '',
      registrationLicenseNo: legalInfo?.commercialRegisterNumber ?? '',
      industry: legalInfo?.mainActivity ?? '',
    },
    scopeEn: declarationInfo?.certificateScopeEn ?? '',
    scopeAr: declarationInfo?.certificateScopeAr ?? '',
    documents: { total, reviewed: receipt?.documentsReviewed ? total : 0 },
  }
}
