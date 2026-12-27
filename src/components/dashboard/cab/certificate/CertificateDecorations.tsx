import { useId } from 'react'
import type { CertificateLanguage } from '@/lib/api/cabCertificatesApi'
import { sameOriginUploadUrl } from '@/lib/downloadRemoteFile'
import type { CertificateTemplateStyleId } from './certificateTemplates'

export const CERT_DESIGN_WIDTH = 1749
export const CERT_DESIGN_HEIGHT = 2459
export const cqw = (px: number) => `${(px / CERT_DESIGN_WIDTH) * 100}cqw`

export const CERT_PALETTE = {
  navyDeep: '#0b2559',
  navyRoyal: '#0d3b8e',
  navyBannerTop: '#0b2d6e',
  navyBannerBottom: '#134094',
  navyRibbon: '#0b2f6a',
  blueStandard: '#0b3b9c',
  slateBorder: '#2c4e8a',
  gold: '#c59b27',
  goldLight: '#d8b348',
  parchmentBg: '#f9f3e3',
  sampleRed: '#b91c1c',
  textBody: '#1e293b',
  textMuted: '#4b5563',
} as const

/** Recolors a transparent PNG (e.g. casco-logo.png or casco-watermark.png) cleanly for SVG & html-to-image PDF export. */
export function TintedCertificateImage({
  src,
  alt = '',
  tint,
  className,
  style,
}: {
  src: string
  alt?: string
  tint: 'white' | 'gold'
  className?: string
  style?: React.CSSProperties
}) {
  const filterId = useId().replace(/:/g, '')
  const matrix =
    tint === 'white'
      ? '0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1 0'
      : '0 0 0 0 0.83  0 0 0 0 0.66  0 0 0 0 0.21  0 0 0 0.95 0'

  return (
    <svg
      viewBox="0 0 240 240"
      preserveAspectRatio="xMidYMid meet"
      className={className}
      style={style}
      role={alt ? 'img' : undefined}
      aria-label={alt || undefined}
      aria-hidden={!alt || undefined}
    >
      <defs>
        <filter id={`tint-${filterId}`} colorInterpolationFilters="sRGB">
          <feColorMatrix type="matrix" values={matrix} />
        </filter>
      </defs>
      <image
        href={sameOriginUploadUrl(src)}
        x="0"
        y="0"
        width="240"
        height="240"
        preserveAspectRatio="xMidYMid meet"
        filter={`url(#tint-${filterId})`}
      />
    </svg>
  )
}

/** Official circular CASCO Certified Seal in the center of the footer, dynamically showing the standard code. */
export function CascoCertifiedSeal({
  standardCode,
  issuerTitle,
  watermarkUrl,
  style,
}: {
  standardCode: string
  issuerTitle?: string
  watermarkUrl?: string
  style?: React.CSSProperties
}) {
  const uid = useId().replace(/:/g, '')
  const topArcId = `seal-top-${uid}`
  const bottomArcId = `seal-bot-${uid}`
  const ringName = (issuerTitle?.trim() || 'CASCO FOR ASSESSMENT SERVICES').toUpperCase()
  const compactStandard = standardCode.length > 18 ? `${standardCode.slice(0, 17)}…` : standardCode
  const markSrc = watermarkUrl || '/certificate/casco-watermark.png'

  return (
    <svg viewBox="0 0 300 300" className="select-none" style={style} aria-hidden>
      <defs>
        {/* Top clockwise arc from left-middle to right-middle */}
        <path id={topArcId} d="M 35,150 A 115,115 0 1,1 265,150" />
        {/* Bottom clockwise arc so CERTIFIED reads upright or circularly around the ring */}
        <path id={bottomArcId} d="M 265,150 A 115,115 0 1,1 35,150" />
      </defs>

      <circle cx="150" cy="150" r="142" fill="#ffffff" stroke={CERT_PALETTE.navyRoyal} strokeWidth="9" />
      <circle cx="150" cy="150" r="131" fill="none" stroke={CERT_PALETTE.navyRoyal} strokeWidth="2" />
      <circle cx="150" cy="150" r="95" fill="none" stroke={CERT_PALETTE.gold} strokeWidth="3.2" />

      <text
        fill={CERT_PALETTE.navyDeep}
        fontSize="16.5"
        fontWeight="700"
        letterSpacing="2.2"
        fontFamily="Inter, Arial, sans-serif"
      >
        <textPath href={`#${topArcId}`} startOffset="50%" textAnchor="middle">
          {ringName}
        </textPath>
      </text>

      <text
        fill={CERT_PALETTE.navyDeep}
        fontSize="17"
        fontWeight="700"
        letterSpacing="4.5"
        fontFamily="Inter, Arial, sans-serif"
      >
        <textPath href={`#${bottomArcId}`} startOffset="50%" textAnchor="middle">
          ★  CERTIFIED  ★
        </textPath>
      </text>

      <image
        href={sameOriginUploadUrl(markSrc)}
        x="96"
        y="74"
        width="108"
        height="108"
        opacity="0.55"
        preserveAspectRatio="xMidYMid meet"
      />

      <text
        x="150"
        y="206"
        textAnchor="middle"
        fill={CERT_PALETTE.navyDeep}
        fontSize={compactStandard.length > 14 ? '14.5' : '16.5'}
        fontWeight="800"
        fontFamily="Inter, Arial, sans-serif"
      >
        {compactStandard}
      </text>
    </svg>
  )
}

