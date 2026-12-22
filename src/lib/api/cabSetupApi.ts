/**
 * Controlled lists for the 10-screen CAB setup wizard.
 *
 * Everything here is a frontend-only mock catalog — the backend does not expose
 * lookup endpoints for these yet. Values are stored as IDs (never display
 * labels) so the labels stay localizable, per the deck's implementation rules.
 *
 * TODO: replace each catalog with a real lookup once the backend ships it; the
 * step components read through these helpers and need no changes.
 */

export interface CabSetupOption {
  value: string
  labelKey: string
}

/** Slide 1 — CAB activity. Mirrors the CONFORMITY_ASSESSMENT_BODY sub-options plus Biobank. */
export const CAB_ACTIVITY_OPTIONS: CabSetupOption[] = [
  { value: 'MS_CERTIFICATION_BODY', labelKey: 'cab.setup.activities.msCertificationBody' },
  { value: 'PRODUCT_PROCESS_SERVICE_CERTIFICATION_BODY', labelKey: 'cab.setup.activities.productCertificationBody' },
  { value: 'PERSONNEL_CERTIFICATION_BODY', labelKey: 'cab.setup.activities.personnelCertificationBody' },
  { value: 'INSPECTION_BODY', labelKey: 'cab.setup.activities.inspectionBody' },
  { value: 'TESTING_LABORATORY', labelKey: 'cab.setup.activities.testingLaboratory' },
  { value: 'CALIBRATION_LABORATORY', labelKey: 'cab.setup.activities.calibrationLaboratory' },
  { value: 'MEDICAL_LABORATORY', labelKey: 'cab.setup.activities.medicalLaboratory' },
  { value: 'VALIDATION_VERIFICATION_BODY', labelKey: 'cab.setup.activities.validationVerificationBody' },
  { value: 'PROFICIENCY_TESTING_PROVIDER', labelKey: 'cab.setup.activities.proficiencyTestingProvider' },
  { value: 'REFERENCE_MATERIAL_PRODUCER', labelKey: 'cab.setup.activities.referenceMaterialProducer' },
  { value: 'BIOBANK', labelKey: 'cab.setup.activities.biobank' },
]

/** Slide 1 — year established: current year back to 1900. */
export function getYearEstablishedOptions(): { value: string; label: string }[] {
  const currentYear = new Date().getFullYear()
  const years: { value: string; label: string }[] = []
  for (let year = currentYear; year >= 1900; year -= 1) {
    years.push({ value: String(year), label: String(year) })
  }
  return years
}

/** Slide 2 — location type. */
export const LOCATION_TYPE_OPTIONS: CabSetupOption[] = [
  { value: 'HEAD_OFFICE', labelKey: 'cab.setup.locationTypes.headOffice' },
  { value: 'BRANCH', labelKey: 'cab.setup.locationTypes.branch' },
  { value: 'CRITICAL_LOCATION', labelKey: 'cab.setup.locationTypes.criticalLocation' },
  { value: 'LABORATORY', labelKey: 'cab.setup.locationTypes.laboratory' },
  { value: 'INSPECTION_OFFICE', labelKey: 'cab.setup.locationTypes.inspectionOffice' },
  { value: 'REMOTE_OFFICE', labelKey: 'cab.setup.locationTypes.remoteOffice' },
]

/** Slide 3 — overall accreditation status. */
export const ACCREDITATION_STATUS_OPTIONS: CabSetupOption[] = [
  { value: 'ACCREDITED', labelKey: 'cab.setup.accreditationStatus.options.accredited' },
  { value: 'APPLICANT', labelKey: 'cab.setup.accreditationStatus.options.applicant' },
  { value: 'UNACCREDITED', labelKey: 'cab.setup.accreditationStatus.options.unaccredited' },
]

