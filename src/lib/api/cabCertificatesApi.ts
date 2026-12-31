import { ApiError } from '@/lib/api/client'
import { authorizedRequest, everyItem } from '@/lib/api/authorizedClient'

export type CertificateStatus = 'DRAFT' | 'ISSUED' | 'SUSPENDED' | 'WITHDRAWN'

export interface CertificateRegisterItem {
  id: string
  certificateNumber: string
  clientId: string
  clientName: string
  standard: string
  scope: string
  status: CertificateStatus
  /** ISO 3166-1 alpha-2 code, matched against getCountryOptions(). */
  countryCode: string
  issuedAt: string
  /** Empty until the certificate is issued. */
  validUntil: string | null
}

/* ── Prepare certificate ──────────────────────────────────────────────── */

/** Languages a certificate document can be issued in. */
export type CertificateLanguage = 'en' | 'ar'

/** A text the API returns once per certificate language. */
export type LocalizedText = Record<CertificateLanguage, string>

export interface CertificateSite {
  id: string
  name: string
  address: string
  scope: string
}

export interface CertificateOption {
  id: string
  name: string
}

/** An accreditation / scheme mark printed in the certificate footer. */
export interface CertificateMark extends CertificateOption {
  imageUrl: string
}

export interface CertificateSignatory extends CertificateOption {
  /** Role printed under the signature line, e.g. "Certification Manager". */
  title: LocalizedText
  signatureUrl: string
  /** Typed digital signature (issued certificates only). */
  signatureText?: string
}

/** The certifying body's details printed on the certificate (from the CAB profile). */
export interface CertificateIssuer {
  /** Short brand name used inside sentences, e.g. "CASCO". */
  shortName: string
  name: LocalizedText
  logoUrl: string
  /** Large faint mark drawn behind the certificate text. */
  watermarkUrl: string
  tagline: string
  addressLines: LocalizedText[]
  website: string
  email: string
  phone: string
  workingHours: LocalizedText
  formCode: string
  version: string
  accreditation: {
    name: LocalizedText
    address: LocalizedText
  }
}

export interface CertificatePreparation {
  certificateId: string
  certificateNumber: string
  revisionNumber?: number
  iafCodeLine?: string
  status: CertificateStatus
  standard: {
    /** Standard with its edition, e.g. "ISO 9001:2015". */
    code: string
    /** Management-system name used in sentences, e.g. "Quality Management System". */
    systemNames: LocalizedText
  }
  application: {
    number: string
    clientNumber: string
    legalName: string
    /** ISO 3166-1 alpha-2 code, matched against getCountryOptions(). */
    countryCode: string
    primaryContact: string
    email: string
  }
  decision: {
    number: string
    /** ISO date (YYYY-MM-DD). */
    date: string
    outcome: 'GRANTED'
    approvedScope: string
    approvedScopeDescription: string
    sites: CertificateSite[]
  }
  /** Client-facing text printed on the certificate, in each certificate language. */
  content: {
    tradeName: LocalizedText
    clientName: LocalizedText
    clientAddress: LocalizedText
    scope: LocalizedText
    clientLogoUrl: string | null
  }
  issuer: CertificateIssuer
  /** Values the form opens with — ISO dates (YYYY-MM-DD). */
  defaults: {
    issueDate: string
    effectiveDate: string
    expiryDate: string
    templateId: string
    language: CertificateLanguage
    signatoryId: string
    includeQrCode: boolean
    markIds: string[]
  }
  options: {
    templates: CertificateOption[]
    signatories: CertificateSignatory[]
    /** Marks the CAB is authorised to apply (configured in the CAB setup). */
    marks: CertificateMark[]
  }
}

export interface IssueCertificatePayload {
  issueDate: string
  effectiveDate: string
  expiryDate: string
  templateId: string
  language: CertificateLanguage
  signatoryId: string
  markIds: string[]
  includeQrCode: boolean
  /** Edits of what the certificate prints; what is left out keeps the stored CAB / client value. */
  issuer?: Omit<CertificateIssuer, 'shortName' | 'logoUrl' | 'watermarkUrl'>
  content?: Omit<CertificatePreparation['content'], 'clientLogoUrl'>
  /** The management-system name, and the edition in the standard's name; the standard itself stays. */
  standard?: { systemNames: LocalizedText; code: string }
  signatoryName?: string
  signatoryTitle?: LocalizedText
  /** The digital signature the signatory types; printed in script lettering. */
  signatorySignature?: string
}

const BASE = '/cab/certificates'

export function listCabCertificates(): Promise<CertificateRegisterItem[]> {
  return everyItem<CertificateRegisterItem>(BASE)
}

/** An application whose decision is a recorded GRANT, i.e. one a certificate can be prepared for. */
export interface GrantableApplication {
  decisionId: string
  /** Set when the decision is the one of a special audit. */
  auditPlanNumber: string | null
  decisionNumber: string
  decisionDate: string | null
  applicationId: string
  applicationNumber: string
  clientId: string
  clientName: string
  standard: string
  scope: string
  /** The certificate already prepared for this application, if any. */
  certificate: { id: string; status: CertificateStatus; certificateNumber: string } | null
}

export function listGrantableApplications(): Promise<GrantableApplication[]> {
  return authorizedRequest<GrantableApplication[]>(`${BASE}/grantable`)
}

/** Creates the draft certificate of a GRANT application (or returns the one that exists). */
export function prepareCertificate(applicationId: string, decisionId?: string): Promise<CertificateRegisterItem> {
  return authorizedRequest<CertificateRegisterItem>(BASE, { method: 'POST', body: JSON.stringify({ applicationId, ...(decisionId ? { decisionId } : {}) }) })
}

/** Returns null when the certificate does not exist (or is not visible to this CAB). */
export async function getCertificatePreparation(certificateId: string): Promise<CertificatePreparation | null> {
  try {
    return await authorizedRequest<CertificatePreparation>(`${BASE}/${encodeURIComponent(certificateId)}/preparation`)
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) return null
    throw e
  }
}

/** Issues a prepared certificate. Only drafts can be issued; rejects otherwise. */
export async function issueCertificate(certificateId: string, payload: IssueCertificatePayload): Promise<void> {
  await authorizedRequest(`${BASE}/${encodeURIComponent(certificateId)}/issue`, { method: 'POST', body: JSON.stringify(payload) })
}
