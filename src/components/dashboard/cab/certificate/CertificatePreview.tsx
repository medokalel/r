import QRCode from 'qrcode'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { CertificateLanguage } from '@/lib/api/cabCertificatesApi'
import { sameOriginUploadUrl } from '@/lib/downloadRemoteFile'
import { cn } from '@/lib/utils'
import {
  CERT_PALETTE,
  CascoCertifiedSeal,
  CertificateTemplateDecoration,
  TintedCertificateImage,
  cqw,
} from './CertificateDecorations'
import {
  CERTIFICATE_COPY,
  formatDotDate,
  getAnnualValidityDate,
  getCertificationCycleYears,
  resolveCertificateTemplateStyle,
} from './certificateTemplates'

export interface CertificatePreviewData {
  /** Language the certificate itself is printed in — independent of the UI language. */
  language: CertificateLanguage
  /** Selected visual template ID (maps legacy IDs seamlessly to the 6 official styles). */
  templateId?: string
  /** True only while previewing an unissued DRAFT certificate; hidden on all issued certificates. */
  isSample?: boolean
  /** 1-based revision number from the database (1 -> prints 00, 2 -> prints 01). */
  revisionNumber?: number
  /** Optional secondary site office address line when multi-site. */
  siteOfficeLine?: string
  /** Optional IAF sector code line when recorded on the application. */
  iafCodeLine?: string
  issuer: {
    shortName: string
    name: string
    logoUrl: string
    watermarkUrl: string
    tagline: string
    addressLines: string[]
    website: string
    email: string
    phone: string
    workingHours: string
    formCode: string
    version: string
    accreditationName: string
    accreditationAddress: string
  }
  client: {
    tradeName: string
    name: string
    address: string
    logoUrl: string | null
  }
  standardCode: string
  systemName: string
  scope: string
  certificateNumber: string
  /** Date this certificate revision was issued (defaults to initialCertificationDate when omitted). */
  issueDate?: Date
  /** Initial certification / cycle start date. */
  initialCertificationDate: Date
  validUntil: Date
  surveillanceDates: [Date, Date]
  includeQrCode: boolean
  /** Controls whether the CAB header logo, seal, and watermark render on the certificate (defaults to true). */
  showCabLogo?: boolean
  signatory: { name: string; title: string; signatureUrl: string | null; signatureText?: string }
  marks: { id: string; name: string; imageUrl: string }[]
}

interface CertificatePreviewProps {
  data: CertificatePreviewData
  className?: string
}

/** Scannable QR that opens the public verification page for this certificate number. */
function QrCode({ certificateNumber }: { certificateNumber: string }) {
  const { size, path } = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://icasco.co'
    const { size: moduleSize, data } = QRCode.create(
      `${origin}/verify/${encodeURIComponent(certificateNumber)}`,
      { errorCorrectionLevel: 'M' },
    ).modules
    let dPath = ''
    for (let i = 0; i < data.length; i += 1) {
      if (data[i]) dPath += `M${i % moduleSize} ${Math.floor(i / moduleSize)}h1v1h-1z`
    }
    return { size: moduleSize, path: dPath }
  }, [certificateNumber])

  return (
    <svg viewBox={`-2 -2 ${size + 4} ${size + 4}`} shapeRendering="crispEdges" className="size-full" aria-hidden>
      <path d={path} fill="#111827" />
    </svg>
  )
}

const sameText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/**
 * Official A4-portrait CASCO Certificate of Registration supporting all 6 branded template styles
 * in both English (LTR) and Arabic (RTL). Scales smoothly via container-query units (`cqw`).
 */