/** Slide 4 — accreditation bodies. Full Global ACI MRA Signatories directory (129 Full Members) plus Other. */
export const ACCREDITATION_BODY_OPTIONS: { value: string; label: string }[] = [
  { value: 'GAC', label: 'GAC — Gulf Cooperation Council Accreditation Center' },
  { value: 'EGAC', label: 'EGAC — Egyptian Accreditation Council' },
  { value: 'UKAS', label: 'UKAS — United Kingdom Accreditation Service' },
  { value: 'DAKKS', label: 'DAkkS — Deutsche Akkreditierungsstelle GmbH' },
  { value: 'ANAB', label: 'ANAB — ANSI National Accreditation Board' },
  { value: 'COFRAC', label: 'COFRAC — Comite Francais d’Accreditation' },
  { value: 'SAC', label: 'SAC — Singapore Accreditation Council' },
  { value: 'JAS_ANZ', label: 'JAS-ANZ — Joint Accreditation System of Australia and New Zealand' },
  { value: 'A2LA', label: 'A2LA — American Association for Laboratory Accreditation' },
  { value: 'AA', label: 'AA — Akkreditierung Austria' },
  { value: 'AAC_ANALITICA', label: 'AAC Analitica — Association of Analytical Centers Analitica' },
  { value: 'ACCREDIA', label: 'ACCREDIA — Ente Italiano di Accreditamento' },
  { value: 'ACD', label: 'ACD — Accreditation Canada Diagnostics' },
  { value: 'ACFS', label: 'ACFS — National Bureau of Agricultural Commodity and Food Standards' },
  { value: 'AIHA_LAP', label: 'AIHA-LAP — AIHA Laboratory Accreditation Programs, LLC' },
  { value: 'ALGERAC', label: 'ALGERAC — Algerian Accreditation Body' },
  { value: 'AOSC', label: 'AOSC — Accreditation Office for Standards Conformity Assessment Capacity' },
  { value: 'ATS', label: 'ATS — Accreditation Body of Serbia' },
  { value: 'AZAK', label: 'AZAK — Azerbaijan Accreditation Center' },
  { value: 'BAB', label: 'BAB — Bangladesh Accreditation Board' },
  { value: 'BAS', label: 'BAS — Executive Agency Bulgarian Accreditation Service' },
  { value: 'BATA', label: 'BATA — Institute for Accreditation of Bosnia and Herzegovina' },
  { value: 'BELAC', label: 'BELAC — Belgian Accreditation Body' },
  { value: 'BLA', label: 'BLA — Bureau of Laboratory Accreditation, Department of Science Service, Ministry of Higher Education, Science, Research and Innovation' },
  { value: 'BLQS', label: 'BLQS — The Bureau of Laboratory Quality Standards, Department of Medical Sciences, Ministry of Public Health, Thailand' },
  { value: 'BOA', label: 'BoA — National Accreditation Bureau' },
  { value: 'CAEQ', label: 'CAEQ — Committee on Accreditation for Evaluation of Quality' },
  { value: 'CAI', label: 'CAI — Czech Accreditation Institute' },
  { value: 'CALA', label: 'CALA — Canadian Association for Laboratory Accreditation Inc.' },
  { value: 'CANAC', label: 'CANAC — Cambodian Accreditation National Council - General Department of Accreditation of Cambodia' },
  { value: 'CGCRE', label: 'CGCRE — General Coordination for Accreditation' },
  { value: 'CNA', label: 'CNA — National Accreditation Council' },
  { value: 'CNAS', label: 'CNAS — China National Accreditation Service for Conformity Assessment' },
  { value: 'CYSAB', label: 'CYSAB — Cyprus Accreditation Body - Cyprus Organization for the Promotion of Quality' },
  { value: 'DANAK', label: 'DANAK — Danish Accreditation Fund' },
  { value: 'DPA', label: 'DPA — Drejtoria e Përgjithshme e Akreditimit' },
  { value: 'DSM', label: 'DSM — Department of Standards Malaysia' },
  { value: 'DTA_IBA', label: 'DTA-IBA — Dirección Técnica de Acreditació del Instituto Boliviano de Acreditación' },
  { value: 'EAS', label: 'EAS — Ethiopian Accreditation Service' },
  { value: 'ECA', label: 'ECA — Ente Costarricense de Acreditación' },
  { value: 'EIAC', label: 'EIAC — Emirates International Accreditation Center' },
  { value: 'EMA', label: 'EMA — Entidad Mexicana de Acreditación' },
  { value: 'ENAC', label: 'ENAC — Entidad Nacional de Acreditacion' },
  { value: 'ENAS', label: 'ENAS — Ministry of Industry & Advanced Technology (MoIAT) - Emirates National Accreditation System (ENAS)' },
  { value: 'ESYD', label: 'ESYD — Hellenic Accreditation System' },
  { value: 'EVS', label: 'EVS — Non-Profit Association Estonian Centre for Standardisation and Accreditation' },
  { value: 'FDAS', label: 'FDAS — Federation for Development of Accreditation Services' },
  { value: 'FINAS', label: 'FINAS — Finnish Accreditation Service' },
  { value: 'GAB', label: 'GAB — Global Accreditation Bureau' },
  { value: 'GEOAC', label: 'GEOAC — Georgian Accreditation Center - The Unified National Body of Accreditation' },
  { value: 'HAA', label: 'HAA — Croatian Accreditation Agency' },
  { value: 'HKAS', label: 'HKAS — Hong Kong Accreditation Service' },
  { value: 'IACLD', label: 'IACLD — Iranian Association of Clinical Laboratory Doctors' },
  { value: 'IAJAPAN', label: 'IAJapan — International Accreditation Japan' },
  { value: 'IANZ', label: 'IANZ — International Accreditation New Zealand' },
  { value: 'IARNM', label: 'IARNM — Institute for Accreditation of the Republic of North Macedonia' },
  { value: 'IAS', label: 'IAS — International Accreditation Service' },
  { value: 'INAB', label: 'INAB — Irish National Accreditation Board' },
  { value: 'INACAL', label: 'INACAL — National Institute of Quality -Accreditation Directorate' },
  { value: 'INN', label: 'INN — Instituto Nacional de Normalizacion' },
  { value: 'IOAS', label: 'IOAS — IOAS Inc.' },
  { value: 'IPAC', label: 'IPAC — Portuguese Institute for Accreditation' },
  { value: 'IQAS', label: 'IQAS — International Quality and Accreditation Services Pvt. Ltd.' },
  { value: 'ISAC', label: 'ISAC — Icelandic Service for Accreditation' },
  { value: 'ISMS_AC', label: 'ISMS-AC — ISMS Accreditation Center' },
  { value: 'ISRAC', label: 'ISRAC — Israel Laboratory Accreditation Authority' },
  { value: 'JAB', label: 'JAB — Japan Accreditation Board' },
  { value: 'JANAAC', label: 'JANAAC — Jamaica National Agency for Accreditation' },
  { value: 'JAS_AFF', label: 'JAS-AFF — Japan Accreditation Service for agriculture, forestry and fisheries' },
  { value: 'JAS_AU', label: 'JAS-AU — Jordan Accreditation and Standardization System - Accreditation Unit' },
  { value: 'KAB', label: 'KAB — Korea Accreditation Board' },
  { value: 'KAN', label: 'KAN — National Accreditation Body of Indonesia' },
  { value: 'KCA', label: 'KCA — Kyrgyz Centre of Accreditation under the Ministry of Economy and Commerce of the Kyrgyz Republic' },
  { value: 'KENAS', label: 'KENAS — Kenya Accreditation Service' },
  { value: 'KOLAS', label: 'KOLAS — Korea Laboratory Accreditation Scheme' },
  { value: 'LATAK', label: 'LATAK — Lithuanian Accreditation and Standardization Agency' },
  { value: 'LNAB', label: 'LNAB — Latvian National Accreditation Bureau' },
  { value: 'MAURITAS', label: 'MAURITAS — Mauritius Accreditation Service' },
  { value: 'MNAA', label: 'MNAA — Mongolian National Authority for Accreditation' },
  { value: 'MOLDAC', label: 'MOLDAC — National Accreditation Centre of the Republic of Moldova' },
  { value: 'NA_MD', label: 'NA-MD — Norwegian Accreditation' },
  { value: 'NAAU', label: 'NAAU — National Accreditation Agency of Ukraine' },
  { value: 'NABCB', label: 'NABCB — National Accreditation Board for Certification Bodies' },
  { value: 'NABL', label: 'NABL — National Accreditation Board for Testing & Calibration Laboratories' },
  { value: 'NAC_US', label: 'NAC-US — NAC National Accreditation Center LLC' },
  { value: 'NACI', label: 'NACI — National Accreditation Center of Iran' },
  { value: 'NAH', label: 'NAH — National Accreditation Authority' },
  { value: 'NATA', label: 'NATA — National Association of Testing Authorities, Australia' },
  { value: 'NCA', label: 'NCA — National Center of Accreditation' },
  { value: 'NIER', label: 'NIER — National Institute of Environmental Research' },
  { value: 'NINAS', label: 'NiNAS — Nigeria National Accreditation System' },
  { value: 'NVLAP', label: 'NVLAP — National Voluntary Laboratory Accreditation Program' },
  { value: 'OAA', label: 'OAA — Organismo Argentino de Acreditacion' },
  { value: 'ODAC', label: 'ODAC — Organismo Dominicano de Acreditación' },
  { value: 'OGA', label: 'OGA — Oficina Guatemalteca de Acreditaciôn' },
  { value: 'OHAC', label: 'OHAC — Organismo Hondureño De Acreditación' },
  { value: 'OLAS', label: 'OLAS — Office Luxembourgeois d’Accreditation et de Surveillance' },
  { value: 'ONA', label: 'ONA — Oficina Nacional de Acreditación' },
  { value: 'ONA_PY', label: 'ONA-PY — National Accreditation Body' },
  { value: 'ONAC', label: 'ONAC — Organismo Nacional de Acreditación de Colombia' },
  { value: 'OSA', label: 'OSA — Organismo Salvadoreño de Acreditación' },
  { value: 'OUA', label: 'OUA — Organismo Uruguayo de Acreditacion' },
  { value: 'PAB', label: 'PAB — Philippine Accreditation Bureau' },
  { value: 'PCA', label: 'PCA — Polish Centre for Accreditation' },
  { value: 'PJLA', label: 'PJLA — Perry Johnson Laboratory Accreditation, Inc.' },
  { value: 'PNAC', label: 'PNAC — Pakistan National Accreditation Council' },
  { value: 'QAI_CIA', label: 'QAI-CIA — Quality and Accreditation Institute, Centre for International Accreditation' },
  { value: 'RAA', label: 'RAA — Romanian Accreditation Association' },
  { value: 'ROSAKKREDITATSIYA', label: 'ROSAKKREDITATSIYA — Federal Service for Accreditation' },
  { value: 'RVA', label: 'RvA — Dutch Accreditation Council' },
  { value: 'SA_SI', label: 'SA-SI — Slovenian Accreditation' },
  { value: 'SAAC', label: 'SAAC — Saudi Accreditation Center' },
  { value: 'SADCAS', label: 'SADCAS — Southern African Development Community Accreditation Service' },
  { value: 'SAE', label: 'SAE — Servicio de Acreditación Ecuatoriano' },
  { value: 'SANAS', label: 'SANAS — South African National Accreditation System' },
  { value: 'SAS', label: 'SAS — Swiss Accreditation Service' },
  { value: 'SCC', label: 'SCC — Standards Council of Canada' },
  { value: 'SLAB', label: 'SLAB — Sri Lanka Accreditation Board for Conformity Assessment' },
  { value: 'SNAS', label: 'SNAS — Slovak National Accreditation Service' },
  { value: 'SOAC', label: 'SOAC — Systéme Ouest Africain D’Accréditation' },
  { value: 'SWEDAC', label: 'SWEDAC — Swedish Board for Accreditation and Conformity Assessment' },
  { value: 'TAF', label: 'TAF — Taiwan Accreditation Foundation' },
  { value: 'TISI', label: 'TISI — Office of National Standardization Council of Thailand - Thai Industrial Standards Institute' },
  { value: 'TUNAC', label: 'TUNAC — Tunisian Accreditation Council' },
  { value: 'TURKAK', label: 'TURKAK — Turkish Accreditation Agency' },
  { value: 'UAF', label: 'UAF — United Accreditation Foundation' },
  { value: 'UZACC', label: 'UZACC — Uzbek Center for Accreditation' },
  { value: 'VEMC_AC', label: 'VEMC-AC — Voluntary EMC Laboratory Accreditation Center Inc' },
  { value: 'VIA', label: 'VIA — Vietnam Institute of Accreditation' },
  { value: 'OTHER', label: 'Other' },
]

