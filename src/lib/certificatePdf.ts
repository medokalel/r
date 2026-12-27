import { toJpeg } from 'html-to-image'
import { buildLandscapePdfBlob, dataUrlToBytes } from '@/lib/tableTools'

// An image that cannot be fetched is left blank rather than failing the whole download.
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='

/** Renders `node` (the certificate, laid out at its design width) to a one-page A4 portrait PDF and saves it. */
export async function downloadCertificatePdf(node: HTMLElement, filename: string): Promise<void> {
  await document.fonts?.ready
  const width = node.offsetWidth
  const height = node.offsetHeight
  const paper = node.querySelector<HTMLElement>('[data-certificate-paper]')
  const backgroundColor =
    (paper && window.getComputedStyle(paper).backgroundColor) || '#ffffff'
  // ponytail: the page is one JPEG (not selectable text); real vector text needs a server-side PDF renderer
  const jpeg = await toJpeg(node, { quality: 0.95, pixelRatio: 1, width, height, backgroundColor, cacheBust: true, imagePlaceholder: BLANK, style: { position: 'static', left: '0', top: '0' } })
  const blob = buildLandscapePdfBlob([dataUrlToBytes(jpeg)], width, height, [595.28, 841.89])
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename.endsWith('.pdf') ? filename : `${filename}.pdf`
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 2000)
}