export function CertificatePreview({ data, className }: CertificatePreviewProps) {
  const { t } = useTranslation()
  const lng = data.language
  const copy = CERTIFICATE_COPY[lng]
  const styleId = resolveCertificateTemplateStyle(data.templateId)
  const showCabLogo = data.showCabLogo ?? true
  const { issuer, client } = data

  const isNavyHeader = styleId === 'tpl-navy-header'
  const isSideRibbon = styleId === 'tpl-side-ribbon'
  const isParchment = styleId === 'tpl-parchment-gold'
  const paperBg = isParchment ? CERT_PALETTE.parchmentBg : '#ffffff'

  const issueDate = data.issueDate ?? data.initialCertificationDate
  const initialDate = data.initialCertificationDate
  const annualValidityDate = getAnnualValidityDate(initialDate, data.validUntil)
  const cycleYears = getCertificationCycleYears(initialDate, data.validUntil)
  const revisionCode = String(Math.max(0, (data.revisionNumber ?? 1) - 1)).padStart(2, '0')

  const defaultIssuerFull =
    lng === 'ar' ? 'كاسكو لخدمات التقييم' : 'CASCO FOR ASSESSMENT SERVICES'
  const rawIssuerName = issuer.name.trim()
  const issuerFullDisplay =
    !rawIssuerName || (lng === 'ar' && rawIssuerName.toUpperCase() === 'CASCO')
      ? defaultIssuerFull
      : rawIssuerName
  const issuerBrand = issuer.shortName.trim() || 'CASCO'

  const logoSrc = issuer.logoUrl || '/certificate/casco-logo.png'
  const isDefaultCascoLogo = logoSrc.includes('casco-logo')

  const showSecondaryTradeName =
    Boolean(client.tradeName.trim()) && !sameText(client.tradeName, client.name)
  const showSecondarySite =
    Boolean(data.siteOfficeLine?.trim()) && !sameText(data.siteOfficeLine ?? '', client.address)

  const footerMetaParts = [
    ...issuer.addressLines.map((line) => line.trim()).filter(Boolean),
    issuer.website.trim().replace(/^https?:\/\//i, ''),
  ].filter(Boolean)

  const formCode = issuer.formCode.trim()
  const rawVersion = issuer.version.trim()
  const versionLabel = !rawVersion
    ? 'Rev.00'
    : /^rev/i.test(rawVersion)
      ? rawVersion
      : `Rev.${rawVersion}`

  const standardFontSize =
    data.standardCode.length > 26 ? cqw(52) : data.standardCode.length > 18 ? cqw(68) : cqw(88)

  return (
    <div
      role="group"
      aria-label={t('cab.certificatePrepare.preview.title')}
      lang={lng}
      dir={lng === 'ar' ? 'rtl' : 'ltr'}
      className={cn('@container w-full', className)}
    >
      <div
        data-certificate-paper
        data-template-style={styleId}
        className="relative w-full overflow-hidden rounded-[var(--radius-sm)] border border-neutral-200 shadow-sm"
        style={{
          aspectRatio: '1749 / 2459',
          backgroundColor: paperBg,
          color: CERT_PALETTE.textBody,
        }}
      >
        <CertificateTemplateDecoration
          styleId={styleId}
          language={lng}
          showCabLogo={showCabLogo}
          watermarkUrl={issuer.watermarkUrl}
          issuerRibbonText={issuerFullDisplay}
        />

        {/* Sample / Draft banner (hidden once certificate is ISSUED) */}
        {data.isSample && (
          <div
            className="pointer-events-none absolute z-10 flex justify-center text-center font-bold uppercase"
            style={{
              top:
                styleId === 'tpl-guilloche-wave'
                  ? cqw(24)
                  : isNavyHeader
                    ? cqw(34)
                    : cqw(66),
              left: isSideRibbon ? cqw(250) : 0,
              right: 0,
              fontSize: lng === 'ar' ? cqw(21) : cqw(17),
              letterSpacing: lng === 'ar' ? '0' : cqw(5.5),
              color: isNavyHeader ? 'rgba(255,255,255,0.92)' : CERT_PALETTE.sampleRed,
            }}
          >
            <span
              style={{
                backgroundColor: styleId === 'tpl-guilloche-wave' ? paperBg : 'transparent',
                paddingInline: cqw(18),
              }}
            >
              {copy.sampleNotice}
            </span>
          </div>
        )}

        {/* Style 3 Navy Banner centered white CASCO logo */}
        {isNavyHeader && showCabLogo && logoSrc && (
          <div
            className="pointer-events-none absolute inset-x-0 flex items-center justify-center"
            style={{ top: cqw(96), height: cqw(310) }}
          >
            {isDefaultCascoLogo ? (
              <TintedCertificateImage
                src={logoSrc}
                alt={issuerFullDisplay}
                tint="white"
                style={{ width: cqw(265), height: cqw(265) }}
              />
            ) : (
              <div
                className="flex items-center justify-center rounded-xl bg-white/95 shadow-sm"
                style={{ padding: cqw(18) }}
              >
                <img
                  src={sameOriginUploadUrl(logoSrc)}
                  alt={issuerFullDisplay}
                  style={{ maxHeight: cqw(210), maxWidth: cqw(360), objectFit: 'contain' }}
                />
              </div>
            )}
          </div>
        )}

        {/* Main certificate body column (shifted right of the left navy ribbon on Style 4) */}
        <div
          className="absolute bottom-0 flex flex-col justify-between"
          style={{
            top: isNavyHeader ? cqw(474) : cqw(126),
            left: isSideRibbon ? cqw(330) : cqw(140),
            right: isSideRibbon ? cqw(110) : cqw(140),
            paddingBottom: styleId === 'tpl-guilloche-wave' ? cqw(98) : cqw(84),
          }}
        >
          {/* Top header + title + optional client logo */}
          <div className="flex flex-col items-center text-center" style={{ gap: cqw(22) }}>
            {!isNavyHeader && showCabLogo && logoSrc && (
              <img
                src={sameOriginUploadUrl(logoSrc)}
                alt={issuerFullDisplay}
                style={{ height: cqw(244), width: 'auto', objectFit: 'contain' }}
              />
            )}

            <p
              className="font-bold uppercase"
              style={{
                color: CERT_PALETTE.gold,
                fontSize: lng === 'ar' ? cqw(36) : cqw(26),
                lineHeight: 1.25,
                letterSpacing: lng === 'ar' ? '0' : cqw(9),
              }}
            >
              {copy.registrationTitle}
            </p>

            {client.logoUrl ? (
              <div
                className="flex items-center justify-center"
                style={{ height: cqw(116), marginTop: cqw(4) }}
              >
                <img
                  src={sameOriginUploadUrl(client.logoUrl)}
                  alt=""
                  style={{ maxHeight: cqw(112), maxWidth: cqw(410), objectFit: 'contain' }}
                />
              </div>
            ) : data.isSample ? (
              <div
                className="flex flex-col items-center justify-center"
                style={{
                  width: cqw(418),
                  height: cqw(114),
                  marginTop: cqw(4),
                  border: `${cqw(2)} dashed #b4bcc8`,
                  color: '#7c8594',
                }}
              >
                <span
                  className="font-semibold uppercase"
                  style={{
                    fontSize: lng === 'ar' ? cqw(20) : cqw(18),
                    letterSpacing: lng === 'ar' ? '0' : cqw(3.5),
                  }}
                >
                  {copy.clientLogoTitle}
                </span>
                <span style={{ fontSize: cqw(16), marginTop: cqw(3) }}>
                  {copy.clientLogoOptional}
                </span>
              </div>
            ) : null}
          </div>

          {/* Client identity, certificate number & attestation */}
          <div className="flex flex-col items-center text-center" style={{ gap: cqw(14) }}>
            <h2
              className="line-clamp-2 font-extrabold"
              style={{
                color: CERT_PALETTE.navyDeep,
                fontSize: cqw(46),
                lineHeight: 1.2,
                maxWidth: '94%',
              }}
            >
              {client.name}
            </h2>

            {showSecondaryTradeName && (
              <p
                className="font-medium"
                style={{ color: '#334155', fontSize: cqw(23), lineHeight: 1.3 }}
              >
                {client.tradeName}
              </p>
            )}

            {client.address.trim() && (
              <div
                className="flex flex-col items-center"
                style={{
                  color: '#374151',
                  fontSize: cqw(23),
                  lineHeight: 1.42,
                  maxWidth: '88%',
                  gap: cqw(4),
                }}
              >
                <p className="line-clamp-2">{client.address}</p>
                {showSecondarySite && (
                  <p style={{ fontSize: cqw(20), color: CERT_PALETTE.textMuted }}>
                    {copy.siteOfficePrefix} {data.siteOfficeLine}
                  </p>
                )}
              </div>
            )}

            <p
              className="font-bold"
              style={{
                color: CERT_PALETTE.navyRoyal,
                fontSize: cqw(28),
                lineHeight: 1.35,
                marginTop: cqw(8),
              }}
            >
              {copy.certificateNoPrefix}{' '}
              <bdi dir="ltr">{data.certificateNumber}</bdi>
            </p>

            <p
              style={{
                color: CERT_PALETTE.textBody,
                fontSize: cqw(25),
                lineHeight: 1.58,
                maxWidth: '90%',
                marginTop: cqw(4),
              }}
            >
              {copy.attestation(data.systemName, issuerBrand)}
            </p>
          </div>

          {/* Standard code, gold accent bar & certified scope */}
          <div className="flex flex-col items-center text-center" style={{ gap: cqw(22) }}>
            <p
              className="font-extrabold tracking-tight"
              style={{
                color: CERT_PALETTE.blueStandard,
                fontSize: standardFontSize,
                lineHeight: 1.06,
              }}
            >
              <span dir="ltr">{data.standardCode}</span>
            </p>

            <span
              aria-hidden
              style={{
                width: cqw(132),
                height: cqw(6.5),
                backgroundColor: CERT_PALETTE.gold,
                borderRadius: cqw(2),
              }}
            />

            <p
              className="line-clamp-3 font-bold"
              style={{
                color: CERT_PALETTE.navyDeep,
                fontSize: cqw(30),
                lineHeight: 1.42,
                maxWidth: '90%',
              }}
            >
              {data.scope}
            </p>

            {data.iafCodeLine?.trim() && (
              <p
                className="font-semibold"
                style={{ color: CERT_PALETTE.navyRoyal, fontSize: cqw(22), lineHeight: 1.35 }}
              >
                {copy.iafCodePrefix} {data.iafCodeLine}
              </p>
            )}
          </div>

          {/* Validity condition, 2x2 dates grid & signatory */}
          <div className="flex flex-col items-center" style={{ gap: cqw(22) }}>
            <p
              className="text-center"
              style={{
                color: CERT_PALETTE.textMuted,
                fontSize: cqw(19.5),
                lineHeight: 1.45,
                maxWidth: '94%',
              }}
            >
              {copy.validityCondition(data.standardCode, issuerBrand)}
            </p>

            <div
              className="grid w-full"
              style={{
                maxWidth: isSideRibbon ? '98%' : '88%',
                gridTemplateColumns: '1fr 1.15fr',
                columnGap: cqw(44),
                rowGap: cqw(14),
                fontSize: cqw(23),
                lineHeight: 1.3,
              }}
            >
              <div className="flex items-baseline justify-between" style={{ gap: cqw(14) }}>
                <span style={{ color: CERT_PALETTE.textBody }}>{copy.issueDateLabel}</span>
                <strong dir="ltr" style={{ color: CERT_PALETTE.navyDeep }}>
                  {formatDotDate(issueDate)}
                </strong>
              </div>

              <div className="flex items-baseline justify-between" style={{ gap: cqw(14) }}>
                <span style={{ color: CERT_PALETTE.textBody }}>{copy.validityDateLabel}</span>
                <strong dir="ltr" style={{ color: CERT_PALETTE.navyDeep }}>
                  {formatDotDate(annualValidityDate)}
                </strong>
              </div>

              <div className="flex items-baseline justify-between" style={{ gap: cqw(14) }}>
                <span style={{ color: CERT_PALETTE.textBody }}>{copy.initialIssueDateLabel}</span>
                <strong dir="ltr" style={{ color: CERT_PALETTE.navyDeep }}>
                  {formatDotDate(initialDate)}
                </strong>
              </div>

              <div className="flex items-baseline justify-between" style={{ gap: cqw(14) }}>
                <span style={{ color: CERT_PALETTE.textBody }}>{copy.cycleEndDateLabel}</span>
                <strong style={{ color: CERT_PALETTE.navyDeep }}>
                  {copy.cycleYearsUnit(cycleYears)} /{' '}
                  <bdi dir="ltr">{formatDotDate(data.validUntil)}</bdi>
                </strong>
              </div>
            </div>

            <p className="text-center" style={{ fontSize: cqw(21), color: CERT_PALETTE.textMuted }}>
              {copy.revisionAndDatePrefix}{' '}
              <strong dir="ltr" style={{ color: CERT_PALETTE.navyDeep }}>
                {revisionCode}/{formatDotDate(issueDate)}
              </strong>
            </p>

            {/* Centered Signatory */}
            <div className="flex flex-col items-center text-center" style={{ marginTop: cqw(4) }}>
              <div
                className="flex items-end justify-center"
                style={{ height: cqw(78) }}
              >
                {data.signatory.signatureText ? (
                  <span
                    className="whitespace-nowrap"
                    style={{
                      fontFamily: '"Segoe Script", "Brush Script MT", "Snell Roundhand", cursive',
                      fontSize: cqw(46),
                      lineHeight: 1,
                      color: '#2c3545',
                    }}
                  >
                    {data.signatory.signatureText}
                  </span>
                ) : data.signatory.signatureUrl ? (
                  <img
                    src={sameOriginUploadUrl(data.signatory.signatureUrl)}
                    alt=""
                    style={{ maxHeight: cqw(76), width: 'auto', objectFit: 'contain' }}
                  />
                ) : null}
              </div>

              {data.signatory.name.trim() && (
                <p
                  className="font-bold"
                  style={{
                    color: CERT_PALETTE.navyDeep,
                    fontSize: cqw(24),
                    lineHeight: 1.28,
                  }}
                >
                  {data.signatory.name}
                </p>
              )}

              {data.signatory.title.trim() && (
                <p
                  style={{
                    color: CERT_PALETTE.textMuted,
                    fontSize: cqw(20),
                    lineHeight: 1.3,
                  }}
                >
                  {data.signatory.title}
                </p>
              )}
            </div>
          </div>

          {/* Gold divider + 3-column verification / seal / accreditation marks + metadata footer */}
          <div className="flex flex-col" style={{ gap: cqw(18) }}>
            <div
              aria-hidden
              style={{
                width: '100%',
                height: cqw(3.2),
                backgroundColor: CERT_PALETTE.gold,
              }}
            />

            <div
              className="grid items-center"
              style={{
                gridTemplateColumns: '1fr auto 1fr',
                minHeight: cqw(238),
                paddingInline: cqw(18),
              }}
            >
              {/* Start: QR Code (Left in EN, Right in AR) */}
              <div className="flex flex-col items-center justify-self-start">
                {data.includeQrCode && (
                  <>
                    <div
                      className="bg-white"
                      style={{
                        width: cqw(150),
                        height: cqw(150),
                        padding: cqw(4),
                      }}
                    >
                      <QrCode certificateNumber={data.certificateNumber} />
                    </div>
                    <span
                      style={{
                        fontSize: cqw(18),
                        color: CERT_PALETTE.textMuted,
                        marginTop: cqw(6),
                      }}
                    >
                      {copy.scanToVerify}
                    </span>
                  </>
                )}
              </div>

              {/* Center: Circular CASCO Certified Seal */}
              <div className="flex items-center justify-center justify-self-center">
                {showCabLogo && (
                  <CascoCertifiedSeal
                    standardCode={data.standardCode}
                    issuerTitle={
                      issuer.name.trim() && !/[\u0600-\u06FF]/.test(issuer.name)
                        ? issuer.name
                        : 'CASCO FOR ASSESSMENT SERVICES'
                    }
                    watermarkUrl={issuer.watermarkUrl}
                    style={{ width: cqw(244), height: cqw(244) }}
                  />
                )}
              </div>

              {/* End: Accreditation & Scheme Marks (Right in EN, Left in AR) */}
              <div className="flex items-center justify-self-end" dir="ltr" style={{ gap: cqw(18) }}>
                {data.marks.map((mark) => (
                  <img
                    key={mark.id}
                    src={sameOriginUploadUrl(mark.imageUrl)}
                    alt={mark.name}
                    style={{ maxHeight: cqw(112), maxWidth: cqw(165), objectFit: 'contain' }}
                  />
                ))}
              </div>
            </div>

            {/* Bottom 2-line issuer metadata footer */}
            <div
              className="flex flex-col items-center text-center"
              style={{
                fontSize: cqw(17.5),
                lineHeight: 1.45,
                color: CERT_PALETTE.textMuted,
                gap: cqw(3),
              }}
            >
              <p className="line-clamp-2">
                <strong style={{ color: CERT_PALETTE.navyDeep }}>{issuerFullDisplay}</strong>
                {footerMetaParts.map((part) => (
                  <span key={part}>
                    {' · '}
                    <bdi>{part}</bdi>
                  </span>
                ))}
              </p>
              <p>
                {formCode && (
                  <>
                    <bdi dir="ltr">{formCode}</bdi>
                    {' · '}
                  </>
                )}
                <bdi dir="ltr">{versionLabel}</bdi>
                {' · '}
                <span>{copy.pageOneOfOne}</span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
