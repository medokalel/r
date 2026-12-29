import type { Approval } from '@/lib/api/memberApi'
import { inPlan } from '@/lib/subscription/store'
import { authorizedRequest } from '@/lib/api/authorizedClient'
import { DEFAULT_AGREEMENT_SECTIONS, type AgreementSection } from '@/lib/api/cabAgreementTermsApi'
import { listApplications } from '@/lib/api/certificationApplicationApi'
import { uploadOnboardingAsset } from '@/lib/api/uploadsApi'
import { resolvePublicAssetUrl } from '@/lib/publicAssetUrl'

export type CertificationAgreementStatus =
  | 'draft'
  | 'sent'
  | 'client_signed'
  | 'active'
  | 'superseded'
  | 'terminated'

export type CertificationAgreementKind = 'original' | 'amendment'

export type AgreementEventType =
  | 'GENERATED'
  | 'UPDATED'
  | 'SENT'
  | 'REMINDED'
  | 'OPENED'
  | 'VIEWED'
  | 'CLIENT_OPENED'
  | 'OTP_SENT'
  | 'CODE_SENT'
  | 'SIGNATURE_CODE_SENT'
  | 'CLIENT_SIGNED'
  | 'CLIENT_SIGNATURE_RECORDED'
  | 'COUNTERSIGNED'
  | 'SUPERSEDED'
  | 'TERMINATED'
  | 'AMENDMENT_CREATED'

export type AgreementEventActor = 'cab' | 'client' | 'system'

export interface AgreementEvent {
  id: string
  type: AgreementEventType
  actor: AgreementEventActor
  actorName?: string
  ipAddress?: string
  /** ISO timestamp. */
  at: string
  reason?: string
  document?: { path: string; name: string }
}

export interface AgreementVersionRef {
  id: string
  reference: string
}

export interface AgreementSignRecord {
  signerName: string
  signerTitle: string
  signedAt: string
  fingerprint: string
  method?: 'draw' | 'type' | 'upload'
  signatureDataUrl?: string
  typedSignature?: string
  otpVerified?: boolean
  ipAddress?: string
  device?: string
  /** Set when the CAB recorded a client signature collected outside the portal. */
  manual?: { reason: string; documentPath: string; documentName: string; recordedBy: string }
}

/** What a signer sends: their details, the signature, consent, the emailed code and the text they saw. */
export interface SignaturePayload {
  signerName: string
  signerTitle: string
  signature: { method: 'draw' | 'type' | 'upload'; dataUrl?: string; typedText?: string }
  consent: true
  code: string
  fingerprint: string
}

export interface SigningCodeInfo {
  /** Masked email the code was sent to. */
  sentTo: string
  expiresInMinutes: number
  maxAttempts: number
}

export interface CertificationAgreementValues {
  agreementNumber: string
  agreementVersion: string
  agreementDate: string
  cabLegalNameEn: string
  cabLegalNameAr: string
  clientLegalNameEn: string
  clientLegalNameAr: string
  clientCrNumber: string
  clientCityEn: string
  clientCityAr: string
  standards: string[]
  scopeEn: string
  scopeAr: string
  sitesCount: number
  totalFeeEn: string
  totalFeeAr: string
  signatoryEn: string
  signatoryAr: string
  offerRef: string
  // Added later: agreements created before these existed don't have them.
  cabName?: string
  /** Name printed on the agreement (the CAB's own name); absent on agreements made before it existed. */
  cabDisplayName?: string
  cabRegistrationNumber?: string
  cabAddress?: string
  accreditationBody?: string
  clientTradeName?: string
  clientAddress?: string
  currency?: string
  paymentTerms?: string
  certificationCycleYears?: number
  offerNumber?: string
  applicationNumber?: string
}