/**
 * Slide 4 — accreditation standard. The applicable standard depends on the CAB
 * activity; anything not listed falls back to the full set.
 */
const ACCREDITATION_STANDARDS_BY_ACTIVITY: Record<string, string[]> = {
  MS_CERTIFICATION_BODY: ['ISO/IEC 17021-1'],
  PRODUCT_PROCESS_SERVICE_CERTIFICATION_BODY: ['ISO/IEC 17065'],
  PERSONNEL_CERTIFICATION_BODY: ['ISO/IEC 17024'],
  INSPECTION_BODY: ['ISO/IEC 17020'],
  TESTING_LABORATORY: ['ISO/IEC 17025'],
  CALIBRATION_LABORATORY: ['ISO/IEC 17025'],
  MEDICAL_LABORATORY: ['ISO 15189'],
  VALIDATION_VERIFICATION_BODY: ['ISO/IEC 17029'],
  PROFICIENCY_TESTING_PROVIDER: ['ISO/IEC 17043'],
  REFERENCE_MATERIAL_PRODUCER: ['ISO 17034'],
  BIOBANK: ['ISO 20387'],
}

const ALL_ACCREDITATION_STANDARDS = [
  'ISO/IEC 17021-1',
  'ISO/IEC 17065',
  'ISO/IEC 17024',
  'ISO/IEC 17020',
  'ISO/IEC 17025',
  'ISO 15189',
  'ISO/IEC 17029',
  'ISO/IEC 17043',
  'ISO 17034',
  'ISO 20387',
]

