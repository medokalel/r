/**
 * PREVIEW ONLY. Hardcoded demo certificates (not translated, not persisted, not from any API)
 * so the client certificate screens can be reviewed before the client feed exists.
 * To switch off: set USE_CLIENT_CERTIFICATES_PREVIEW to false. To remove: delete this file and
 * the import in clientCertificatesApi.ts.
 */
import type {
  CertificateIssuer,
  CertificateMark,
  CertificateSignatory,
  LocalizedText,
} from '@/lib/api/cabCertificatesApi'
import type { ClientCertificateDocument } from '@/lib/api/clientCertificatesApi'
import type { ClientCertificateItem, ClientCertificateStatus } from '@/lib/clientCertificates'

export const USE_CLIENT_CERTIFICATES_PREVIEW = false

/** Demo organization the preview rows belong to (the same one the findings preview uses). */
const CLIENT = { clientId: 'CL-0001', clientName: 'Al Noor Food Industries' }

/** The demo certificates are printed in English, so both language slots carry the same text. */
const text = (value: string): LocalizedText => ({ en: value, ar: value })

const ISSUER: CertificateIssuer = {
  shortName: 'CASCO',
  name: text('CASCO For Assessment Services Ltd.'),
  logoUrl: '/certificate/casco-logo.png',
  watermarkUrl: '/certificate/casco-watermark.png',
  tagline: 'SMALL CONFORMITY.. REAL IMPACT',
  addressLines: [
    text('Building No. 1, Chillout Lotus Maxim, Third Floor, Fifth Settlement, New Cairo, Egypt.'),
    text('61 Al Falki, Bab Al Louq, Abdeen, Cairo 11513, Egypt.'),
  ],
  website: 'www.casco.com.eg',
  email: 'info@casco.com.eg',
  phone: '+20 2 2390 2404',
  workingHours: text('Monday to Friday, from 9:00 AM to 6:00 PM.'),
  formCode: 'CASCO/F/50',
  version: '01/2026',
  accreditation: {
    name: text('The Egyptian Accreditation Council (EGAC)'),
    address: text('Riad Maadi Tower - Maadi Corniche, Maadi District, 11432 Cairo Egypt'),
  },
}

const SIGNATORY: CertificateSignatory = {
  id: 'sig-rahman',
  name: 'Dr. Ahmed Rahman',
  title: text('Certification Manager'),
  signatureUrl: '/certificate/signature.png',
}

const MARKS: CertificateMark[] = [
  { id: 'mark-iaf', name: 'IAF', imageUrl: '/certificate/iaf.png' },
  { id: 'mark-egac', name: 'EGAC', imageUrl: '/certificate/egac.png' },
]

const SYSTEM_NAMES: Record<string, string> = {
  'ISO 9001:2015': 'Quality Management System',
  'ISO 14001:2015': 'Environmental Management System',
  'ISO 22000:2018': 'Food Safety Management System',
  'ISO 45001:2018': 'Occupational Health and Safety Management System',
  'ISO 13485:2016': 'Medical Devices Quality Management System',
  'ISO 9001:2015, ISO 14001:2015': 'Quality and Environmental Management System',
}

/** id, number, standard, scope, status, issued, valid until, document published. */
type Row = [string, string, string, string, ClientCertificateStatus, string, string | null, boolean]

const ROWS: Row[] = [
  [
    '31',
    'CERT-0031',
    'ISO 9001:2015, ISO 14001:2015',
    'Manufacture and packing of chilled and frozen ready meals, including storage and distribution.',
    'ISSUED',
    '2025-06-02T09:20:00Z',
    '2028-06-01T00:00:00Z',
    true,
  ],
  [
    '29',
    'CERT-0029',
    'ISO 22000:2018',
    'Preparation, cooking and packing of ready meals for retail and food service customers.',
    'ISSUED',
    '2024-11-18T11:05:00Z',
    '2027-11-17T00:00:00Z',
    true,
  ],
  [
    '26',
    'CERT-0026',
    'ISO 45001:2018',
    'Occupational health and safety management for food production and warehousing.',
    'ISSUED',
    '2025-02-10T08:45:00Z',
    '2028-02-09T00:00:00Z',
    false,
  ],
  [
    '21',
    'CERT-0021',
    'ISO 22000:2018',
    'Food safety management for the Riyadh plant and the Jeddah warehouse.',
    'SUSPENDED',
    '2024-09-05T10:00:00Z',
    '2027-09-04T00:00:00Z',
    true,
  ],
  [
    '18',
    'CERT-0018',
    'ISO 9001:2015',
    'Manufacture of bakery products and distribution to retail outlets.',
    'WITHDRAWN',
    '2023-05-12T13:30:00Z',
    '2026-05-11T00:00:00Z',
    true,
  ],
  [
    '14',
    'CERT-0014',
    'ISO 14001:2015',
    'Cold storage and distribution of food products.',
    'SUPERSEDED',
    '2022-07-01T09:00:00Z',
    '2025-06-30T00:00:00Z',
    false,
  ],
  [
    '33',
    'CERT-0033',
    'ISO 13485:2016',
    'Distribution of medical consumables.',
    'DRAFT',
    '2026-12-01T09:00:00Z',
    null,
    false,
  ],
]

function toItem(row: Row): ClientCertificateItem {
  const [id, certificateNumber, standard, scope, status, issuedAt, validUntil] = row
  return { id, certificateNumber, ...CLIENT, standard, scope, status, countryCode: 'SA', issuedAt, validUntil }
}

/** `2025-04-14T16:12:00Z` → `2025-04-14`, the ISO day the certificate prints. */
function isoDay(value: string | null): string | null {
  if (!value) return null
  const day = value.slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null
}

export async function buildPreviewClientCertificates(): Promise<ClientCertificateItem[]> {
  return ROWS.map(toItem)
}

/** The document the client opens, or null when the demo certificate is not published yet. */
export async function buildPreviewClientCertificateDocument(
  item: ClientCertificateItem,
): Promise<ClientCertificateDocument | null> {
  const row = ROWS.find(([id]) => id === item.id)
  if (!row) return null
  const [, , standard, scope, , issuedAt, validUntil, published] = row
  if (!published) return null

  const issueDate = isoDay(issuedAt) ?? ''
  return {
    language: 'en',
    certificateNumber: item.certificateNumber,
    issuer: ISSUER,
    standard: {
      code: standard,
      systemName: text(SYSTEM_NAMES[standard] ?? 'Management System'),
    },
    content: {
      tradeName: text('Al Noor'),
      clientName: text(CLIENT.clientName),
      clientAddress: text('Industrial Area 2, Riyadh 12345, Saudi Arabia.'),
      scope: text(scope),
      clientLogoUrl: null,
    },
    issueDate,
    effectiveDate: issueDate,
    expiryDate: isoDay(validUntil) ?? issueDate,
    includeQrCode: true,
    signatory: SIGNATORY,
    marks: MARKS,
  }
}