export interface CertificationAgreement {
  id: string
  clientId?: string
  applicationId?: string
  reference: string
  version: number
  /** SHA-256 of the exact text and values a signature covers. */
  fingerprint: string
  status: CertificationAgreementStatus
  kind: CertificationAgreementKind
  lastChange: string
  /** The certification manager's answer about this draft as it is now. */
  approval?: Approval | null
  values: CertificationAgreementValues
  sections: AgreementSection[]
  clientSignature?: AgreementSignRecord
  cabSignature?: AgreementSignRecord
  /** ISO timestamp of the first send to the client. */
  sentAt?: string
  reminderCount: number
  /** ISO timestamp of the latest reminder. */
  lastReminderAt?: string
  /** Set on an amendment: the version it replaces once both parties sign. */
  amendmentOf?: AgreementVersionRef & { reason: string }
  /** Set on a replaced version: the version that superseded it. */
  supersededBy?: AgreementVersionRef
  terminatedAt?: string
  terminationReason?: string
  terminatedBy?: string
  events: AgreementEvent[]
}

// --- Backend (/cab/certification-agreements) ---

interface SignatureDto extends Omit<AgreementSignRecord, 'signedAt'> {
  signedAt: string
}

interface CertificationAgreementDto extends Omit<CertificationAgreement, 'lastChange' | 'clientSignature' | 'cabSignature'> {
  lastChange: string
  clientSignature?: SignatureDto
  cabSignature?: SignatureDto
  auditTrail?: AgreementEvent[]
  auditLogs?: AgreementEvent[]
  history?: AgreementEvent[]
}

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })

const formatDateTime = (iso: string) =>
  `${formatDate(iso)} · ${new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`

function normalizeStatus(status: string): CertificationAgreementStatus {
  const normalized = status?.toLowerCase?.() ?? 'draft'
  if (normalized === 'signed_by_client') return 'client_signed'
  return normalized as CertificationAgreementStatus
}

function buildFallbackEvents(dto: CertificationAgreementDto): AgreementEvent[] {
  const events: AgreementEvent[] = []
  if (dto.lastChange || dto.values?.agreementDate) {
    events.push({
      id: `${dto.id}-generated`,
      type: 'GENERATED',
      actor: 'cab',
      at: dto.lastChange || dto.values.agreementDate,
    })
  }
  if (dto.sentAt) {
    events.push({
      id: `${dto.id}-sent`,
      type: 'SENT',
      actor: 'cab',
      at: dto.sentAt,
    })
  }
  if (dto.lastReminderAt) {
    events.push({
      id: `${dto.id}-reminded`,
      type: 'REMINDED',
      actor: 'cab',
      at: dto.lastReminderAt,
    })
  }
  if (dto.clientSignature?.manual) {
    const { manual, signedAt } = dto.clientSignature
    events.push({
      id: `${dto.id}-client-signature-recorded`,
      type: 'CLIENT_SIGNATURE_RECORDED',
      actor: 'cab',
      actorName: manual.recordedBy,
      at: signedAt,
      reason: manual.reason,
      document: { path: manual.documentPath, name: manual.documentName },
    })
  } else if (dto.clientSignature?.signedAt) {
    events.push({
      id: `${dto.id}-client-signed`,
      type: 'CLIENT_SIGNED',
      actor: 'client',
      actorName: dto.clientSignature.signerName,
      at: dto.clientSignature.signedAt,
    })
  }
  if (dto.cabSignature?.signedAt) {
    events.push({
      id: `${dto.id}-countersigned`,
      type: 'COUNTERSIGNED',
      actor: 'cab',
      actorName: dto.cabSignature.signerName,
      at: dto.cabSignature.signedAt,
    })
  }
  if (dto.terminatedAt) {
    events.push({
      id: `${dto.id}-terminated`,
      type: 'TERMINATED',
      actor: 'cab',
      actorName: dto.terminatedBy,
      at: dto.terminatedAt,
      reason: dto.terminationReason,
    })
  }
  return events
}

