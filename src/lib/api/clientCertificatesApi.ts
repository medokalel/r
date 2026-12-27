import { ApiError } from '@/lib/api/client'
import { authorizedRequest } from '@/lib/api/authorizedClient'
import {
  USE_CLIENT_CERTIFICATES_PREVIEW,
  buildPreviewClientCertificateDocument,
  buildPreviewClientCertificates,
} from '@/lib/api/clientCertificatesPreviewMock'
import type {
  CertificateIssuer,
  CertificateLanguage,
  CertificateMark,
  CertificateSignatory,
  LocalizedText,
} from '@/lib/api/cabCertificatesApi'
import {
  clientVisibleCertificates,
  findClientCertificate,
  type ClientCertificateItem,
} from '@/lib/clientCertificates'

/**
 * The issued certificate as the client can open it: what the certificate prints, in the
 * language it was issued in. The backend returns this with the certificate; until that
 * endpoint exists the client page shows the record and says the document is not published.
 */
export interface ClientCertificateDocument {
  language: CertificateLanguage
  templateId?: string
  revisionNumber?: number
  iafCodeLine?: string
  siteOfficeLine?: string
  /** Printed on the certificate, e.g. "CERT-0023". */
  certificateNumber: string
  issuer: CertificateIssuer
  standard: {
    /** Standard with its edition, e.g. "ISO 9001:2015". */
    code: string
    /** Management-system name used in sentences. */
    systemName: LocalizedText
  }
  content: {
    tradeName: LocalizedText
    clientName: LocalizedText
    clientAddress: LocalizedText
    scope: LocalizedText
    clientLogoUrl: string | null
  }
  /** ISO dates (YYYY-MM-DD). */
  issueDate: string
  effectiveDate: string
  expiryDate: string
  includeQrCode: boolean
  signatory: CertificateSignatory | null
  marks: CertificateMark[]
}

export interface ClientCertificate {
  item: ClientCertificateItem
  /** Null when the certification body has not published the issued document yet. */
  document: ClientCertificateDocument | null
}

/** Certificates of the signed-in Audit Client only: the server scopes them to the organization and never sends drafts.
 *  PREVIEW ONLY: while USE_CLIENT_CERTIFICATES_PREVIEW is true it returns hardcoded demo rows instead. */
export async function listClientCertificates(): Promise<ClientCertificateItem[]> {
  if (USE_CLIENT_CERTIFICATES_PREVIEW) return clientVisibleCertificates(await buildPreviewClientCertificates())
  return clientVisibleCertificates(await authorizedRequest<ClientCertificateItem[]>('/client/certificates'))
}

/** One certificate the signed-in client owns, with the document it can open.
 *  Null for anything not in the client's own list: another client's record or a draft. */
export async function getClientCertificate(certificateId: string): Promise<ClientCertificate | null> {
  if (USE_CLIENT_CERTIFICATES_PREVIEW) {
    const item = findClientCertificate(await listClientCertificates(), certificateId)
    return item ? { item, document: await buildPreviewClientCertificateDocument(item) } : null
  }
  try {
    return await authorizedRequest<ClientCertificate>(`/client/certificates/${encodeURIComponent(certificateId)}`)
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) return null
    throw e
  }
}