/** Standards relevant to the chosen CAB activities, widest-first, de-duplicated. */
export function getAccreditationStandardOptions(activities: string[]): { value: string; label: string }[] {
  const matched = activities.flatMap((activity) => ACCREDITATION_STANDARDS_BY_ACTIVITY[activity] ?? [])
  const relevant = matched.length > 0 ? matched : ALL_ACCREDITATION_STANDARDS
  const ordered = [...new Set([...relevant, ...ALL_ACCREDITATION_STANDARDS])]
  return ordered.map((standard) => ({ value: standard, label: standard }))
}

/** Slide 4 — per-record status. */
export const ACCREDITATION_RECORD_STATUS_OPTIONS: CabSetupOption[] = [
  { value: 'ACTIVE', labelKey: 'cab.setup.recordStatus.active' },
  { value: 'SUSPENDED', labelKey: 'cab.setup.recordStatus.suspended' },
  { value: 'WITHDRAWN', labelKey: 'cab.setup.recordStatus.withdrawn' },
  { value: 'EXPIRED', labelKey: 'cab.setup.recordStatus.expired' },
  { value: 'APPLICANT', labelKey: 'cab.setup.recordStatus.applicant' },
]

/**
 * Slide 5 — schemes offered, filtered by CAB activity. Scheme names are
 * published identifiers and are intentionally not translated.
 */