const AGREEMENT_SEGMENT_STANDARDS: Record<string, string> = {
  QMS: 'ISO 9001',
  EMS: 'ISO 14001',
  OHSMS: 'ISO 45001',
  FSMS: 'ISO 22000',
  ISMS: 'ISO/IEC 27001',
  ENMS: 'ISO 50001',
  BCMS: 'ISO 22301',
  MDQMS: 'ISO 13485',
}

function deriveAgreementStandards(dto: CertificationAgreementDto): string[] {
  const existing = Array.isArray(dto.values?.standards)
    ? dto.values.standards.map((s) => s?.trim()).filter((s): s is string => Boolean(s && s !== '—'))
    : []
  if (existing.length > 0) return existing

  const sources = [
    dto.values?.applicationNumber,
    dto.values?.offerNumber,
    dto.values?.offerRef,
    dto.values?.agreementNumber,
    dto.reference,
  ]
  const matched: string[] = []
  for (const src of sources) {
    if (!src) continue
    for (const seg of src.toUpperCase().split(/[-_\s/]+/)) {
      const std = AGREEMENT_SEGMENT_STANDARDS[seg]
      if (std && !matched.includes(std)) matched.push(std)
    }
  }
  if (matched.length > 0) return matched

  const scopeText = `${dto.values?.scopeEn ?? ''} ${dto.values?.scopeAr ?? ''}`
  const isoMatches = [...scopeText.matchAll(/\bISO(?:\/IEC)?\s*\d{4,5}(?::\d{4})?\b/gi)]
  return [...new Set(isoMatches.map((m) => m[0].toUpperCase().replace(/\s+/g, ' ')))]
}

function fromDto(dto: CertificationAgreementDto): CertificationAgreement {
  const signature = (record?: SignatureDto): AgreementSignRecord | undefined =>
    record
      ? {
          ...record,
          // A manually recorded signature uploaded as an image is shown like any other signature.
          signatureDataUrl:
            record.signatureDataUrl ??
            (/\.(png|jpe?g|webp)(\?|$)/i.test(record.manual?.documentPath ?? '') ? resolvePublicAssetUrl(record.manual?.documentPath) : undefined),
          signedAt: formatDateTime(record.signedAt),
        }
      : undefined
  const rawEvents = dto.events ?? dto.auditTrail ?? dto.auditLogs ?? dto.history
  const events = Array.isArray(rawEvents) && rawEvents.length > 0 ? rawEvents : buildFallbackEvents(dto)
  return {
    ...dto,
    status: normalizeStatus(dto.status),
    values: {
      ...dto.values,
      standards: deriveAgreementStandards(dto),
    },
    sections: Array.isArray(dto.sections) ? dto.sections : [],
    events,
    lastChange: formatDate(dto.lastChange),
    clientSignature: signature(dto.clientSignature),
    cabSignature: signature(dto.cabSignature),
  }
}

const agreementPath = (id: string) => `/cab/certification-agreements/${encodeURIComponent(id)}`
const post = (body?: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body ?? {}) })

async function request(path: string, init?: RequestInit): Promise<CertificationAgreement> {
  return fromDto(await authorizedRequest<CertificationAgreementDto>(path, init))
}

export async function listCertificationAgreements(): Promise<CertificationAgreement[]> {
  if (!inPlan('AGREEMENTS')) return []
  const items = await authorizedRequest<CertificationAgreementDto[]>('/cab/certification-agreements')
  return items.map(fromDto)
}

export function getCertificationAgreementById(id: string): Promise<CertificationAgreement> {
  return request(agreementPath(id))
}

/**
 * Drafts an agreement for one certification application. The backend numbers it, fills the client's
 * details from its own records and snapshots the CAB's saved terms (or these default sections).
 */
export function generateCertificationAgreement(applicationId: string): Promise<CertificationAgreement> {
  return request('/cab/certification-agreements', post({ applicationId, sections: DEFAULT_AGREEMENT_SECTIONS }))
}

/** Draft only: edits the client, offer and scope values. */
export function updateCertificationAgreementValues(
  id: string,
  values: Partial<CertificationAgreementValues>,
): Promise<CertificationAgreement> {
  return request(agreementPath(id), { method: 'PATCH', body: JSON.stringify({ values }) })
}

