import { FSMS_CATEGORIES_LIST } from '@/lib/api/fsmsDurationApi'
import { IAF_CODES_LIST } from '@/lib/iafCodes'

export type SpecQuestionWidget =
  | 'DEFAULT'
  | 'IAF_SELECT'
  | 'FSMS_CATEGORY_SUBCATEGORY'
  | 'SELECT'
  | 'MULTI_SELECT'
  | 'TEXT_AND_DATE'
  | 'MD9_FAMILY_TECHNICAL_AREAS'

export interface LocalizedOption {
  value: string
  en: string
  ar: string
}

export const PRODUCTION_SEASONALITY_OPTIONS: LocalizedOption[] = [
  { value: 'Year-round', en: 'Year-round', ar: 'طوال العام' },
  { value: 'Seasonal', en: 'Seasonal', ar: 'موسمي' },
]

export const MD9_DESIGN_MANUFACTURE_OPTIONS: LocalizedOption[] = [
  { value: 'Design', en: 'Design', ar: 'تصميم' },
  {
    value: "Manufacture to another party's design",
    en: "Manufacture to another party's design",
    ar: 'تصنيع وفق تصميم طرف آخر',
  },
  { value: 'Both', en: 'Both', ar: 'كلاهما (تصميم وتصنيع)' },
]

export const MD9_STERILIZATION_OPTIONS: LocalizedOption[] = [
  { value: 'In-house', en: 'In-house', ar: 'داخلي (داخل المنشأة)' },
  { value: 'External', en: 'External', ar: 'خارجي (لدى طرف خارجي)' },
  { value: 'No sterilization', en: 'No sterilization', ar: 'لا يوجد تعقيم' },
]

export const MD9_DEVICE_TYPES_OPTIONS: LocalizedOption[] = [
  { value: 'Sterile', en: 'Sterile', ar: 'معقمة (Sterile)' },
  { value: 'Active', en: 'Active', ar: 'نشطة (Active)' },
  { value: 'Implantable', en: 'Implantable', ar: 'قابلة للزرع (Implantable)' },
  { value: 'Non-active', en: 'Non-active', ar: 'غير نشطة (Non-active)' },
  { value: 'IVD', en: 'IVD', ar: 'تشخيص مخبري (IVD)' },
]

/** Official IAF MD 9 Annex A (Table A.1) Medical Device Technical Areas. */
export const MD9_TECHNICAL_AREAS: LocalizedOption[] = [
  {
    value: 'Non-active medical devices',
    en: 'Non-active medical devices',
    ar: 'الأجهزة الطبية غير النشطة',
  },
  {
    value: 'Active (non-implantable) medical devices',
    en: 'Active (non-implantable) medical devices',
    ar: 'الأجهزة الطبية النشطة (غير القابلة للزرع)',
  },
  {
    value: 'Active implantable medical devices',
    en: 'Active implantable medical devices',
    ar: 'الأجهزة الطبية النشطة القابلة للزرع',
  },
  {
    value: 'In vitro diagnostic medical devices (IVD)',
    en: 'In vitro diagnostic medical devices (IVD)',
    ar: 'أجهزة التشخيص المخبري (IVD)',
  },
  {
    value: 'Sterilization methods for medical devices',
    en: 'Sterilization methods for medical devices',
    ar: 'طرق تعقيم الأجهزة الطبية',
  },
  {
    value: 'Devices incorporating specific substances / technologies',
    en: 'Devices incorporating specific substances / technologies',
    ar: 'الأجهزة المتضمنة مواد أو تقنيات خاصة (دوائية / أنسجة حيوية / نانوية)',
  },
  {
    value: 'Parts or services for medical devices',
    en: 'Parts or services for medical devices',
    ar: 'أجزاء أو خدمات مخصّصة للأجهزة الطبية',
  },
]

/** ISO 22003-1:2022 main food-chain clusters (Category -> Subcategory). */
export const FSMS_MAIN_CLUSTERS: Record<string, { en: string; ar: string }> = {
  A: { en: 'Category A — Farming of Animals', ar: 'الفئة A — تربية الحيوانات والأحياء المائية' },
  B: { en: 'Category B — Farming of Plants', ar: 'الفئة B — زراعة ومناولة النباتات' },
  C: { en: 'Category C — Food Manufacturing', ar: 'الفئة C — تصنيع الأغذية' },
  D: { en: 'Category D — Animal Feed Production', ar: 'الفئة D — إنتاج الأعلاف وأغذية الحيوانات' },
  E: { en: 'Category E — Catering / Food Service', ar: 'الفئة E — التموين وخدمات الطعام' },
  F: { en: 'Category F — Trading, Retail & Wholesale', ar: 'الفئة F — التجارة والبيع بالتجزئة والجملة' },
  G: { en: 'Category G — Transport & Storage', ar: 'الفئة G — خدمات النقل والتخزين' },
  H: { en: 'Category H — Services', ar: 'الفئة H — الخدمات المساندة' },
  I: { en: 'Category I — Packaging Material', ar: 'الفئة I — إنتاج مواد التعبئة والتغليف' },
  J: { en: 'Category J — Equipment', ar: 'الفئة J — المعدات' },
  K: { en: 'Category K — (Bio)Chemicals', ar: 'الفئة K — المواد الكيميائية والبيوكيميائية' },
}

