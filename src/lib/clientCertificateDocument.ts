import type { CertificatePreviewData } from '@/components/dashboard/cab/certificate/CertificatePreview'
import type { ClientCertificateDocument } from '@/lib/api/clientCertificatesApi'
import type { LocalizedText } from '@/lib/api/cabCertificatesApi'
import { getSurveillanceDates, parseIsoDate } from '@/lib/certificatePreparationForm'

/** Parses an ISO day, falling back to the next value when it is missing or unreadable. */
function isoDay(value: string, fallback?: Date): Date {
  const date = parseIsoDate(value)
  if (!Number.isNaN(date.getTime())) return date
  return fallback ?? new Date()
}

/**
 * The client's copy of the certificate, ready for the same document component the CAB
 * previews before issuing. Text follows the certificate's own language, not the UI language,
 * unless another one was picked for the PDF.
 */
export function certificatePreviewData(
  document: ClientCertificateDocument,
  language: 'en' | 'ar' = document.language,
): CertificatePreviewData {
  const inLanguage = (text: LocalizedText) => text[language] || text[document.language] || text.en

  // An unreadable date falls back to the issue day, so the certificate never prints a blank cycle.
  const issueDate = isoDay(document.issueDate)
  const effectiveDate = isoDay(document.effectiveDate, issueDate)
  const validUntil = isoDay(document.expiryDate, effectiveDate)

  return {
    language,
    templateId: document.templateId,
    revisionNumber: document.revisionNumber,
    iafCodeLine: document.iafCodeLine,
    siteOfficeLine: document.siteOfficeLine,
    issuer: {
      shortName: document.issuer.shortName,
      name: inLanguage(document.issuer.name),
      logoUrl: document.issuer.logoUrl,
      watermarkUrl: document.issuer.watermarkUrl,
      tagline: document.issuer.tagline,
      addressLines: document.issuer.addressLines.map(inLanguage),
      website: document.issuer.website,
      email: document.issuer.email,
      phone: document.issuer.phone,
      workingHours: inLanguage(document.issuer.workingHours),
      formCode: document.issuer.formCode,
      version: document.issuer.version,
      accreditationName: inLanguage(document.issuer.accreditation.name),
      accreditationAddress: inLanguage(document.issuer.accreditation.address),
    },
    client: {
      tradeName: inLanguage(document.content.tradeName),
      name: inLanguage(document.content.clientName),
      address: inLanguage(document.content.clientAddress),
      logoUrl: document.content.clientLogoUrl,
    },
    standardCode: document.standard.code,
    systemName: inLanguage(document.standard.systemName),
    scope: inLanguage(document.content.scope),
    certificateNumber: document.certificateNumber,
    issueDate,
    initialCertificationDate: effectiveDate,
    validUntil,
    surveillanceDates: getSurveillanceDates(effectiveDate),
    includeQrCode: document.includeQrCode,
    signatory: {
      name: document.signatory?.name ?? '',
      title: document.signatory ? inLanguage(document.signatory.title) : '',
      signatureUrl: document.signatory?.signatureUrl ?? null,
      signatureText: document.signatory?.signatureText || undefined,
    },
    marks: document.marks,
  }
}