const SCHEMES_BY_ACTIVITY: Record<string, { value: string; label: string }[]> = {
  MS_CERTIFICATION_BODY: [
    { value: 'ISO_9001', label: 'ISO 9001 — QMS' },
    { value: 'ISO_14001', label: 'ISO 14001 — EMS' },
    { value: 'ISO_45001', label: 'ISO 45001 — OH&S' },
    { value: 'ISO_22000', label: 'ISO 22000 — FSMS' },
    { value: 'ISO_27001', label: 'ISO 27001 — ISMS' },
    { value: 'ISO_50001', label: 'ISO 50001 — EnMS' },
    { value: 'ISO_22301', label: 'ISO 22301 — BCMS' },
    { value: 'ISO_13485', label: 'ISO 13485 — Medical devices QMS' },
    { value: 'ISO_37001', label: 'ISO 37001 — Anti-bribery' },
    { value: 'ISO_41001', label: 'ISO 41001 — Facility management' },
  ],
  PRODUCT_PROCESS_SERVICE_CERTIFICATION_BODY: [
    { value: 'SASO_QUALITY_MARK', label: 'SASO Quality Mark' },
    { value: 'SABER_PRODUCT_COC', label: 'SABER / Product CoC' },
    { value: 'CE_MARKING', label: 'CE Marking' },
    { value: 'GOST_R', label: 'GOST R' },
    { value: 'ENERGY_EFFICIENCY', label: 'Energy Efficiency' },
  ],
  PERSONNEL_CERTIFICATION_BODY: [
    { value: 'WELDING_PERSONNEL', label: 'Welding personnel certification' },
    { value: 'NDT_PERSONNEL', label: 'NDT personnel certification' },
    { value: 'AUDITOR_CERTIFICATION', label: 'Auditor certification' },
    { value: 'HSE_PERSONNEL', label: 'HSE personnel certification' },
  ],
  INSPECTION_BODY: [
    { value: 'PRE_SHIPMENT_INSPECTION', label: 'Pre-shipment inspection' },
    { value: 'THIRD_PARTY_INSPECTION', label: 'Third-party inspection' },
    { value: 'LIFTING_EQUIPMENT', label: 'Lifting equipment inspection' },
    { value: 'PRESSURE_VESSELS', label: 'Pressure vessel inspection' },
  ],
  TESTING_LABORATORY: [
    { value: 'CHEMICAL_TESTING', label: 'Chemical testing' },
    { value: 'MECHANICAL_TESTING', label: 'Mechanical testing' },
    { value: 'MICROBIOLOGICAL_TESTING', label: 'Microbiological testing' },
    { value: 'ELECTRICAL_TESTING', label: 'Electrical testing' },
  ],
  CALIBRATION_LABORATORY: [
    { value: 'DIMENSIONAL_CALIBRATION', label: 'Dimensional calibration' },
    { value: 'ELECTRICAL_CALIBRATION', label: 'Electrical calibration' },
    { value: 'TEMPERATURE_CALIBRATION', label: 'Temperature calibration' },
    { value: 'MASS_CALIBRATION', label: 'Mass and volume calibration' },
  ],
}

