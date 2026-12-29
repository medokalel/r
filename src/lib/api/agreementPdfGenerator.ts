import { authorizedRequest } from '@/lib/api/authorizedClient'
import type { CertificationAgreement } from '@/lib/api/cabCertificationAgreementsApi'
import { isAuditClientSession } from '@/lib/authStorage'

function base64ToBlob(base64: string): Blob {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
  return new Blob([bytes], { type: 'application/pdf' })
}

/**
 * Downloads the agreement as an A4 PDF in English or Arabic. The server renders the branded
 * template (real selectable text) and seals it with PAdES once both parties have signed.
 */
export function downloadAgreementPdf(agreement: CertificationAgreement, lang: 'en' | 'ar'): Promise<void> {
  const base = isAuditClientSession() ? '/client' : '/cab'
  return downloadPdf(
    `${base}/certification-agreements/${encodeURIComponent(agreement.id)}/pdf?lang=${lang}`,
    `${agreement.reference.replace(/\s+/g, '-')}-${lang}.pdf`,
  )
}

/** Downloads the audit report of a plan as a PDF in the design of the agreement. The client gets the issued one only. */
export function downloadAuditReportPdf(plan: { id: string; planNumber: string }, lang: 'en' | 'ar'): Promise<void> {
  const base = isAuditClientSession() ? '/audit-plans' : '/cab/audit-plans'
  return downloadPdf(`${base}/${encodeURIComponent(plan.id)}/report-pdf?lang=${lang}`, `${plan.planNumber}-report-${lang}.pdf`)
}

/** Downloads an invoice, or the credit note or receipt of it with the number `entry`. */
export function downloadInvoicePdf(invoice: { id: string; number: string | null }, lang: 'en' | 'ar', entry?: string): Promise<void> {
  const base = isAuditClientSession() ? '/billing/invoices' : '/cab/invoices'
  const query = new URLSearchParams({ lang, ...(entry ? { [entry.startsWith('RCT') ? 'receipt' : 'creditNote']: entry } : {}) })
  return downloadPdf(`${base}/${encodeURIComponent(invoice.id)}/pdf?${query}`, `${entry ?? invoice.number ?? 'draft-invoice'}-${lang}.pdf`)
}

/** The receipt of a subscription has the number of its invoice. */
export const subscriptionReceiptNumber = (invoiceNumber: string) => invoiceNumber.replace(/^[A-Z]+/, 'RCT')
/** Super Admin: iCASCO's invoice to a CAB for its subscription, or the receipt of its payment. */
export const downloadSubscriptionInvoicePdf = (invoice: { id: string; number: string }, lang: 'en' | 'ar', receipt: boolean) =>
  downloadPdf(`/super-admin/invoices/${encodeURIComponent(invoice.id)}/pdf?lang=${lang}&receipt=${receipt}`, `${receipt ? subscriptionReceiptNumber(invoice.number) : invoice.number}-${lang}.pdf`)

async function downloadPdf(path: string, filename: string): Promise<void> {
  const result = await authorizedRequest<{ pdfBase64: string }>(path)
  const url = URL.createObjectURL(base64ToBlob(result.pdfBase64))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