export function getSelectOptionsForQuestion(questionKey: string): LocalizedOption[] {
  switch (questionKey) {
    case 'iso22000.productionSeasonality':
      return PRODUCTION_SEASONALITY_OPTIONS
    case 'iso13485.designOrManufacture':
      return MD9_DESIGN_MANUFACTURE_OPTIONS
    case 'iso13485.sterilizationInHouse':
      return MD9_STERILIZATION_OPTIONS
    case 'iso13485.deviceTypes':
      return MD9_DEVICE_TYPES_OPTIONS
    default:
      return []
  }
}

export function getIafSingleSelectOptions(isAr: boolean): { value: string; label: string }[] {
  return IAF_CODES_LIST.map((item) => ({
    value: `IAF ${item.code} — ${item.en}`,
    label: `IAF ${item.code} — ${isAr ? item.ar : item.en}`,
  }))
}

/** Format ISO 22003-1 option with Category -> Subcategory hierarchy. */
export function formatFsmsHierarchyLabel(code: string, isAr: boolean): string {
  const item = FSMS_CATEGORIES_LIST.find((c) => c.code === code)
  if (!item) return code
  const clusterTitle = isAr
    ? `الفئة ${item.cluster}`
    : `Cat. ${item.cluster}`
  const subName = isAr ? item.nameAr : item.nameEn
  return `${clusterTitle} → ${item.code} — ${subName}`
}

/** Parse Statement of Applicability "version | YYYY-MM-DD" compound string. */
export function parseSoaValue(raw: string): { version: string; dateIso: string } {
  if (!raw || !raw.trim()) return { version: '', dateIso: '' }
  const sepIdx = raw.indexOf('|')
  if (sepIdx === -1) return { version: raw.trim(), dateIso: '' }
  return {
    version: raw.slice(0, sepIdx).trim(),
    dateIso: raw.slice(sepIdx + 1).trim(),
  }
}

export function serializeSoaValue(version: string, dateIso: string): string {
  const v = version.trim()
  const d = dateIso.trim()
  if (!v && !d) return ''
  return `${v} | ${d}`
}

/** Compute clamped number of device families (1..20) from iso13485.deviceFamiliesCount. */
export function resolveDeviceFamilyCount(answers: Record<string, string>): number {
  const parsed = Number.parseInt(answers['iso13485.deviceFamiliesCount'] ?? '', 10)
  if (!Number.isFinite(parsed) || parsed < 1) return 1
  return Math.min(20, parsed)
}

/** Parse per-family technical area selections stored as "Family 1: <area>; Family 2: <area>". */
export function parseFamilyTechnicalAreas(raw: string, familyCount: number): string[] {
  const result = Array.from({ length: familyCount }, () => '')
  if (!raw || !raw.trim()) return result
  const parts = raw.split(';').map((p) => p.trim()).filter(Boolean)
  parts.forEach((part, idx) => {
    if (idx >= familyCount) return
    const colonIdx = part.indexOf(':')
    const val = (colonIdx >= 0 ? part.slice(colonIdx + 1) : part).trim()
    if (MD9_TECHNICAL_AREAS.some((opt) => opt.value === val)) {
      result[idx] = val
    }
  })
  return result
}

export function serializeFamilyTechnicalAreas(selections: string[]): string {
  if (selections.every((s) => !s.trim())) return ''
  return selections
    .map((area, idx) => `Family ${idx + 1}: ${area.trim()}`)
    .join('; ')
}

/** Normalize legacy saved values when loading existing drafts/applications so nothing breaks. */
export function normalizeLoadedSpecAnswer(questionKey: string, rawValue: unknown): string {
  if (rawValue == null) return ''
  const str = String(rawValue).trim()
  if (!str) return ''

  if (questionKey === 'iso22000.productionSeasonality') {
    const low = str.toLowerCase()
    if (low.includes('season') || str.includes('موسم')) return 'Seasonal'
    if (low.includes('year') || str.includes('طوال') || str.includes('سنو')) return 'Year-round'
    return PRODUCTION_SEASONALITY_OPTIONS.some((o) => o.value === str) ? str : 'Year-round'
  }

  if (questionKey === 'iso13485.designOrManufacture') {
    const low = str.toLowerCase()
    if (low === 'true' || low === 'yes' || low === '1') return 'Both'
    if (low === 'false' || low === 'no' || low === '0') return "Manufacture to another party's design"
    return str
  }

  if (questionKey === 'iso13485.sterilizationInHouse') {
    const low = str.toLowerCase()
    if (low === 'true' || low === 'yes' || low === '1') return 'In-house'
    if (low === 'false' || low === 'no' || low === '0') return 'No sterilization'
    return str
  }

  if (questionKey === 'iso9001.mainIafSectorCode') {
    const match = IAF_CODES_LIST.find(
      (item) =>
        item.value === str ||
        item.code === str.padStart(2, '0') ||
        `IAF ${item.code} — ${item.en}` === str,
    )
    if (match) return `IAF ${match.code} — ${match.en}`
  }

  return str
}

/** Validate completion of both simple and compound specification answers. */
export function isSpecAnswerComplete(
  questionKey: string,
  widget: SpecQuestionWidget | undefined,
  answers: Record<string, string>,
): boolean {
  const raw = (answers[questionKey] ?? '').trim()
  if (!raw) return false

  if (widget === 'TEXT_AND_DATE') {
    const { version, dateIso } = parseSoaValue(raw)
    if (!version || !dateIso) return false
    const d = new Date(dateIso)
    return !Number.isNaN(d.getTime())
  }

  if (widget === 'MD9_FAMILY_TECHNICAL_AREAS') {
    const count = resolveDeviceFamilyCount(answers)
    const selections = parseFamilyTechnicalAreas(raw, count)
    return selections.length === count && selections.every((s) => Boolean(s.trim()))
  }

  return true
}
