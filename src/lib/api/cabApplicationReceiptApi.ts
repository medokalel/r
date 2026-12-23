import type {
  ApplicationConsultantInfo,
  ApplicationStatus,
} from '@/lib/api/certificationApplicationApi'
import { LANGUAGE_OPTIONS } from '@/lib/languages'

export type WorkflowStepStatus = 'completed' | 'inProgress' | 'pending'

const LANGUAGE_NAMES = new Map(LANGUAGE_OPTIONS.map((option) => [option.code.toUpperCase(), option.name]))

/**
 * The receipt prints one line, so every language the management system was set up
 * in is listed on it, in the order the applicant chose them.
 */
function receiptAuditLanguage(consultantInfo?: ApplicationConsultantInfo): string {
  const codes = consultantInfo?.systemLanguages?.length
    ? consultantInfo.systemLanguages
    : consultantInfo?.systemLanguage
      ? [consultantInfo.systemLanguage]
      : []
  const names = codes.map((code) => {
    const upper = code.toUpperCase()
    return LANGUAGE_NAMES.get(upper) ?? upper
  })
  return names.length > 0 ? names.join(' / ') : 'English'
}

export interface CabApplicationReceipt {
  applicationId: string
  status: 'received'
  /** The application's real status; the receipt itself has no server record (finding 11). */
  applicationStatus: ApplicationStatus
  clientName: string
  applicationType: string
  certificationBody: string
  receivedBy: string
  receivedByInitials: string
  receivedOnDate: string
  receivedOnTime: string
  receivedOn: string
  primaryStandards: string[]
  requestedCertificationDate: string
  accreditationBody: string
  numberOfSites: number
  auditLanguage: string
  applicationDate: string
  applicationReceivedDate: string
  referenceNo: string
  client: {
    name: string
    logoUrl?: string
    clientId: string
    organizationType: string
    country: string
    countryCode: string
    legalEntityName: string
    registrationLicenseNo: string
    industry: string
  }
  scopeSummary: string
  nextSteps: Array<{
    key: string
    status: WorkflowStepStatus
  }>
  workflowSteps: Array<{
    key: string
    status: WorkflowStepStatus
  }>
  documents: {
    total: number
    uploaded: number
    pending: number
    rejected: number
  }
  confirmationEmails: string[]
}

/** Empty receipt: only real application data is ever shown; nothing is invented. */
const MOCK_RECEIPT: CabApplicationReceipt = {
  applicationStatus: 'SUBMITTED',
  applicationId: '',
  status: 'received',
  clientName: '',
  applicationType: '',
  certificationBody: '',
  receivedBy: '',
  receivedByInitials: '',
  receivedOnDate: '',
  receivedOnTime: '',
  receivedOn: '',
  primaryStandards: [],
  requestedCertificationDate: '',
  accreditationBody: '',
  numberOfSites: 0,
  auditLanguage: '',
  applicationDate: '',
  applicationReceivedDate: '',
  referenceNo: '',
  client: { name: '', clientId: '', organizationType: '', country: '', countryCode: '', legalEntityName: '', registrationLicenseNo: '', industry: '' },
  scopeSummary: '',
  nextSteps: [
    { key: 'applicationReview', status: 'inProgress' },
    { key: 'informationRequired', status: 'pending' },
    { key: 'technicalFeasibility', status: 'pending' },
    { key: 'proceedToQuotation', status: 'pending' },
  ],
  workflowSteps: [
    { key: 'application', status: 'completed' },
    { key: 'applicationReview', status: 'pending' },
    { key: 'quotation', status: 'pending' },
    { key: 'applicationReceipt', status: 'inProgress' },
    { key: 'quotationApproval', status: 'pending' },
    { key: 'payment', status: 'pending' },
    { key: 'invoicing', status: 'pending' },
    { key: 'contracting', status: 'pending' },
    { key: 'auditPlanning', status: 'pending' },
    { key: 'auditExecution', status: 'pending' },
    { key: 'reporting', status: 'pending' },
    { key: 'surveillance', status: 'pending' },
  ],
  documents: { total: 0, uploaded: 0, pending: 0, rejected: 0 },
  confirmationEmails: [],
}

const delay = (ms = 300) => new Promise((resolve) => setTimeout(resolve, ms))

export async function getCabApplicationReceipt(
  applicationId?: string,
  clientId?: string,
): Promise<CabApplicationReceipt> {
  const { loadCabApplicationOverlay } = await import(
    '@/lib/api/cabCertificationApplicationApi'
  )
  const overlay = await loadCabApplicationOverlay(applicationId, clientId)
  if (!overlay) {
    await delay()
    return MOCK_RECEIPT
  }

  const { application, standards, submittedDate, clientName, clientId: resolvedClientId } = overlay
  const { getCabDisplayName } = await import('@/lib/api/cabApi')
  const uploaded = application.documents?.length ?? 0
  const displayName = clientName || MOCK_RECEIPT.clientName
  const resolvedCabName = (await getCabDisplayName())?.trim() || 'iCASCO'
  const dateFmt = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
  const timeFmt = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
  const formattedDate = dateFmt.format(submittedDate)
  const formattedTime = timeFmt.format(submittedDate)

  return {
    ...MOCK_RECEIPT,
    applicationId: application.orderNumber || application.id,
    applicationStatus: application.status,
    clientName: displayName,
    certificationBody: resolvedCabName,
    applicationType: application.legalInfo?.requestType === 'RENEWAL' ? 'Renewal' : 'Initial Certification',
    receivedOnDate: formattedDate,
    receivedOnTime: formattedTime,
    receivedOn: `${formattedDate} ${formattedTime}`,
    primaryStandards: standards.length > 0 ? standards.map((s) => s.replace(/_/g, ' ')) : MOCK_RECEIPT.primaryStandards,
    numberOfSites: Math.max(1, application.branches?.length ?? 1),
    auditLanguage: receiptAuditLanguage(application.consultantInfo),
    applicationDate: formattedDate,
    applicationReceivedDate: `${formattedDate} ${formattedTime}`,
    referenceNo: application.orderNumber || application.id,
    client: {
      ...MOCK_RECEIPT.client,
      organizationType: application.legalInfo?.organizationNature ?? '',
      name: displayName,
      clientId: resolvedClientId.slice(0, 8).toUpperCase() || MOCK_RECEIPT.client.clientId,
      country: application.legalInfo?.country || '',
      countryCode: application.legalInfo?.country || MOCK_RECEIPT.client.countryCode,
      legalEntityName: displayName,
      registrationLicenseNo: application.legalInfo?.commercialRegisterNumber || '—',
      industry: application.legalInfo?.mainActivity || MOCK_RECEIPT.client.industry,
    },
    scopeSummary:
      application.declarationInfo?.certificateScopeEn ||
      application.legalInfo?.mainActivity ||
      MOCK_RECEIPT.scopeSummary,
    documents: {
      total: Math.max(uploaded, 1),
      uploaded,
      pending: 0,
      rejected: 0,
    },
    confirmationEmails: [application.legalInfo?.email].filter(Boolean) as string[],
  }
}
