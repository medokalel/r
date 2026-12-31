import { FOOD_SAFETY_SUBCATEGORIES_LIST } from '@/lib/foodSafetyCategories'

/** Which code list a scheme's accreditation scope is written in; NONE = the scope is the standard itself. */
export type ScopeCodeSystem = 'IAF' | 'FOOD' | 'ENMS' | 'MD9' | 'NONE'
type Text = [en: string, ar: string]
export interface ScopeCodeOption {
  value: string
  label: string
  searchText: string
  /** The category it belongs to; without one it is a row of its own. */
  group?: string
  cluster?: string
}
export interface ScopeCodeGroup {
  value: string
  label: string
}

const SYSTEM_OF_STANDARD: Record<string, ScopeCodeSystem> = {
  22000: 'FOOD', // FSSC 22000 too
  50001: 'ENMS',
  13485: 'MD9',
  27001: 'NONE',
  22301: 'NONE',
}
export const scopeCodeSystem = (schemeName: string): ScopeCodeSystem =>
  SYSTEM_OF_STANDARD[/\b(22000|50001|13485|27001|22301)\b/.exec(schemeName)?.[1] ?? ''] ?? 'IAF'

/** The published source of each list, shown beside the field; not translated. */
export const SCOPE_CODE_SOURCE: Record<ScopeCodeSystem, string> = {
  IAF: 'IAF',
  FOOD: 'ISO 22003-1:2022, Annex A',
  ENMS: 'ISO 50003:2021',
  MD9: 'IAF MD 9, Annex A',
  NONE: '',
}

const FOOD_CLUSTERS: [letters: string, name: Text][] = [
  ['AB', ['Primary production', 'الإنتاج الأولي']],
  ['CD', ['Processing food for humans and animals', 'تصنيع أغذية الإنسان والحيوان']],
  ['E', ['Catering / food service', 'التموين وخدمات تقديم الطعام']],
  ['FG', ['Retail, transport and storage', 'التجزئة والنقل والتخزين']],
  ['H', ['Auxiliary services', 'الخدمات المساندة']],
  ['I', ['Packaging material', 'مواد التعبئة والتغليف']],
  ['J', ['Auxiliary equipment', 'المعدات المساندة']],
  ['K', ['Bio/chemical', 'المواد الكيميائية والحيوية']],
]
/** An accreditation scope splits D and G, which an application and its audit days do not. */
const FOOD_SPLIT: Record<string, [string, Text][]> = {
  D: [
    ['DI', ['Production of feed', 'إنتاج الأعلاف']],
    ['DII', ['Production of animal food', 'إنتاج أغذية الحيوانات']],
  ],
  G: [
    ['GI', ['Transport and storage of perishable food and feed', 'نقل وتخزين الأغذية والأعلاف سريعة التلف']],
    ['GII', ['Transport and storage of ambient stable food and feed', 'نقل وتخزين الأغذية والأعلاف المستقرة في درجة الحرارة المحيطة']],
  ],
}

const ENMS_AREAS: Text[] = [
  ['Industry - light to medium', 'الصناعة - الخفيفة إلى المتوسطة'],
  ['Industry - heavy', 'الصناعة - الثقيلة'],
  ['Buildings', 'المباني'],
  ['Building complexes', 'مجمعات المباني'],
  ['Transport', 'النقل'],
  ['Mining', 'التعدين'],
  ['Agriculture', 'الزراعة'],
  ['Energy supply', 'إمدادات الطاقة'],
]

