import type { CertificateLanguage } from '@/lib/api/cabCertificatesApi'

export type CertificateTemplateStyleId =
  | 'tpl-classic-frame'
  | 'tpl-parchment-gold'
  | 'tpl-navy-header'
  | 'tpl-side-ribbon'
  | 'tpl-guilloche-wave'
  | 'tpl-minimal-watermark'

export const CERTIFICATE_TEMPLATE_LABELS: Record<
  CertificateTemplateStyleId,
  Record<CertificateLanguage, string>
> = {
  'tpl-classic-frame': {
    en: 'Style 1 — Classic Double Frame (Blue & Gold)',
    ar: 'النمط 1 — الإطار المزدوج الكلاسيكي (أزرق وذهبي)',
  },
  'tpl-parchment-gold': {
    en: 'Style 2 — Royal Parchment & Corner Diamonds',
    ar: 'النمط 2 — الورق الكريمي الفاخر بزوايا ذهبية',
  },
  'tpl-navy-header': {
    en: 'Style 3 — Navy Header Banner',
    ar: 'النمط 3 — الترويسة الكحلية الملكية',
  },
  'tpl-side-ribbon': {
    en: 'Style 4 — Navy Vertical Side Ribbon',
    ar: 'النمط 4 — الشريط الجانبي الكحلي العمودي',
  },
  'tpl-guilloche-wave': {
    en: 'Style 5 — Guilloche Ornamental Wave Border',
    ar: 'النمط 5 — الإطار الزخرفي المتموج (أزرق وذهبي)',
  },
  'tpl-minimal-watermark': {
    en: 'Style 6 — Minimal Clean Watermark',
    ar: 'النمط 6 — الإطار البسيط مع العلامة المائية',
  },
}

/** Maps legacy stored template IDs to the new 6-style set without breaking existing records. */
export function resolveCertificateTemplateStyle(templateId?: string | null): CertificateTemplateStyleId {
  switch (templateId) {
    case 'tpl-parchment-gold':
    case 'tpl-accredited':
      return 'tpl-parchment-gold'
    case 'tpl-navy-header':
      return 'tpl-navy-header'
    case 'tpl-side-ribbon':
      return 'tpl-side-ribbon'
    case 'tpl-guilloche-wave':
      return 'tpl-guilloche-wave'
    case 'tpl-minimal-watermark':
      return 'tpl-minimal-watermark'
    case 'tpl-classic-frame':
    case 'tpl-controlled':
    default:
      return 'tpl-classic-frame'
  }
}

export function getCertificateTemplateOptionLabel(
  templateId: string,
  fallbackName: string,
  uiLanguage: CertificateLanguage,
): string {
  if (templateId in CERTIFICATE_TEMPLATE_LABELS) {
    return CERTIFICATE_TEMPLATE_LABELS[templateId as CertificateTemplateStyleId][uiLanguage]
  }
  return fallbackName
}

