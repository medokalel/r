/**
 * PREVIEW ONLY. Demo certificates so the client portal screens can be reviewed before the
 * backend feed exists. The rows come from the CAB register mock, re-labelled to the demo
 * client; the document is built from the same preparation the CAB screen shows.
 *
 * Dev builds only: `USE_CLIENT_CERTIFICATES_PREVIEW` is true under `vite dev` and false in
 * a production build, so a shipped build never shows these rows as a client's certificates.
 * To remove: delete this file and its import in clientCertificatesApi.ts.
 */
import {
  getCertificatePreparation,
  listCabCertificates,
  type CertificatePreparation,
} from '@/lib/api/cabCertificatesApi'
import type { ClientCertificateDocument } from '@/lib/api/clientCertificatesApi'
import type { ClientCertificateItem } from '@/lib/clientCertificates'

export const USE_CLIENT_CERTIFICATES_PREVIEW = import.meta.env.DEV

/** Demo organization the preview rows belong to (the same one the findings preview uses). */
const PREVIEW_CLIENT = { clientId: 'CL-0001', clientName: 'Al Noor Food Industries' }

/** Issued records only, so the preview never shows a draft the client could not receive. */
export async function buildPreviewClientCertificates(): Promise<ClientCertificateItem[]> {
  const rows = await listCabCertificates()
  return rows
    .filter((row) => row.status !== 'DRAFT')
    .map((row) => ({ ...row, clientId: PREVIEW_CLIENT.clientId, clientName: PREVIEW_CLIENT.clientName }))
}

export async function buildPreviewClientCertificateDocument(
  item: ClientCertificateItem,
): Promise<ClientCertificateDocument | null> {
  const preparation = await getCertificatePreparation(item.id)
  return preparation ? documentFromPreparation(preparation, item) : null
}

/** `2025-04-14T16:12:00Z` → `2025-04-14`, the ISO day the certificate prints. */
function isoDay(value: string | null | undefined): string | null {
  if (!value) return null
  const day = value.slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null
}

function documentFromPreparation(
  preparation: CertificatePreparation,
  item: ClientCertificateItem,
): ClientCertificateDocument {
  const { defaults, options } = preparation
  const issueDate = isoDay(item.issuedAt) ?? defaults.issueDate
  return {
    language: defaults.language,
    certificateNumber: item.certificateNumber,
    issuer: preparation.issuer,
    standard: {
      code: preparation.standard.code,
      systemName: preparation.standard.systemNames,
    },
    // The register row is re-labelled to the demo client, so the printed name follows it.
    content: {
      ...preparation.content,
      tradeName: { en: item.clientName, ar: item.clientName },
      clientName: { en: item.clientName, ar: item.clientName },
    },
    issueDate,
    effectiveDate: issueDate,
    expiryDate: isoDay(item.validUntil) ?? defaults.expiryDate,
    includeQrCode: defaults.includeQrCode,
    signatory: options.signatories.find((option) => option.id === defaults.signatoryId) ?? null,
    marks: options.marks.filter((mark) => defaults.markIds.includes(mark.id)),
  }
}