/** Stepped architectural gold corner with rotated diamond accent for Style 2 (Royal Parchment). */
function ParchmentCorner({
  corner,
}: {
  corner: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'
}) {
  const rotate =
    corner === 'top-left'
      ? '0'
      : corner === 'top-right'
        ? '90'
        : corner === 'bottom-right'
          ? '180'
          : '270'

  const posStyle: React.CSSProperties = {
    width: cqw(190),
    height: cqw(190),
    ...(corner.includes('top') ? { top: cqw(36) } : { bottom: cqw(36) }),
    ...(corner.includes('left') ? { left: cqw(36) } : { right: cqw(36) }),
    transform: `rotate(${rotate}deg)`,
  }

  return (
    <svg viewBox="0 0 190 190" className="pointer-events-none absolute" style={posStyle} aria-hidden>
      {/* Outer L */}
      <path d="M 4 150 L 4 4 L 150 4" fill="none" stroke={CERT_PALETTE.gold} strokeWidth="4.5" />
      {/* Inner stepped L */}
      <path d="M 22 126 L 22 22 L 126 22" fill="none" stroke={CERT_PALETTE.gold} strokeWidth="3" />
      {/* Rotated gold diamond */}
      <polygon points="50,38 62,50 50,62 38,50" fill={CERT_PALETTE.gold} />
    </svg>
  )
}

/** Interlaced blue & gold sine-wave guilloche border along all 4 edges for Style 5. */
function GuillocheWaveBorder() {
  const uid = useId().replace(/:/g, '')
  const hPat = `guilloche-h-${uid}`
  const vPat = `guilloche-v-${uid}`

  return (
    <svg
      viewBox={`0 0 ${CERT_DESIGN_WIDTH} ${CERT_DESIGN_HEIGHT}`}
      className="pointer-events-none absolute inset-0 size-full"
      aria-hidden
    >
      <defs>
        <pattern id={hPat} width="96" height="36" patternUnits="userSpaceOnUse">
          <path
            d="M 0 18 Q 24 2, 48 18 T 96 18"
            fill="none"
            stroke={CERT_PALETTE.navyRoyal}
            strokeWidth="2.6"
          />
          <path
            d="M 0 18 Q 24 34, 48 18 T 96 18"
            fill="none"
            stroke={CERT_PALETTE.gold}
            strokeWidth="2.4"
          />
        </pattern>
        <pattern id={vPat} width="36" height="96" patternUnits="userSpaceOnUse">
          <path
            d="M 18 0 Q 2 24, 18 48 T 18 96"
            fill="none"
            stroke={CERT_PALETTE.navyRoyal}
            strokeWidth="2.6"
          />
          <path
            d="M 18 0 Q 34 24, 18 48 T 18 96"
            fill="none"
            stroke={CERT_PALETTE.gold}
            strokeWidth="2.4"
          />
        </pattern>
      </defs>

      {/* Top & bottom horizontal wave bands */}
      <rect x="34" y="24" width={CERT_DESIGN_WIDTH - 68} height="36" fill={`url(#${hPat})`} />
      <rect x="34" y={CERT_DESIGN_HEIGHT - 60} width={CERT_DESIGN_WIDTH - 68} height="36" fill={`url(#${hPat})`} />

      {/* Left & right vertical wave bands */}
      <rect x="24" y="34" width="36" height={CERT_DESIGN_HEIGHT - 68} fill={`url(#${vPat})`} />
      <rect x={CERT_DESIGN_WIDTH - 60} y="34" width="36" height={CERT_DESIGN_HEIGHT - 68} fill={`url(#${vPat})`} />

      {/* Crisp inner navy border */}
      <rect
        x="76"
        y="76"
        width={CERT_DESIGN_WIDTH - 152}
        height={CERT_DESIGN_HEIGHT - 152}
        fill="none"
        stroke={CERT_PALETTE.navyRoyal}
        strokeWidth="3"
      />
    </svg>
  )
}

