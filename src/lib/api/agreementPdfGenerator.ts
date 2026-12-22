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
export async function downloadAgreementPdf(agreement: CertificationAgreement, lang: 'en' | 'ar'): Promise<void> {
  const base = isAuditClientSession() ? '/client' : '/cab'
  const result = await authorizedRequest<{ pdfBase64: string }>(
    `${base}/certification-agreements/${encodeURIComponent(agreement.id)}/pdf?lang=${lang}`,
  )
  const url = URL.createObjectURL(base64ToBlob(result.pdfBase64))
  const link = document.createElement('a')
  link.href = url
  link.download = `${agreement.reference.replace(/\s+/g, '-')}-${lang}.pdf`
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
