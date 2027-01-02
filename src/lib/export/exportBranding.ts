import i18n from '@/i18n'
import { getCabProfile, type CabProfile } from '@/lib/api/cabApi'
import { getOrganizationProfile, type OrganizationProfileData } from '@/lib/api/organizationProfileApi'
import { getAuthSession, getAuthToken, isAuditClientSession } from '@/lib/authStorage'
import { savedCityName } from '@/lib/governorates'
import { resolvePublicAssetUrl } from '@/lib/publicAssetUrl'
import { currentZone, isoToday } from '@/lib/timeZone'

export interface ResolvedExportBranding {
  lang: 'ar' | 'en'
  portal: 'client' | 'cab'
  /** Organization or CAB display name shown under the document/table title. */
  owner: string
  /** Short slug-safe owner label for filenames: iCASCO_<screen>_<ownerSlug>_<date>. */
  ownerFileLabel: string
  /** Exported-by display text (e.g. "CASCO · OWNER" or "iCasco CAB Admin · CAB Admin"). */
  exportedBy: string
  /** Absolute URL to the CAB's branding logo if available, otherwise iCASCO's logo. */
  logoUrl: string
  /** CAB legal/trading name when known. */
  cabName: string
  /** CAB address & accreditation subtitle for document headers. */
  cabSubtitle: string
}

let cachedToken: string | null = null
let cachedCab: CabProfile | null = null
let cachedOrg: OrganizationProfileData | null = null
let inflightCab: Promise<CabProfile | null> | null = null
let inflightOrg: Promise<OrganizationProfileData | null> | null = null

export type CabLetterhead = Partial<Pick<CabProfile, 'mainOfficeAddress' | 'city' | 'accreditationBody' | 'registrationNumber'>>

/** The line under the CAB's name: address, accreditation and registration number. */
export const cabSubtitleOf = (cab: CabLetterhead | null | undefined, lang: 'ar' | 'en'): string =>
  [
    cab?.mainOfficeAddress || cab?.city || '',
    cab?.accreditationBody ? `${lang === 'ar' ? 'اعتماد' : 'Accreditation'}: ${cab.accreditationBody}` : '',
    cab?.registrationNumber ? `${lang === 'ar' ? 'سجل' : 'Reg.'}: ${cab.registrationNumber}` : '',
  ].filter(Boolean).join(' · ')

export function defaultIcascoLogoUrl(): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  return `${origin}/icasco-logo.png`
}

function roleLabel(rawRole: string | undefined, lang: 'ar' | 'en'): string {
  const upper = (rawRole ?? '').trim().toUpperCase()
  const mapAr: Record<string, string> = {
    OWNER: 'مالك الحساب',
    CAB_ADMIN: 'مسؤول جهة المنح',
    ADMIN: 'مسؤول',
    AUDITOR: 'مدقق',
    LEAD_AUDITOR: 'مدقق رئيسي',
    REVIEWER: 'مراجع فني',
    MEMBER: 'عضو',
  }
  const mapEn: Record<string, string> = {
    OWNER: 'OWNER',
    CAB_ADMIN: 'CAB Admin',
    ADMIN: 'Admin',
    AUDITOR: 'Auditor',
    LEAD_AUDITOR: 'Lead Auditor',
    REVIEWER: 'Technical Reviewer',
    MEMBER: 'Member',
  }
  if (!upper) return ''
  return (lang === 'ar' ? mapAr[upper] : mapEn[upper]) ?? upper.replace(/_/g, ' ')
}