const ivd = (en: string, ar: string): Text => [
  `Reagents and reagent products, calibrators and control materials: ${en}`,
  `الكواشف ومنتجاتها ومواد المعايرة والضبط: ${ar}`,
]
/** IAF MD 9 names its technical areas without numbering them: "A.1.1/1" is our own id, by position, so never reorder a list. */
const MD9_AREAS: [code: string, name: Text, areas: Text[]][] = [
  ['A.1.1', ['Non-active medical devices', 'الأجهزة الطبية غير النشطة'], [
    ['General non-active, non-implantable medical devices', 'أجهزة طبية عامة غير نشطة وغير قابلة للزرع'],
    ['Non-active implants', 'الغرسات غير النشطة'],
    ['Devices for wound care', 'أجهزة العناية بالجروح'],
    ['Non-active dental devices and accessories', 'أجهزة الأسنان غير النشطة وملحقاتها'],
    ['Non-active medical devices other than specified above', 'أجهزة طبية غير نشطة أخرى غير المذكورة أعلاه'],
  ]],
  ['A.1.2', ['Active medical devices (non-implantable)', 'الأجهزة الطبية النشطة (غير القابلة للزرع)'], [
    ['General active medical devices', 'أجهزة طبية نشطة عامة'],
    ['Devices for imaging', 'أجهزة التصوير'],
    ['Monitoring devices', 'أجهزة المراقبة'],
    ['Devices for radiation therapy and thermo therapy', 'أجهزة العلاج الإشعاعي والعلاج الحراري'],
    ['Active (non-implantable) medical devices other than specified above', 'أجهزة طبية نشطة (غير قابلة للزرع) أخرى غير المذكورة أعلاه'],
  ]],
  ['A.1.3', ['Active implantable medical devices', 'الأجهزة الطبية النشطة القابلة للزرع'], [
    ['General active implantable medical devices', 'أجهزة طبية نشطة عامة قابلة للزرع'],
    ['Implantable medical devices other than specified above', 'أجهزة طبية قابلة للزرع أخرى غير المذكورة أعلاه'],
  ]],
  ['A.1.4', ['In vitro diagnostic medical devices (IVD)', 'الأجهزة الطبية للتشخيص المخبري (IVD)'], [
    ivd('Clinical Chemistry', 'الكيمياء السريرية'),
    ivd('Immunochemistry (Immunology)', 'الكيمياء المناعية (علم المناعة)'),
    ivd('Haematology / Haemostasis / Immunohematology', 'أمراض الدم / الإرقاء / مناعة الدم'),
    ivd('Microbiology', 'الأحياء الدقيقة'),
    ivd('Infectious Immunology', 'مناعة الأمراض المعدية'),
    ivd('Histology / Cytology', 'علم الأنسجة / علم الخلايا'),
    ivd('Genetic Testing', 'الاختبارات الجينية'),
    ['IVD Instruments and software', 'أجهزة وبرمجيات التشخيص المخبري'],
    ['IVD medical devices other than specified above', 'أجهزة تشخيص مخبري أخرى غير المذكورة أعلاه'],
  ]],
  ['A.1.5', ['Sterilization method for medical devices', 'طرق تعقيم الأجهزة الطبية'], [
    ['Ethylene oxide gas sterilization (EOG)', 'التعقيم بغاز أكسيد الإيثيلين (EOG)'],
    ['Moist heat', 'الحرارة الرطبة'],
    ['Aseptic processing', 'المعالجة المعقمة'],
    ['Radiation sterilization (e.g. gamma, x-ray, electron beam)', 'التعقيم بالإشعاع (مثل أشعة غاما والأشعة السينية والحزمة الإلكترونية)'],
    ['Low temperature steam and formaldehyde sterilization', 'التعقيم بالبخار منخفض الحرارة والفورمالدهيد'],
    ['Thermic sterilization with dry heat', 'التعقيم الحراري بالحرارة الجافة'],
    ['Sterilization with hydrogen peroxide', 'التعقيم ببيروكسيد الهيدروجين'],
    ['Sterilization method other than specified above', 'طريقة تعقيم أخرى غير المذكورة أعلاه'],
  ]],
  ['A.1.6', ['Devices incorporating / utilizing specific substances / technologies', 'أجهزة تحتوي على مواد أو تقنيات محددة أو تستخدمها'], [
    ['Medical devices incorporating medicinal substances', 'أجهزة طبية تحتوي على مواد دوائية'],
    ['Medical devices utilizing tissues of animal origin', 'أجهزة طبية تستخدم أنسجة من أصل حيواني'],
    ['Medical devices incorporating derivates of human blood', 'أجهزة طبية تحتوي على مشتقات الدم البشري'],
    ['Medical devices utilizing micromechanics', 'أجهزة طبية تستخدم الميكانيكا الدقيقة'],
    ['Medical devices utilizing nanomaterials', 'أجهزة طبية تستخدم المواد النانوية'],
    ['Medical devices utilizing biological active coatings and/or materials or being wholly or mainly absorbed', 'أجهزة طبية تستخدم طلاءات أو مواد نشطة حيويًا أو يمتصها الجسم كليًا أو في معظمها'],
    ['Medical devices incorporating or utilizing specific substances/technologies/elements, other than specified above', 'أجهزة طبية تحتوي على مواد أو تقنيات أو عناصر محددة أخرى غير المذكورة أعلاه أو تستخدمها'],
  ]],
  ['A.1.7', ['Parts or services', 'الأجزاء أو الخدمات'], [
    ['Raw materials', 'المواد الخام'],
    ['Components', 'المكونات'],
    ['Subassemblies', 'التجميعات الفرعية'],
    ['Calibration services', 'خدمات المعايرة'],
    ['Distribution services', 'خدمات التوزيع'],
    ['Maintenance services', 'خدمات الصيانة'],
    ['Transportation services', 'خدمات النقل'],
    ['Other services', 'خدمات أخرى'],
  ]],
]

/** The list of a scheme that is not on IAF codes. Only options are saved; categories and clusters are for the screen. */
export function scopeCodeList(system: 'FOOD' | 'ENMS' | 'MD9', language: string): { options: ScopeCodeOption[]; groups: ScopeCodeGroup[] } {
  const say = ([en, ar]: Text) => (language.startsWith('ar') ? ar : en)
  const option = (value: string, name: Text, extra?: Partial<ScopeCodeOption>): ScopeCodeOption => ({
    value,
    label: `${value} • ${say(name)}`,
    searchText: name.join(' '),
    ...extra,
  })
  if (system === 'ENMS') return { options: ENMS_AREAS.map((name, index) => option(`0${index + 1}`, name)), groups: [] }
  if (system === 'MD9') {
    return {
      options: MD9_AREAS.flatMap(([group, , areas]) => areas.map((name, index) => option(`${group}/${index + 1}`, name, { group }))),
      groups: MD9_AREAS.map(([value, name]) => ({ value, label: `${value} • ${say(name)}` })),
    }
  }
  const groups = new Map<string, ScopeCodeGroup>()
  const options = FOOD_SAFETY_SUBCATEGORIES_LIST.flatMap((item) => {
    const letter = item.subcategoryCode[0]
    const cluster = say(FOOD_CLUSTERS.find(([letters]) => letters.includes(letter))![1])
    const leaves: [string, Text][] = FOOD_SPLIT[item.subcategoryCode] ?? [[item.subcategoryCode, [item.subcategoryEn, item.subcategoryAr]]]
    if (leaves[0][0] === letter) return [option(letter, leaves[0][1], { cluster })]
    groups.set(letter, { value: letter, label: `${letter} • ${say([item.categoryNameEn, item.categoryNameAr])}` })
    return leaves.map(([code, name]) => option(code, name, { cluster, group: letter }))
  })
  return { options, groups: [...groups.values()] }
}
