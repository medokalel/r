import { getAuthSession } from '@/lib/authStorage'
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
  scopeCertificatesToClient,
  type ClientCertificateItem,
} from '@/lib/clientCertificates'

/**
 * The issued certificate as the client can open it: what the certificate prints, in the
 * language it was issued in. The backend returns this with the certificate; until that
 * endpoint exists the client page shows the record and says the document is not published.
 */
export interface ClientCertificateDocument {
  language: CertificateLanguage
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

/**
 * The client portal has no certificates feed yet: an issued certificate reaches
 * the client only once the backend exists. Until then this returns nothing, so a
 * client never sees another client's records or demo rows presented as theirs.
 * Replace the body with the real request when the endpoint lands.
 *
 * PREVIEW ONLY: while USE_CLIENT_CERTIFICATES_PREVIEW is true (see
 * clientCertificatesPreviewMock.ts) it returns hardcoded demo rows instead, so the
 * client screens can be reviewed. Set that flag to false to get the empty feed back.
 */
async function loadCertificatesSource(): Promise<ClientCertificateItem[]> {
  if (USE_CLIENT_CERTIFICATES_PREVIEW) return buildPreviewClientCertificates()
  return []
}

/** Certificates of the signed-in Audit Client only; drafts never reach the client. */
export async function listClientCertificates(): Promise<ClientCertificateItem[]> {
  const items = await loadCertificatesSource()
  const visible = clientVisibleCertificates(items)
  // Preview rows already belong to the demo client, so they are shown as they are.
  if (USE_CLIENT_CERTIFICATES_PREVIEW) return visible
  return scopeCertificatesToClient(visible, getAuthSession()?.organization)
}

/** One certificate the signed-in client owns, with the document it can open.
 *  Null for anything not in the client's own list: another client's record or a draft. */
export async function getClientCertificate(certificateId: string): Promise<ClientCertificate | null> {
  const item = findClientCertificate(await listClientCertificates(), certificateId)
  if (!item) return null
  return { item, document: await loadCertificateDocument(item) }
}

async function loadCertificateDocument(item: ClientCertificateItem): Promise<ClientCertificateDocument | null> {
  if (USE_CLIENT_CERTIFICATES_PREVIEW) return buildPreviewClientCertificateDocument(item)
  // No issued-document endpoint yet: the page shows the certificate's details and says so.
  return null
}