const DEFAULT_SCHEMES = SCHEMES_BY_ACTIVITY.MS_CERTIFICATION_BODY

export function getSchemeOptions(activities: string[]): { value: string; label: string }[] {
  const matched = activities.flatMap((activity) => SCHEMES_BY_ACTIVITY[activity] ?? [])
  if (matched.length === 0) return DEFAULT_SCHEMES

  const seen = new Set<string>()
  return matched.filter((scheme) => {
    if (seen.has(scheme.value)) return false
    seen.add(scheme.value)
    return true
  })
}

/** Slide 5 — service lifecycle options. */
export const SERVICE_OPTIONS: CabSetupOption[] = [
  { value: 'INITIAL_CERTIFICATION', labelKey: 'cab.setup.services.initial' },
  { value: 'SURVEILLANCE', labelKey: 'cab.setup.services.surveillance' },
  { value: 'RECERTIFICATION', labelKey: 'cab.setup.services.recertification' },
  { value: 'TRANSFER', labelKey: 'cab.setup.services.transfer' },
  { value: 'SCOPE_EXTENSION', labelKey: 'cab.setup.services.extension' },
  { value: 'SPECIAL_AUDIT', labelKey: 'cab.setup.services.specialAudit' },
  { value: 'SUSPENSION_WITHDRAWAL', labelKey: 'cab.setup.services.suspensionWithdrawal' },
]

/** Slide 5 — primary service market. */
export const SERVICE_MARKET_OPTIONS: CabSetupOption[] = [
  { value: 'LOCAL', labelKey: 'cab.setup.markets.local' },
  { value: 'INTERNATIONAL', labelKey: 'cab.setup.markets.international' },
  { value: 'LOCAL_AND_INTERNATIONAL', labelKey: 'cab.setup.markets.both' },
]

import { IAF_CODES_LIST, getIafCodeOptions } from '@/lib/iafCodes'