/** Formats a Date as DD.MM.YYYY in Western digits, matching official CASCO certificate typography. */
export function formatDotDate(date: Date): string {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '—'
  const day = String(date.getDate()).padStart(2, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const year = String(date.getFullYear())
  return `${day}.${month}.${year}`
}

/** Computes annual certificate validity date (1 year minus 1 day from effective date, capped at cycle expiry). */
export function getAnnualValidityDate(effectiveDate: Date, cycleEndDate: Date): Date {
  if (!(effectiveDate instanceof Date) || Number.isNaN(effectiveDate.getTime())) return cycleEndDate
  const annual = new Date(
    effectiveDate.getFullYear() + 1,
    effectiveDate.getMonth(),
    effectiveDate.getDate() - 1,
  )
  if (cycleEndDate instanceof Date && !Number.isNaN(cycleEndDate.getTime()) && cycleEndDate < annual) {
    return cycleEndDate
  }
  return annual
}

/** Computes whole certification cycle years between initial/effective date and cycle end date (default 3). */
export function getCertificationCycleYears(effectiveDate: Date, cycleEndDate: Date): number {
  if (
    !(effectiveDate instanceof Date) ||
    Number.isNaN(effectiveDate.getTime()) ||
    !(cycleEndDate instanceof Date) ||
    Number.isNaN(cycleEndDate.getTime())
  ) {
    return 3
  }
  const diffDays = (cycleEndDate.getTime() - effectiveDate.getTime()) / (1000 * 60 * 60 * 24)
  const years = Math.round((diffDays + 2) / 365.25)
  return Math.max(1, years || 3)
}

export function englishIndefiniteArticle(phrase: string): 'a' | 'an' {
  const first = phrase.trim().charAt(0).toLowerCase()
  return ['a', 'e', 'i', 'o', 'u'].includes(first) ? 'an' : 'a'
}

export interface CertificateLocalizedCopy {
  sampleNotice: string
  registrationTitle: string
  clientLogoTitle: string
  clientLogoOptional: string
  siteOfficePrefix: string
  certificateNoPrefix: string
  iafCodePrefix: string
  issueDateLabel: string
  validityDateLabel: string
  initialIssueDateLabel: string
  cycleEndDateLabel: string
  cycleYearsUnit: (years: number) => string
  revisionAndDatePrefix: string
  scanToVerify: string
  pageOneOfOne: string
  attestation: (systemName: string, issuerBrand: string) => string
  validityCondition: (standardCode: string, issuerBrand: string) => string
}

export const CERTIFICATE_COPY: Record<CertificateLanguage, CertificateLocalizedCopy> = {
  en: {
    sampleNotice: 'SAMPLE · NOT A VALID CERTIFICATE',
    registrationTitle: 'CERTIFICATE OF REGISTRATION',
    clientLogoTitle: 'AUDIT CLIENT LOGO',
    clientLogoOptional: 'optional',
    siteOfficePrefix: 'Site office:',
    certificateNoPrefix: 'Certificate No:',
    iafCodePrefix: 'IAF code:',
    issueDateLabel: 'Certificate Issue Date',
    validityDateLabel: 'Certificate Validity Date',
    initialIssueDateLabel: 'Initial Issue Date',
    cycleEndDateLabel: 'Certification Cycle / End Date',
    cycleYearsUnit: (years) => `${years} ${years === 1 ? 'Year' : 'Years'}`,
    revisionAndDatePrefix: 'Certificate Revision Number and Date:',
    scanToVerify: 'Scan to verify',
    pageOneOfOne: 'Page 1 of 1',
    attestation: (systemName, issuerBrand) => {
      const sys = systemName.trim() || 'Management System'
      const brand = issuerBrand.trim() || 'CASCO'
      return `The above mentioned organization has implemented and applies ${englishIndefiniteArticle(sys)} ${sys} within the scope specified below, and its conformity with the relevant standard has been certified by ${brand}.`
    },
    validityCondition: (standardCode, issuerBrand) =>
      `This certificate is valid as long as the organization fulfils the requirements of ${standardCode} and the certification agreement with ${issuerBrand.trim() || 'CASCO'}.`,
  },
  ar: {
    sampleNotice: 'نموذج · ليست شهادة سارية',
    registrationTitle: 'شهادة تسجيل',
    clientLogoTitle: 'شعار عميل التدقيق',
    clientLogoOptional: 'اختياري',
    siteOfficePrefix: 'مكتب الموقع:',
    certificateNoPrefix: 'رقم الشهادة:',
    iafCodePrefix: 'رمز IAF:',
    issueDateLabel: 'تاريخ إصدار الشهادة',
    validityDateLabel: 'تاريخ انتهاء صلاحية الشهادة',
    initialIssueDateLabel: 'تاريخ الإصدار الأول',
    cycleEndDateLabel: 'دورة الشهادة / تاريخ انتهائها',
    cycleYearsUnit: (years) => (years === 1 ? 'سنة واحدة' : years === 2 ? 'سنتان' : `${years} سنوات`),
    revisionAndDatePrefix: 'رقم مراجعة الشهادة وتاريخها:',
    scanToVerify: 'امسح للتحقق',
    pageOneOfOne: 'صفحة 1 من 1',
    attestation: (systemName, issuerBrand) => {
      const sys = systemName.trim() || 'نظام الإدارة'
      const rawBrand = issuerBrand.trim()
      const brand = !rawBrand || rawBrand.toUpperCase() === 'CASCO' ? 'كاسكو' : rawBrand
      return `قامت المنشأة المذكورة أعلاه بتطبيق ${sys} ضمن النطاق المحدد أدناه، وقد منحتها ${brand} شهادة المطابقة للمواصفة ذات العلاقة.`
    },
    validityCondition: (standardCode, issuerBrand) => {
      const rawBrand = issuerBrand.trim()
      const brand = !rawBrand || rawBrand.toUpperCase() === 'CASCO' ? 'كاسكو' : rawBrand
      return `تظل هذه الشهادة سارية طالما استوفت المنشأة متطلبات ${standardCode} والتزمت باتفاقية منح الشهادة مع ${brand}.`
    },
  },
}