export function CertificateTemplateDecoration({
  styleId,
  language,
  showCabLogo,
  watermarkUrl,
  issuerRibbonText,
}: {
  styleId: CertificateTemplateStyleId
  language: CertificateLanguage
  showCabLogo: boolean
  watermarkUrl: string
  issuerRibbonText: string
}) {
  const markSrc = watermarkUrl || '/certificate/casco-watermark.png'

  switch (styleId) {
    case 'tpl-classic-frame':
      return (
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          <span
            className="absolute"
            style={{ inset: cqw(36), border: `${cqw(6.5)} solid ${CERT_PALETTE.navyRoyal}` }}
          />
          <span
            className="absolute"
            style={{ inset: cqw(52), border: `${cqw(3)} solid ${CERT_PALETTE.gold}` }}
          />
        </div>
      )

    case 'tpl-parchment-gold':
      return (
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          <ParchmentCorner corner="top-left" />
          <ParchmentCorner corner="top-right" />
          <ParchmentCorner corner="bottom-left" />
          <ParchmentCorner corner="bottom-right" />
        </div>
      )

    case 'tpl-navy-header':
      return (
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          <div
            className="absolute inset-x-0 top-0"
            style={{
              height: cqw(442),
              background: `linear-gradient(180deg, ${CERT_PALETTE.navyBannerTop} 0%, ${CERT_PALETTE.navyBannerBottom} 100%)`,
            }}
          />
          <div
            className="absolute inset-x-0"
            style={{
              top: cqw(442),
              height: cqw(10),
              backgroundColor: CERT_PALETTE.gold,
            }}
          />
          <span
            className="absolute inset-0"
            style={{ border: `${cqw(14)} solid ${CERT_PALETTE.navyDeep}` }}
          />
        </div>
      )

    case 'tpl-side-ribbon':
      return (
        <div className="pointer-events-none absolute inset-0" dir="ltr" aria-hidden>
          <div
            className="absolute bottom-0 left-0 top-0 flex flex-col items-center justify-between"
            style={{
              width: cqw(242),
              backgroundColor: CERT_PALETTE.navyRibbon,
              paddingTop: cqw(125),
              paddingBottom: cqw(210),
            }}
          >
            {showCabLogo ? (
              <TintedCertificateImage
                src={markSrc}
                tint="gold"
                style={{ width: cqw(168), height: cqw(168) }}
              />
            ) : (
              <span />
            )}

            <div className="flex flex-1 items-center justify-center">
              <span
                dir={language === 'ar' ? 'rtl' : 'ltr'}
                className="whitespace-nowrap font-bold uppercase"
                style={{
                  writingMode: 'vertical-rl',
                  transform: 'rotate(180deg)',
                  color: language === 'ar' ? '#e6c567' : '#ffffff',
                  fontSize: language === 'ar' ? cqw(34) : cqw(25),
                  letterSpacing: language === 'ar' ? '0' : cqw(11),
                }}
              >
                {issuerRibbonText}
              </span>
            </div>
          </div>
          <div
            className="absolute bottom-0 top-0"
            style={{
              left: cqw(242),
              width: cqw(8),
              backgroundColor: CERT_PALETTE.gold,
            }}
          />
        </div>
      )

    case 'tpl-guilloche-wave':
      return <GuillocheWaveBorder />

    case 'tpl-minimal-watermark':
      return (
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          <span
            className="absolute"
            style={{ inset: cqw(56), border: `${cqw(2.5)} solid ${CERT_PALETTE.slateBorder}` }}
          />
          {showCabLogo && markSrc && (
            <img
              src={sameOriginUploadUrl(markSrc)}
              alt=""
              className="absolute opacity-[0.06]"
              style={{
                width: cqw(700),
                height: cqw(700),
                objectFit: 'contain',
                left: '50%',
                top: cqw(900),
                transform: 'translateX(-50%)',
              }}
            />
          )}
        </div>
      )
  }
}