/** Draft only: re-snapshots the CAB's current agreement terms and starts a new agreement version. */
export function refreshAgreementTerms(id: string): Promise<CertificationAgreement> {
  return request(`${agreementPath(id)}/use-latest-terms`, post({ sections: DEFAULT_AGREEMENT_SECTIONS }))
}

// --- Audit client side (/client/certification-agreements): only agreements sent to the signed-in client ---

const clientPath = '/client/certification-agreements'

export async function listClientAgreements(): Promise<CertificationAgreement[]> {
  const items = await authorizedRequest<CertificationAgreementDto[]>(clientPath)
  const mapped = items.map(fromDto)
  if (mapped.every((item) => item.values.standards.length > 0)) return mapped

  const applications = await listApplications().catch(() => [])
  const fallbackStandards = [
    ...new Set(
      applications.flatMap((app) =>
        (app.certificates ?? [])
          .map((c) => c.certificateName || c.certificateCode || '')
          .filter(Boolean),
      ),
    ),
  ]

  return mapped.map((item) => {
    if (item.values.standards.length > 0) return item
    const appMatch = applications.find(
      (app) => app.orderNumber && app.orderNumber === item.values.applicationNumber,
    )
    const appStds = (appMatch?.certificates ?? [])
      .map((c) => c.certificateName || c.certificateCode || '')
      .filter(Boolean)
    const resolved = appStds.length > 0 ? appStds : fallbackStandards
    return resolved.length > 0
      ? { ...item, values: { ...item.values, standards: resolved } }
      : item
  })
}

export const getClientAgreement = (id: string) => request(`${clientPath}/${encodeURIComponent(id)}`)

/** Emails the signed-in client user a 6-digit code to sign with. */
export const requestClientSigningCode = (id: string) =>
  authorizedRequest<SigningCodeInfo>(`${clientPath}/${encodeURIComponent(id)}/signing-code`, post())

/** The signed-in client user signs with the emailed code; the CAB countersigns next. */
export const signClientAgreement = (id: string, payload: SignaturePayload) =>
  request(`${clientPath}/${encodeURIComponent(id)}/sign`, post(payload))

export const sendCertificationAgreement = (id: string) => request(`${agreementPath(id)}/send`, post())
export const answerCertificationAgreement = (id: string, approved: boolean, note: string) => request(`${agreementPath(id)}/approval`, post({ approved, note: note.trim() || null }))
export const remindCertificationAgreement = (id: string) => request(`${agreementPath(id)}/remind`, post())
/** A signature collected outside the client's portal: the reason and the signed original are mandatory. */
export async function recordClientSignature(id: string, reason: string, file: File): Promise<CertificationAgreement> {
  const { filePath, fileName } = await uploadOnboardingAsset(file)
  return request(`${agreementPath(id)}/client-signature`, post({ reason, documentPath: filePath, documentName: fileName }))
}
/** Emails the signed-in CAB user a 6-digit code to countersign with. */
export const requestCabSigningCode = (id: string) =>
  authorizedRequest<SigningCodeInfo>(`${agreementPath(id)}/signing-code`, post())

export const countersignCertificationAgreement = (id: string, payload: SignaturePayload) =>
  request(`${agreementPath(id)}/countersign`, post(payload))
export const terminateCertificationAgreement = (id: string, reason: string) =>
  request(`${agreementPath(id)}/terminate`, post({ reason }))

/** What a new agreement for this application would contain (nothing is saved): the backend's own values. */
export function fetchAgreementPreviewValues(applicationId: string): Promise<CertificationAgreementValues> {
  return authorizedRequest<CertificationAgreementValues>(
    `/cab/certification-agreements/preview?applicationId=${encodeURIComponent(applicationId)}`,
  )
}

/**
 * Replaces the {{tokens}} of a clause with the values of the agreement.
 * `markMissing` shows "[not provided]" where the client has no value, instead of leaving a gap.
 */