/** Slide 6 — IAF/EA scope codes. */
export const SCOPE_CODE_OPTIONS: { value: string; label: string }[] = IAF_CODES_LIST.map((item) => ({
  value: item.value,
  label: `IAF ${item.code} • ${item.en}`,
}))

export { getIafCodeOptions }


/** Slide 7 — where a mark may be used. */
export const ALLOWED_DOCUMENT_USE_OPTIONS: CabSetupOption[] = [
  { value: 'CERTIFICATE', labelKey: 'cab.setup.documentUse.certificate' },
  { value: 'REPORT', labelKey: 'cab.setup.documentUse.report' },
  { value: 'PORTAL', labelKey: 'cab.setup.documentUse.portal' },
  { value: 'EMAIL', labelKey: 'cab.setup.documentUse.email' },
  { value: 'WEBSITE', labelKey: 'cab.setup.documentUse.website' },
]

/** Slide 8 — certificate number tokens available to the format builder. */
export const CERTIFICATE_NUMBER_TOKENS = ['{CAB}', '{SCHEME}', '{YEAR}', '{COUNTRY}', '{SEQ}', '{BRANCH}'] as const

export const CERTIFICATE_VALIDITY_OPTIONS: CabSetupOption[] = [
  { value: '1', labelKey: 'cab.setup.validity.oneYear' },
  { value: '2', labelKey: 'cab.setup.validity.twoYears' },
  { value: '3', labelKey: 'cab.setup.validity.threeYears' },
  { value: '4', labelKey: 'cab.setup.validity.fourYears' },
  { value: '5', labelKey: 'cab.setup.validity.fiveYears' },
  { value: 'CUSTOM', labelKey: 'cab.setup.validity.custom' },
]

export const CERTIFICATE_LANGUAGE_OPTIONS: CabSetupOption[] = [
  { value: 'EN', labelKey: 'cab.setup.certificateLanguages.english' },
  { value: 'AR', labelKey: 'cab.setup.certificateLanguages.arabic' },
  { value: 'EN_AR', labelKey: 'cab.setup.certificateLanguages.bilingual' },
]

export const CERTIFICATE_TEMPLATE_OPTIONS: CabSetupOption[] = [
  { value: 'ICASCO_DEFAULT', labelKey: 'cab.setup.certificateTemplates.default' },
  { value: 'UPLOADED', labelKey: 'cab.setup.certificateTemplates.uploaded' },
  { value: 'DESIGN_LATER', labelKey: 'cab.setup.certificateTemplates.designLater' },
]

/** Slide 9 — the roles offered during setup, with how strongly each is needed. */
export type RoleRequirement = 'OWNER' | 'REQUIRED' | 'RECOMMENDED' | 'OPTIONAL'

export interface CabRoleOption {
  value: string
  labelKey: string
  requirement: RoleRequirement
}

export const CAB_ROLE_INVITE_OPTIONS: CabRoleOption[] = [
  { value: 'WORKSPACE_OWNER', labelKey: 'cab.setup.roles.workspaceOwner', requirement: 'OWNER' },
  { value: 'CERTIFICATION_MANAGER', labelKey: 'cab.setup.roles.certificationManager', requirement: 'REQUIRED' },
  { value: 'QUALITY_MANAGER', labelKey: 'cab.setup.roles.qualityManager', requirement: 'RECOMMENDED' },
  { value: 'TECHNICAL_REVIEWER', labelKey: 'cab.setup.roles.technicalReviewer', requirement: 'OPTIONAL' },
]

/** Extra roles a CAB may add beyond the four shown by default. */
export const CAB_ADDITIONAL_ROLE_OPTIONS: CabSetupOption[] = [
  { value: 'GENERAL_MANAGER', labelKey: 'cab.setup.roles.generalManager' },
  { value: 'TECHNICAL_MANAGER', labelKey: 'cab.setup.roles.technicalManager' },
  { value: 'DECISION_MAKER', labelKey: 'cab.setup.roles.decisionMaker' },
  { value: 'AUDITOR', labelKey: 'cab.setup.roles.auditor' },
  { value: 'FINANCE', labelKey: 'cab.setup.roles.finance' },
  { value: 'CLIENT_SUPPORT', labelKey: 'cab.setup.roles.clientSupport' },
]