function sanitizeFileSegment(value: string): string {
  const cleaned = value
    .trim()
    // eslint-disable-next-line no-control-regex -- control characters are not allowed in file names
    .replace(/[<>:"/\\|?*\u0000-\u001F]+/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
  return cleaned.slice(0, 40) || 'iCASCO'
}

async function ensureBrandingHydrated(): Promise<void> {
  const token = getAuthToken()
  if (!token) return
  if (cachedToken !== token) {
    cachedToken = token
    cachedCab = null
    cachedOrg = null
    inflightCab = null
    inflightOrg = null
  }

  if (isAuditClientSession()) {
    if (!cachedOrg) {
      inflightOrg ??= getOrganizationProfile()
        .then((org) => {
          cachedOrg = org
          return org
        })
        .catch(() => null)
        .finally(() => {
          inflightOrg = null
        })
      await inflightOrg
    }
    return
  }

  if (!cachedCab) {
    inflightCab ??= getCabProfile()
      .then(async ({ cab }) => {
        cachedCab = { ...cab, city: await savedCityName(cab.country, cab.city) }
        return cachedCab
      })
      .catch(() => null)
      .finally(() => {
        inflightCab = null
      })
    await inflightCab
  }
}

/** The current date and time in the CAB's time zone, with its name. */
export function exportTimestamp(lang: 'ar' | 'en'): string {
  const formatted = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date())
  return `${formatted} (${currentZone()})`
}

/** Standardized filename: iCASCO_<screen>_<owner>_<YYYY-MM-DD>.<ext> */
export function buildUnifiedExportFileName(
  fileBase: string,
  ownerLabel: string,
  ext: 'xlsx' | 'pdf',
): string {
  const cleanBase = sanitizeFileSegment(
    fileBase
      .replace(/\.(csv|xlsx|pdf|html)$/i, '')
      .replace(/^icasco[-_]?/i, ''),
  )
  const cleanOwner = sanitizeFileSegment(ownerLabel)
  const dateIso = isoToday()
  return `iCASCO_${cleanBase}_${cleanOwner}_${dateIso}.${ext}`
}

export async function resolveExportBranding(overrides?: {
  lang?: 'ar' | 'en'
  owner?: string
  logoUrl?: string
  cabName?: string
  cabSubtitle?: string
}): Promise<ResolvedExportBranding> {
  await ensureBrandingHydrated()

  const lang: 'ar' | 'en' =
    overrides?.lang ?? (i18n.language?.toLowerCase().startsWith('ar') ? 'ar' : 'en')
  const session = getAuthSession()
  const isClient = isAuditClientSession(session)

  const userName =
    session?.user?.fullName?.trim() ||
    cachedOrg?.profile?.organizationName?.trim() ||
    cachedCab?.tradingBrandName?.trim() ||
    cachedCab?.legalEntityName?.trim() ||
    session?.user?.email?.split('@')[0] ||
    'iCASCO'
  const role = roleLabel(session?.user?.role?.name ?? session?.role?.name, lang)
  const exportedBy = role ? `${userName} · ${role}` : userName

  const rawCabName =
    overrides?.cabName?.trim() ||
    cachedCab?.tradingBrandName?.trim() ||
    cachedCab?.legalEntityName?.trim() ||
    'iCASCO'

  const rawClientName =
    cachedOrg?.profile?.organizationName?.trim() ||
    cachedOrg?.profile?.tradeName?.trim() ||
    session?.organization?.name?.trim() ||
    userName

  const ownerName = overrides?.owner?.trim()
    ? overrides.owner.trim()
    : isClient
      ? lang === 'ar'
        ? `عميل التدقيق: ${rawClientName} · بوابة عميل التدقيق`
        : `Audit Client: ${rawClientName} · Audit Client Portal`
      : lang === 'ar'
        ? `جهة منح الشهادات: ${rawCabName} · بوابة الـ CAB`
        : `Certification Body: ${rawCabName} · CAB Portal`

  const ownerShort = overrides?.owner?.trim() || (isClient ? rawClientName : rawCabName)

  const resolvedCabLogo =
    overrides?.logoUrl ||
    resolvePublicAssetUrl(cachedCab?.logoUrl) ||
    resolvePublicAssetUrl(cachedOrg?.profile?.logoUrl) ||
    defaultIcascoLogoUrl()

  return {
    lang,
    portal: isClient ? 'client' : 'cab',
    owner: ownerName,
    ownerFileLabel: ownerShort,
    exportedBy,
    logoUrl: resolvedCabLogo,
    cabName: rawCabName,
    cabSubtitle: overrides?.cabSubtitle ?? cabSubtitleOf(cachedCab, lang),
  }
}