export function renderAgreementClauseText(
  text: string | undefined,
  values: CertificationAgreementValues,
  markMissing = false,
): string {
  const safeText = text ?? ''
  const map: Record<string, string> = {
    '{{agreement_number}}': values.agreementNumber ?? '',
    '{{رقم_الاتفاقية}}': values.agreementNumber ?? '',
    '{{agreement_version}}': values.agreementVersion ?? '',
    '{{إصدار_الاتفاقية}}': values.agreementVersion ?? '',
    '{{agreement_date}}': values.agreementDate ?? '',
    '{{تاريخ_الاتفاقية}}': values.agreementDate ?? '',
    '{{cab_legal_name}}': values.cabLegalNameEn ?? '',
    '{{اسم_جهة_المنح}}': values.cabLegalNameAr ?? '',
    '{{client_legal_name}}': values.clientLegalNameEn ?? '',
    '{{اسم_العميل}}': values.clientLegalNameAr ?? '',
    '{{client_cr_number}}': values.clientCrNumber ?? '',
    '{{السجل_التجاري}}': values.clientCrNumber ?? '',
    '{{client_city}}': values.clientCityEn ?? '',
    '{{مدينة_العميل}}': values.clientCityAr ?? '',
    '{{standards}}': (values.standards ?? []).join(', '),
    '{{المواصفات_القياسية}}': (values.standards ?? []).join('، '),
    '{{certification_scope}}': values.scopeEn ?? '',
    '{{نطاق_الشهادة}}': values.scopeAr ?? '',
    '{{sites_count}}': String(values.sitesCount ?? 1),
    '{{عدد_المواقع}}': String(values.sitesCount ?? 1),
    '{{total_fee}}': values.totalFeeEn ?? '',
    '{{إجمالي_الرسوم}}': values.totalFeeAr ?? '',
    '{{client_signatory}}': values.signatoryEn ?? '',
    '{{المفوض_بالتوقيع}}': values.signatoryAr ?? '',
    '{{cab_name}}': values.cabName ?? '',
    '{{اسم_جهة_المنح_المختصر}}': values.cabName ?? '',
    '{{cab_registration_number}}': values.cabRegistrationNumber ?? '',
    '{{رقم_تسجيل_جهة_المنح}}': values.cabRegistrationNumber ?? '',
    '{{cab_address}}': values.cabAddress ?? '',
    '{{عنوان_جهة_المنح}}': values.cabAddress ?? '',
    '{{accreditation_body}}': values.accreditationBody ?? '',
    '{{جهة_الاعتماد}}': values.accreditationBody ?? '',
    '{{client_trade_name}}': values.clientTradeName ?? '',
    '{{الاسم_التجاري_للعميل}}': values.clientTradeName ?? '',
    '{{client_address}}': values.clientAddress ?? '',
    '{{عنوان_العميل}}': values.clientAddress ?? '',
    '{{currency}}': values.currency ?? '',
    '{{العملة}}': values.currency ?? '',
    '{{payment_terms}}': values.paymentTerms ?? '',
    '{{شروط_السداد}}': values.paymentTerms ?? '',
    '{{certification_cycle_years}}': values.certificationCycleYears != null ? String(values.certificationCycleYears) : '',
    '{{مدة_دورة_الشهادة}}': values.certificationCycleYears != null ? String(values.certificationCycleYears) : '',
    '{{offer_number}}': values.offerNumber ?? '',
    '{{رقم_العرض}}': values.offerNumber ?? '',
    '{{application_number}}': values.applicationNumber ?? '',
    '{{رقم_الطلب}}': values.applicationNumber ?? '',
  }
  return Object.entries(map).reduce((acc, [token, val]) => {
    const missing = /[؀-ۿ]/.test(token) ? '[غير متوفر]' : '[not provided]'
    return acc.split(token).join(markMissing && !val ? missing : val)
  }, safeText)
}
