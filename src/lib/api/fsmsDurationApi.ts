import { authorizedRequest } from '@/lib/api/authorizedClient'

export interface FsmsCategoryInfo {
  code: string
  cluster: string
  td: number
  th: number
  nameEn: string
  nameAr: string
}

export const FSMS_CATEGORIES_LIST: FsmsCategoryInfo[] = [
  { code: 'AI',   cluster: 'A', td: 1.0, th: 0.25, nameEn: 'Farming of animals (meat/milk/eggs/honey)', nameAr: 'تربية الحيوانات (لحوم/ألبان/بيض/عسل)' },
  { code: 'AII',  cluster: 'A', td: 1.0, th: 0.25, nameEn: 'Farming of fish and seafood',               nameAr: 'تربية الأسماك والأحياء البحرية' },
  { code: 'BI',   cluster: 'B', td: 1.0, th: 0.25, nameEn: 'Farming — plants (other than grains)',      nameAr: 'زراعة ومناولة النباتات (غير الحبوب)' },
  { code: 'BII',  cluster: 'B', td: 1.0, th: 0.25, nameEn: 'Farming — grains and pulses',               nameAr: 'زراعة ومناولة الحبوب والبقول' },
  { code: 'BIII', cluster: 'B', td: 1.0, th: 0.25, nameEn: 'Pre-process handling of plant products',    nameAr: 'مناولة المنتجات النباتية قبل التصنيع' },
  { code: 'CO',   cluster: 'C', td: 2.0, th: 0.50, nameEn: 'Animal — primary conversion',               nameAr: 'التحويل الأولي للحيوانات' },
  { code: 'CI',   cluster: 'C', td: 2.0, th: 0.50, nameEn: 'Processing of perishable animal products',  nameAr: 'تصنيع المنتجات الحيوانية سريعة التلف' },
  { code: 'CII',  cluster: 'C', td: 2.0, th: 0.50, nameEn: 'Processing of perishable plant products',   nameAr: 'تصنيع المنتجات النباتية سريعة التلف' },
  { code: 'CIII', cluster: 'C', td: 2.0, th: 0.50, nameEn: 'Processing of perishable mixed products',   nameAr: 'تصنيع المنتجات المختلطة سريعة التلف' },
  { code: 'CIV',  cluster: 'C', td: 2.0, th: 0.50, nameEn: 'Processing of ambient stable products',     nameAr: 'تصنيع المنتجات المستقرة بدرجة حرارة الغرفة' },
  { code: 'D',    cluster: 'D', td: 1.0, th: 0.50, nameEn: 'Feed and animal food processing',           nameAr: 'تصنيع الأعلاف وأغذية الحيوانات' },
  { code: 'E',    cluster: 'E', td: 1.5, th: 0.50, nameEn: 'Catering / food service',                   nameAr: 'التموين وخدمات الطعام' },
  { code: 'FI',   cluster: 'F', td: 1.0, th: 0.50, nameEn: 'Retail / wholesale',                        nameAr: 'البيع بالتجزئة والجملة' },
  { code: 'FII',  cluster: 'F', td: 1.0, th: 0.50, nameEn: 'Brokering / trading',                       nameAr: 'الوساطة والتجارة' },
  { code: 'G',    cluster: 'G', td: 1.5, th: 0.25, nameEn: 'Transport and storage services',            nameAr: 'خدمات النقل والتخزين' },
  { code: 'H',    cluster: 'H', td: 1.5, th: 0.25, nameEn: 'Services',                                  nameAr: 'الخدمات المساندة' },
  { code: 'I',    cluster: 'I', td: 1.5, th: 0.50, nameEn: 'Production of packaging material',          nameAr: 'إنتاج مواد التعبئة والتغليف' },
  { code: 'J',    cluster: 'J', td: 1.5, th: 0.50, nameEn: 'Equipment',                                 nameAr: 'المعدات' },
  { code: 'K',    cluster: 'K', td: 2.0, th: 0.50, nameEn: 'Chemical and bio-chemical',                 nameAr: 'المواد الكيميائية والبيوكيميائية' },
]

export interface FsmsFteBreakdown {
  mainShift: number
  seasonal: number
  nonProduction: number
}

export interface FsmsSiteInput {
  branchId?: string | null
  name?: string | null
  isCentral: boolean
  fte: number
  studies?: number
  categories?: string[]
}

export interface FsmsDurationPayload {
  foodCategories: string[]
  studies: number
  fte?: FsmsFteBreakdown
  fteEmployees?: number
  fsscVersion?: 'V6' | 'V7'
  integrationReductionPct?: number
  integrationReductionJustification?: string | null
  reheatingOnly?: boolean
  sites?: FsmsSiteInput[]
}

export interface FsmsMultiSiteBreakdown {
  totalSites: number
  satelliteCount: number
  samplingPermitted: boolean
  ruleApplied: string
  sampleSize: number
  randomSampleMin: number
  centralSiteName: string
  centralDays: number
  totalMultiSiteDays: number
  sites: Array<{
    branchId: string | null
    name: string
    isCentral: boolean
    sampled: boolean
    fte: number
    auditDays: number
  }>
}

export interface FsmsDurationResult {
  standard: string
  normativeReference: string
  foodCategories: string[]
  governingCategory: string
  governingCluster: string
  studies: number
  fte: FsmsFteBreakdown & { total: number }
  fteTotal: number
  TD: number
  tHUnit: number
  TH: number
  TFTE: number
  dsBeforeReduction: number
  integrationReductionPct: number
  integrationReductionJustification: string | null
  R: number
  dsRaw: number
  singleSiteDs: number
  initialAuditDays: number
  minOperationalDays: number
  minimumDays: number
  surveillanceDays: number
  recertificationDays: number
  multiSite: FsmsMultiSiteBreakdown | null
  justifications: Array<{
    clause: string
    type: string
    message: string
    percent?: number
    days?: number
  }>
}

export function previewFsmsDuration(payload: FsmsDurationPayload): Promise<FsmsDurationResult> {
  return authorizedRequest('/cab/fsms-duration/preview', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}
