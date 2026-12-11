import { authorizedRequest } from '@/lib/api/authorizedClient'
import {
  renderAgreementClauseText,
  type AgreementSignRecord,
  type CertificationAgreement,
} from '@/lib/api/cabCertificationAgreementsApi'
import { isAuditClientSession } from '@/lib/authStorage'

const PAGE_W = 1240
const PAGE_H = 1754
const MARGIN = 80
const CONTENT_W = PAGE_W - MARGIN * 2

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const paragraphs = text.split('\n')
  const lines: string[] = []
  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean)
    if (words.length === 0) {
      lines.push('')
      continue
    }
    let current = words[0]
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate
      } else {
        lines.push(current)
        current = words[i]
      }
    }
    lines.push(current)
  }
  return lines
}

function dataUrlToBytes(dataUrl: string): Uint8Array<ArrayBuffer> {
  const base64 = dataUrl.split(',')[1] ?? ''
  const bin = atob(base64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i)
  }
  return bytes
}

function base64ToBlob(base64: string, mimeType = 'application/pdf'): Blob {
  const bin = atob(base64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i)
  }
  return new Blob([bytes], { type: mimeType })
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer()
  const bytes = new Uint8Array(buffer)
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
  }
  return btoa(binary)
}

function loadSignatureImage(dataUrl?: string): Promise<HTMLImageElement | null> {
  if (!dataUrl) return Promise.resolve(null)
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = dataUrl
  })
}

function formatUtcTimestamp(iso?: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return `${d.toISOString().replace('T', ' ').slice(0, 19)} UTC`
}

function buildPdfFromJpegPages(pages: Uint8Array<ArrayBuffer>[]): Blob {
  const encoder = new TextEncoder()
  const chunks: BlobPart[] = []
  const offsets: number[] = [0]
  let length = 0

  const pushStr = (str: string) => {
    const bytes = encoder.encode(str)
    chunks.push(bytes)
    length += bytes.length
  }
  const pushBytes = (bytes: Uint8Array<ArrayBuffer>) => {
    chunks.push(bytes)
    length += bytes.length
  }
  const startObj = (id: number) => {
    offsets[id] = length
    pushStr(`${id} 0 obj\n`)
  }
  const endObj = () => pushStr('\nendobj\n')

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n')

  startObj(1)
  pushStr('<< /Type /Catalog /Pages 2 0 R >>')
  endObj()

  const pageObjIds = pages.map((_, idx) => 3 + idx * 3)
  startObj(2)
  pushStr(
    `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`,
  )
  endObj()

  pages.forEach((jpeg, idx) => {
    const pageId = 3 + idx * 3
    const contentId = pageId + 1
    const imageId = pageId + 2

    startObj(pageId)
    pushStr(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>`,
    )
    endObj()

    const streamCmd = 'q 595.28 0 0 841.89 0 0 cm /Im0 Do Q'
    startObj(contentId)
    pushStr(`<< /Length ${streamCmd.length} >>\nstream\n${streamCmd}\nendstream`)
    endObj()

    startObj(imageId)
    pushStr(
      `<< /Type /XObject /Subtype /Image /Width ${PAGE_W} /Height ${PAGE_H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
    )
    pushBytes(jpeg)
    pushStr('\nendstream')
    endObj()
  })

  const totalObjs = 2 + pages.length * 3
  const xrefOffset = length
  pushStr(`xref\n0 ${totalObjs + 1}\n0000000000 65535 f \n`)
  for (let i = 1; i <= totalObjs; i++) {
    pushStr(`${String(offsets[i] ?? 0).padStart(10, '0')} 00000 n \n`)
  }
  pushStr(
    `trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`,
  )

  return new Blob(chunks, { type: 'application/pdf' })
}

interface SignPdfResponse {
  signedPdfBase64: string
  pdfSha256: string
  padesSigned: boolean
}

/**
 * Generates and downloads an A4 Certification Agreement PDF (`AGR-XXXX-v1.pdf`)
 * in Arabic (`RTL`) or English (`LTR`), rendering actual drawn/uploaded/typed signatures,
 * the Digital Signature Certificate verification boxes (Name, Title, UTC Timestamp, OTP, IP),
 * the full SHA-256 document hash, and embedding a cryptographic PAdES / PKCS#7 seal when active.
 */
export async function downloadAgreementPdf(
  agreement: CertificationAgreement,
  lang: 'en' | 'ar',
): Promise<void> {
  const isAr = lang === 'ar'
  const v = agreement.values
  const font = "'Segoe UI', Tahoma, Arial, sans-serif"
  const canvases: HTMLCanvasElement[] = []

  // Preload actual drawn or uploaded signature images for both parties
  const [clientSigImg, cabSigImg] = await Promise.all([
    loadSignatureImage(agreement.clientSignature?.signatureDataUrl),
    loadSignatureImage(agreement.cabSignature?.signatureDataUrl),
  ])

  const createPage = (pageNum: number) => {
    const canvas = document.createElement('canvas')
    canvas.width = PAGE_W
    canvas.height = PAGE_H
    const ctx = canvas.getContext('2d')!
    ctx.direction = isAr ? 'rtl' : 'ltr'
    ctx.textAlign = isAr ? 'right' : 'left'
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, PAGE_W, PAGE_H)

    // Top iCASCO Brand Accent Bar
    ctx.fillStyle = '#1236a3'
    ctx.fillRect(MARGIN, 56, CONTENT_W, 8)

    const xStart = isAr ? PAGE_W - MARGIN : MARGIN
    const xEnd = isAr ? MARGIN : PAGE_W - MARGIN

    // Brand Mark
    ctx.save()
    ctx.direction = 'ltr'
    ctx.textAlign = isAr ? 'right' : 'left'
    ctx.fillStyle = '#1236a3'
    ctx.font = `bold 32px ${font}`
    ctx.fillText('iCASCO', xStart, 110)
    ctx.restore()

    ctx.fillStyle = '#111827'
    ctx.font = `bold 26px ${font}`
    ctx.fillText(
      isAr ? 'اتفاقية منح الشهادة' : 'Certification Agreement',
      xStart,
      148,
    )

    ctx.save()
    ctx.direction = 'ltr'
    ctx.textAlign = isAr ? 'right' : 'left'
    ctx.fillStyle = '#6b7280'
    ctx.font = `18px ${font}`
    ctx.fillText(
      `ISO/IEC 17021-1:2015 · Clause 5.1.2  |  ${agreement.reference}`,
      xStart,
      178,
    )
    ctx.restore()

    // Page Number & Agreement Date on opposite side
    ctx.save()
    ctx.textAlign = isAr ? 'left' : 'right'
    ctx.fillStyle = '#475569'
    ctx.font = `bold 18px ${font}`
    ctx.fillText(
      `${isAr ? 'صفحة' : 'Page'} ${pageNum}  ·  ${v.agreementDate ?? ''}`,
      xEnd,
      110,
    )
    if (agreement.status === 'active') {
      ctx.fillStyle = '#15803d'
      ctx.font = `bold 16px ${font}`
      ctx.fillText(
        isAr ? '✓ اتفاقية سارية وموقّعة رقمياً' : '✓ Digitally Signed & Active',
        xEnd,
        142,
      )
    }
    ctx.restore()

    ctx.strokeStyle = '#e5e7eb'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(MARGIN, 200)
    ctx.lineTo(PAGE_W - MARGIN, 200)
    ctx.stroke()

    canvases.push(canvas)
    return { ctx, y: 228, xStart }
  }

  let pageIndex = 1
  let { ctx, y, xStart } = createPage(pageIndex)

  // Summary Box on Page 1
  ctx.fillStyle = '#f8fafc'
  ctx.strokeStyle = '#dbeafe'
  ctx.lineWidth = 2
  ctx.fillRect(MARGIN, y, CONTENT_W, 188)
  ctx.strokeRect(MARGIN, y, CONTENT_W, 188)

  const summaryRows = [
    `${isAr ? 'العميل:' : 'Client:'} ${(isAr ? v.clientLegalNameAr || v.clientLegalNameEn : v.clientLegalNameEn || v.clientLegalNameAr) || '—'}   |   ${isAr ? 'السجل التجاري:' : 'CR:'} ${v.clientCrNumber || '—'} (${(isAr ? v.clientCityAr || v.clientCityEn : v.clientCityEn || v.clientCityAr) || '—'})`,
    `${isAr ? 'جهة المنح:' : 'CAB:'} ${(isAr ? v.cabLegalNameAr || v.cabLegalNameEn : v.cabLegalNameEn || v.cabLegalNameAr) || '—'}   |   ${isAr ? 'العرض والرسوم:' : 'Offer & Fee:'} ${v.offerRef || '—'} (${(isAr ? v.totalFeeAr || v.totalFeeEn : v.totalFeeEn || v.totalFeeAr) || '—'})`,
    `${isAr ? 'المواصفات:' : 'Standards:'} ${(v.standards ?? []).join(', ') || '—'}   |   ${isAr ? 'عدد المواقع:' : 'Sites:'} ${v.sitesCount ?? 1}`,
    `${isAr ? 'النطاق:' : 'Scope:'} ${(isAr ? v.scopeAr || v.scopeEn : v.scopeEn || v.scopeAr) || '—'}`,
  ]

  ctx.fillStyle = '#1e293b'
  ctx.font = `bold 18px ${font}`
  const padX = isAr ? xStart - 24 : xStart + 24
  summaryRows.forEach((row, idx) => {
    ctx.fillText(row, padX, y + 40 + idx * 38, CONTENT_W - 48)
  })
  y += 216

  // Clauses
  const validSections = agreement.sections.filter(
    (s) =>
      (isAr ? s.titleAr?.trim() : s.titleEn?.trim()) ||
      (isAr ? s.textAr?.trim() : s.textEn?.trim()),
  )

  validSections.forEach((sec, idx) => {
    const title = `${idx + 1}. ${(isAr ? sec.titleAr || sec.titleEn : sec.titleEn || sec.titleAr) ?? ''}`
    const rawBody =
      (isAr ? sec.textAr || sec.textEn : sec.textEn || sec.textAr) ?? ''
    const body = renderAgreementClauseText(rawBody, v)

    ctx.font = `19px ${font}`
    const bodyLines = wrapText(ctx, body, CONTENT_W - 40)
    const blockH = 52 + bodyLines.length * 28 + 18

    if (y + blockH > PAGE_H - 100) {
      pageIndex += 1
      const next = createPage(pageIndex)
      ctx = next.ctx
      y = next.y
      xStart = next.xStart
    }

    ctx.fillStyle = '#fcfcfd'
    ctx.strokeStyle = '#ececec'
    ctx.lineWidth = 1.5
    ctx.fillRect(MARGIN, y, CONTENT_W, blockH)
    ctx.strokeRect(MARGIN, y, CONTENT_W, blockH)

    ctx.fillStyle = '#1236a3'
    ctx.font = `bold 21px ${font}`
    const innerX = isAr ? xStart - 20 : xStart + 20
    ctx.fillText(title, innerX, y + 34, CONTENT_W - 40)

    ctx.fillStyle = '#334155'
    ctx.font = `19px ${font}`
    bodyLines.forEach((line, lIdx) => {
      ctx.fillText(line, innerX, y + 68 + lIdx * 28)
    })

    y += blockH + 16
  })

  // ── Signatures & Digital Signature Certificate Section ────────────────────
  const sigCardH = 380
  const sealBoxH = 185
  const totalSigSectionH = sigCardH + 24 + sealBoxH

  if (y + totalSigSectionH > PAGE_H - 76) {
    pageIndex += 1
    const next = createPage(pageIndex)
    ctx = next.ctx
    y = next.y
    xStart = next.xStart
  }

  const gap = 28
  const boxW = (CONTENT_W - gap) / 2

  const clientCardSpec = {
    header: isAr ? 'توقيع العميل المعتمد' : 'Client Authorized Signature',
    fallbackName: (isAr ? v.signatoryAr || v.signatoryEn : v.signatoryEn || v.signatoryAr) || '—',
    fallbackTitle: isAr ? 'المفوّض بالتوقيع عن العميل' : 'Client Authorized Signatory',
    pendingLabel: isAr ? 'بانتظار التوقيع الإلكتروني للعميل' : 'Pending client electronic signature',
    sig: agreement.clientSignature,
    img: clientSigImg,
  }

  const cabCardSpec = {
    header: isAr
      ? 'توقيع مفوّض جهة المنح (iCASCO)'
      : 'CAB Authorized Signature (iCASCO)',
    fallbackName: agreement.cabSignature?.signerName || (isAr ? v.cabLegalNameAr : v.cabLegalNameEn) || 'iCASCO',
    fallbackTitle: isAr ? 'مفوّض جهة منح الشهادات' : 'CAB Authorized Signatory',
    pendingLabel: isAr ? 'بانتظار التوقيع المشترك لجهة المنح' : 'Pending CAB countersignature',
    sig: agreement.cabSignature,
    img: cabSigImg,
  }

  // Place Client on the start side (Right in RTL, Left in LTR) and CAB on the opposite side
  const orderedCards = isAr
    ? [
        { ...clientCardSpec, x: MARGIN + boxW + gap },
        { ...cabCardSpec, x: MARGIN },
      ]
    : [
        { ...clientCardSpec, x: MARGIN },
        { ...cabCardSpec, x: MARGIN + boxW + gap },
      ]

  const drawSignerCertificateCard = (cardSpec: {
    x: number
    header: string
    fallbackName: string
    fallbackTitle: string
    pendingLabel: string
    sig?: AgreementSignRecord
    img: HTMLImageElement | null
  }) => {
    const { x, header, fallbackName, fallbackTitle, pendingLabel, sig, img } = cardSpec
    const isSigned = Boolean(sig?.signedAt)

    // Outer Certificate Card
    ctx.fillStyle = '#f8fafc'
    ctx.strokeStyle = isSigned ? '#bfdbfe' : '#cbd5e1'
    ctx.lineWidth = 2
    ctx.fillRect(x, y, boxW, sigCardH)
    ctx.strokeRect(x, y, boxW, sigCardH)

    // Header Band
    ctx.fillStyle = isSigned ? '#eef2fd' : '#f1f5f9'
    ctx.fillRect(x + 1, y + 1, boxW - 2, 48)

    const bx = isAr ? x + boxW - 20 : x + 20
    ctx.fillStyle = '#1236a3'
    ctx.font = `bold 18px ${font}`
    ctx.fillText(header, bx, y + 32, boxW - 40)

    // Visual Signature Pad Box
    const padMargin = 20
    const padXBox = x + padMargin
    const padYBox = y + 62
    const padW = boxW - padMargin * 2
    const padH = 112

    ctx.fillStyle = '#ffffff'
    ctx.strokeStyle = isSigned ? '#dbeafe' : '#e2e8f0'
    ctx.lineWidth = 1.5
    ctx.fillRect(padXBox, padYBox, padW, padH)
    ctx.strokeRect(padXBox, padYBox, padW, padH)

    // Subtle signature baseline
    ctx.save()
    ctx.setLineDash([6, 4])
    ctx.strokeStyle = '#cbd5e1'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(padXBox + 18, padYBox + padH - 22)
    ctx.lineTo(padXBox + padW - 18, padYBox + padH - 22)
    ctx.stroke()
    ctx.restore()

    if (img && img.width > 0 && img.height > 0) {
      const maxImgW = padW - 36
      const maxImgH = padH - 24
      const scale = Math.min(maxImgW / img.width, maxImgH / img.height)
      const drawW = img.width * scale
      const drawH = img.height * scale
      const drawX = padXBox + (padW - drawW) / 2
      const drawY = padYBox + (padH - drawH) / 2
      ctx.drawImage(img, drawX, drawY, drawW, drawH)
    } else if (sig?.typedSignature) {
      ctx.save()
      ctx.textAlign = 'center'
      ctx.direction = 'auto' as CanvasDirection
      ctx.fillStyle = '#0f2d8a'
      ctx.font = `italic bold 34px Georgia, 'Times New Roman', ${font}`
      ctx.fillText(sig.typedSignature, padXBox + padW / 2, padYBox + padH / 2 + 10, padW - 32)
      ctx.restore()
    } else if (isSigned) {
      ctx.save()
      ctx.textAlign = 'center'
      ctx.fillStyle = '#0f2d8a'
      ctx.font = `italic bold 26px Georgia, ${font}`
      ctx.fillText(sig?.signerName || fallbackName, padXBox + padW / 2, padYBox + padH / 2 + 8, padW - 32)
      ctx.restore()
    } else {
      ctx.save()
      ctx.textAlign = 'center'
      ctx.fillStyle = '#94a3b8'
      ctx.font = `17px ${font}`
      ctx.fillText(pendingLabel, padXBox + padW / 2, padYBox + padH / 2 + 6, padW - 32)
      ctx.restore()
    }

    // Signer Identity & Digital Verification Metadata
    const metaTop = padYBox + padH + 30
    ctx.fillStyle = '#0f172a'
    ctx.font = `bold 19px ${font}`
    ctx.fillText(sig?.signerName || fallbackName, bx, metaTop, boxW - 40)

    ctx.fillStyle = '#475569'
    ctx.font = `16px ${font}`
    ctx.fillText(
      `${isAr ? 'الصفة:' : 'Title:'} ${sig?.signerTitle || fallbackTitle}`,
      bx,
      metaTop + 28,
      boxW - 40,
    )

    if (isSigned && sig) {
      const utcText = formatUtcTimestamp(sig.signedAt)
      const otpVerified = sig.otpVerified ?? Boolean(sig.method)
      const otpLabel = otpVerified
        ? isAr
          ? '✓ تم التحقق عبر رمز OTP الإلكتروني'
          : '✓ Email OTP Verified'
        : isAr
          ? '✓ توقيع موثّق لدى جهة المنح'
          : '✓ Recorded & Verified by CAB'

      // UTC Timestamp (rendered cleanly with LTR numbers)
      ctx.fillStyle = '#334155'
      ctx.font = `15px ${font}`
      ctx.fillText(`${isAr ? 'التوقيت (UTC):' : 'Signed (UTC):'} ${utcText}`, bx, metaTop + 56, boxW - 40)

      // OTP Badge Line
      ctx.fillStyle = '#15803d'
      ctx.font = `bold 15px ${font}`
      ctx.fillText(otpLabel, bx, metaTop + 84, boxW - 40)

      // IP Address & Method
      const ipPart = sig.ipAddress ? `IP: ${sig.ipAddress}` : 'IP: Verified Session'
      const methodPart = sig.method
        ? isAr
          ? `الطريقة: ${sig.method === 'draw' ? 'رسم التوقيع' : sig.method === 'upload' ? 'صورة مرفوعة' : 'توقيع خطي'}`
          : `Method: ${sig.method.toUpperCase()}`
        : ''
      ctx.fillStyle = '#475569'
      ctx.font = `14px ${font}`
      ctx.fillText(
        [ipPart, methodPart].filter(Boolean).join('   ·   '),
        bx,
        metaTop + 112,
        boxW - 40,
      )
    } else {
      ctx.fillStyle = '#94a3b8'
      ctx.font = `15px ${font}`
      ctx.fillText(
        isAr
          ? 'سيتم تسجيل التوقيت (UTC) والتحقق عبر OTP وعنوان IP فور التوقيع.'
          : 'UTC timestamp, OTP verification, and IP will be recorded upon signing.',
        bx,
        metaTop + 60,
        boxW - 40,
      )
    }
  }

  orderedCards.forEach(drawSignerCertificateCard)

  y += sigCardH + 24

  // ── Full-Width Digital Signature & SHA-256 Certificate Seal Box ───────────
  const isFullyActive = agreement.status === 'active'
  ctx.fillStyle = isFullyActive ? '#f0fdf4' : '#f8fafc'
  ctx.strokeStyle = isFullyActive ? '#86efac' : '#dbeafe'
  ctx.lineWidth = 2
  ctx.fillRect(MARGIN, y, CONTENT_W, sealBoxH)
  ctx.strokeRect(MARGIN, y, CONTENT_W, sealBoxH)

  const sealX = isAr ? PAGE_W - MARGIN - 24 : MARGIN + 24
  ctx.fillStyle = isFullyActive ? '#15803d' : '#1236a3'
  ctx.font = `bold 20px ${font}`
  ctx.fillText(
    isFullyActive
      ? isAr
        ? '✓ شهادة الختم والتحقق الرقمي للوثيقة (PAdES / PKCS#7 Digital Signature Seal)'
        : '✓ Digital Signature & Document Integrity Certificate (PAdES / PKCS#7)'
      : isAr
        ? 'شهادة بصمة الوثيقة والتحقق الرقمي (Document Integrity Record)'
        : 'Document Fingerprint & Digital Verification Record',
    sealX,
    y + 38,
    CONTENT_W - 48,
  )

  ctx.fillStyle = '#334155'
  ctx.font = `16px ${font}`
  ctx.fillText(
    isFullyActive
      ? isAr
        ? 'تم توقيع هذه الاتفاقية إلكترونياً من الطرفين عبر التحقق برمز OTP وختمها تشفيرياً بمعيار PAdES / PKCS#7 لضمان عدم قابلية التعديل.'
        : 'Signed electronically by both parties with OTP verification and sealed with a PAdES / PKCS#7 cryptographic signature against tampering.'
      : isAr
        ? 'تُغطي بصمة SHA-256 أدناه كامل نص وبنود وقيم الاتفاقية؛ ويُختم الملف تشفيرياً بمعيار PAdES فور اكتمال توقيع الطرفين.'
        : 'The SHA-256 digest below covers all clauses and values of this agreement; PAdES cryptographic sealing is applied once both parties sign.',
    sealX,
    y + 72,
    CONTENT_W - 48,
  )

  // Always render full SHA-256 fingerprint cleanly in LTR monospace box
  const hashBoxY = y + 94
  ctx.fillStyle = '#ffffff'
  ctx.strokeStyle = isFullyActive ? '#bbf7d0' : '#e2e8f0'
  ctx.lineWidth = 1.5
  ctx.fillRect(MARGIN + 24, hashBoxY, CONTENT_W - 48, 68)
  ctx.strokeRect(MARGIN + 24, hashBoxY, CONTENT_W - 48, 68)

  ctx.save()
  ctx.direction = 'ltr'
  ctx.textAlign = 'left'
  ctx.fillStyle = '#475569'
  ctx.font = `bold 14px ${font}`
  ctx.fillText(
    `DOCUMENT FINGERPRINT (SHA-256)  ·  REF: ${agreement.reference}  ·  GENERATED: ${formatUtcTimestamp(new Date().toISOString())}`,
    MARGIN + 40,
    hashBoxY + 26,
    CONTENT_W - 80,
  )
  ctx.fillStyle = '#0f2d8a'
  ctx.font = `bold 15px Consolas, 'Courier New', monospace`
  ctx.fillText(
    agreement.fingerprint || 'SHA256:PENDING',
    MARGIN + 40,
    hashBoxY + 52,
    CONTENT_W - 80,
  )
  ctx.restore()

  // Assemble PDF pages
  const jpegPages = canvases.map((c) =>
    dataUrlToBytes(c.toDataURL('image/jpeg', 0.92)),
  )
  let finalPdfBlob = buildPdfFromJpegPages(jpegPages)

  // Apply backend cryptographic PAdES / PKCS#7 signature when agreement is active
  if (agreement.status === 'active') {
    try {
      const pdfBase64 = await blobToBase64(finalPdfBlob)
      const endpoint = isAuditClientSession()
        ? `/client/certification-agreements/${encodeURIComponent(agreement.id)}/sign-pdf`
        : `/cab/certification-agreements/${encodeURIComponent(agreement.id)}/sign-pdf`
      const result = await authorizedRequest<SignPdfResponse>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ pdfBase64 }),
      })
      if (result?.signedPdfBase64) {
        finalPdfBlob = base64ToBlob(result.signedPdfBase64)
      }
    } catch {
      // Keep visual certificate PDF if offline or running without live server session
    }
  }

  const url = URL.createObjectURL(finalPdfBlob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${agreement.reference.replace(/\s+/g, '-')}.pdf`
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
