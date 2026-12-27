import type { CountryCode } from '@/lib/countries'
import type { QuestionType } from '@/lib/api/certificationApplicationApi'
import type { SectorKey, StandardKey } from '@/components/dashboard/entityData/fieldTypes'
import {
  fileUploadLimits,
  fileUploadRejection,
  type FileUploadRejection,
} from '@/lib/fileUpload'
import { DOCUMENT_SLOTS } from '@/lib/documentSlots'
import type { SpecQuestionWidget } from '@/components/dashboard/entityData/specQuestionOptions'

/** Tri-state radio value: empty string means "not answered yet". */
export type YesNo = '' | 'yes' | 'no'

export function yesNoFromBool(value?: boolean | null): YesNo {
  if (value === true) return 'yes'
  if (value === false) return 'no'
  return ''
}

/**
 * A stored yes/no answer, whatever shape it came back in. The API has sent
 * booleans, the strings "yes"/"no" and "true"/"false", and numbers; a plain
 * truthiness test read a stored "no" as yes, which flipped the answer on load
 * and showed the questions that depend on it. '' means it was never answered.
 */
export function normaliseYesNo(value: unknown): YesNo {
  if (value === true) return 'yes'
  if (value === false) return 'no'
  if (typeof value === 'number') return value === 1 ? 'yes' : value === 0 ? 'no' : ''
  if (typeof value === 'string') {
    const text = value.trim().toLowerCase()
    if (text === 'yes' || text === 'true' || text === '1') return 'yes'
    if (text === 'no' || text === 'false' || text === '0') return 'no'
  }
  return ''
}

export function boolFromYesNo(value: YesNo): boolean | undefined {
  if (value === 'yes') return true
  if (value === 'no') return false
  return undefined
}

export interface BranchFormValues {
  localId: number
  /** Organization-profile branch this application branch is copied from. */
  sourceBranchId?: string
  branchName: string
  address: string
  employees: string
  employeesInScope: string
  shifts: string
  workingHours: string
  productionLines: string
  weeklyHoliday: string
  phase1ExpectedDate?: Date
  integratedSystem: YesNo
  centralManagement: YesNo
  activities: string
  products: string
  technicalCommunication: string
}

export interface ApplicationDocumentEntry {
  localId: string
  /** UI slot the file was uploaded from (requiredDocuments ids or 'other'). */
  slotId: string
  documentType: string
  fileUrl: string
  filePath: string
  fileName: string
  originalName: string
  mimeType: string
  fileSize: number
}

export interface ApplicationFormValues {
  // Legal identity
  targetCabName: string
  selectedStandards: StandardKey[]
  otherStandardSelected: boolean
  otherStandard: string
  organizationName: string
  website: string
  headOfficeAddress: string
  auditSiteAddress: string
  commercialRegisterNumber: string
  commercialRegisterFile: string
  allProductionLinesIncluded: YesNo
  excludedReason: string
  email: string
  country: CountryCode | null
  city: string
  representativeName: string
  jobTitle: string
  organizationNature: string
  mobileCountryCode: CountryCode
  mobileNumber: string
  mainActivity: string

  // Scope of activity
  fieldOfWork: string
  economicFields: string[]
  productsServices: string
  annualCapacity: string
  technicalSpecifications: string
  hasBranches: YesNo
  branches: BranchFormValues[]

  // Consulting & readiness
  usedConsultant: YesNo
  consultantName: string
  consultantCvAttached: YesNo
  consultancyMonths: string
  qualificationRate: number | null
  recommendationRate: number | null
  /** Languages the management system was set up in, as ISO 639-1 codes. */
  systemLanguages: string[]
  easyAccess: YesNo
  safetyProcedures: YesNo
  usesSubcontractors: YesNo
  previousGrants: YesNo
  currentSystems: string[]
  otherSystemSelected: boolean
  otherSpecification: string
  designActivity: YesNo
  designException: string

  // Specification questions ('yes'/'no', ISO date string, or free text per question)
  specAnswers: Record<string, string>

  // Field (sectors & IAF codes) — each standard keeps its own sector list;
  // codes keyed by `${standard}:${sector}`
  selectedSectors: Record<string, SectorKey[]>
  selectedCodes: Record<string, string[]>

  // Legal declarations
  signatoryName: string
  signatorySignature: string
  declarationDate?: Date
  certificateNameAr: string
  certificateNameEn: string
  certificateAddressAr: string
  certificateAddressEn: string
  certificateScopeAr: string
  certificateScopeEn: string
  agreed: boolean

  // Documents
  documents: ApplicationDocumentEntry[]
}

export function createEmptyBranch(localId: number): BranchFormValues {
  return {
    localId,
    branchName: '',
    address: '',
    employees: '',
    employeesInScope: '',
    shifts: '',
    workingHours: '',
    productionLines: '',
    weeklyHoliday: '',
    integratedSystem: '',
    centralManagement: '',
    activities: '',
    products: '',
    technicalCommunication: '',
  }
}

export const EMPTY_APPLICATION_FORM: ApplicationFormValues = {
  targetCabName: '',
  selectedStandards: [],
  otherStandardSelected: false,
  otherStandard: '',
  organizationName: '',
  website: '',
  headOfficeAddress: '',
  auditSiteAddress: '',
  commercialRegisterNumber: '',
  commercialRegisterFile: '',
  allProductionLinesIncluded: '',
  excludedReason: '',
  email: '',
  country: null,
  city: '',
  representativeName: '',
  jobTitle: '',
  organizationNature: '',
  mobileCountryCode: 'SA',
  mobileNumber: '',
  mainActivity: '',

  fieldOfWork: '',
  economicFields: [],
  productsServices: '',
  annualCapacity: '',
  technicalSpecifications: '',
  hasBranches: '',
  branches: [],

  usedConsultant: '',
  consultantName: '',
  consultantCvAttached: '',
  consultancyMonths: '',
  qualificationRate: null,
  recommendationRate: null,
  systemLanguages: [],
  easyAccess: '',
  safetyProcedures: '',
  usesSubcontractors: '',
  previousGrants: '',
  currentSystems: [],
  otherSystemSelected: false,
  otherSpecification: '',
  designActivity: '',
  designException: '',

  specAnswers: {},

  selectedSectors: {},
  selectedCodes: {},

  signatoryName: '',
  signatorySignature: '',
  certificateNameAr: '',
  certificateNameEn: '',
  certificateAddressAr: '',
  certificateAddressEn: '',
  certificateScopeAr: '',
  certificateScopeEn: '',
  agreed: false,

  documents: [],
}

export interface ApplicationNotification {
  type: 'success' | 'error'
  message: string
}

export interface SpecQuestionDef {
  /** Stable key persisted to the API, e.g. "iso45001.ohsSystemInPlace". */
  questionKey: string
  /** Certificate code the answer belongs to, e.g. "ISO45001". */
  certificateCode: string
  /** i18n key under accreditation.entityData.fields.spec. */
  labelKey: string
  questionType: QuestionType
  /** Optional rich UI widget rendered on the form; serializes cleanly into `questionType` on the API wire. */
  widget?: SpecQuestionWidget
  /** Key of the yes/no question this one follows up on; shown and required ONLY when that answer is "yes". */
  dependsOn?: string
}

export const SPEC_QUESTIONS: SpecQuestionDef[] = [
  // ISO 9001:2015 — Quality Management Systems (11 questions: 1 new, 1 change)
  { questionKey: 'iso9001.qmsSystemInPlace', certificateCode: 'ISO9001', labelKey: 'iso9001.qmsSystemInPlace', questionType: 'BOOLEAN' },
  { questionKey: 'iso9001.qmsStartDate', certificateCode: 'ISO9001', labelKey: 'iso9001.qmsStartDate', questionType: 'DATE', dependsOn: 'iso9001.qmsSystemInPlace' },
  { questionKey: 'iso9001.sitesCount', certificateCode: 'ISO9001', labelKey: 'iso9001.sitesCount', questionType: 'NUMBER' },
  { questionKey: 'iso9001.productsServicesScope', certificateCode: 'ISO9001', labelKey: 'iso9001.productsServicesScope', questionType: 'TEXT' },
  { questionKey: 'iso9001.outsourcedKeyProcesses', certificateCode: 'ISO9001', labelKey: 'iso9001.outsourcedKeyProcesses', questionType: 'BOOLEAN' },
  { questionKey: 'iso9001.outsourcedProcessesList', certificateCode: 'ISO9001', labelKey: 'iso9001.outsourcedProcessesList', questionType: 'TEXT', dependsOn: 'iso9001.outsourcedKeyProcesses' },
  { questionKey: 'iso9001.requirementsNotApplicable', certificateCode: 'ISO9001', labelKey: 'iso9001.requirementsNotApplicable', questionType: 'BOOLEAN' },
  { questionKey: 'iso9001.notApplicableDetails', certificateCode: 'ISO9001', labelKey: 'iso9001.notApplicableDetails', questionType: 'TEXT', dependsOn: 'iso9001.requirementsNotApplicable' },
  { questionKey: 'iso9001.priorCertification', certificateCode: 'ISO9001', labelKey: 'iso9001.priorCertification', questionType: 'BOOLEAN' },
  { questionKey: 'iso9001.certifyingBody', certificateCode: 'ISO9001', labelKey: 'iso9001.certifyingBody', questionType: 'TEXT', dependsOn: 'iso9001.priorCertification' },
  { questionKey: 'iso9001.mainIafSectorCode', certificateCode: 'ISO9001', labelKey: 'iso9001.mainIafSectorCode', questionType: 'TEXT', widget: 'IAF_SELECT' },

  // ISO 14001:2015 — Environmental Management Systems (10 questions: 4 new)
  { questionKey: 'iso14001.permitsCount', certificateCode: 'ISO14001', labelKey: 'iso14001.permitsCount', questionType: 'NUMBER' },
  { questionKey: 'iso14001.hazardousMaterials', certificateCode: 'ISO14001', labelKey: 'iso14001.hazardousMaterials', questionType: 'BOOLEAN' },
  { questionKey: 'iso14001.emissionsMonitoring', certificateCode: 'ISO14001', labelKey: 'iso14001.emissionsMonitoring', questionType: 'BOOLEAN' },
  { questionKey: 'iso14001.environmentalViolations', certificateCode: 'ISO14001', labelKey: 'iso14001.environmentalViolations', questionType: 'BOOLEAN' },
  { questionKey: 'iso14001.outsourcedEnvironmentalActivities', certificateCode: 'ISO14001', labelKey: 'iso14001.outsourcedEnvironmentalActivities', questionType: 'BOOLEAN' },
  { questionKey: 'iso14001.sensitiveAreasNearby', certificateCode: 'ISO14001', labelKey: 'iso14001.sensitiveAreasNearby', questionType: 'BOOLEAN' },
  { questionKey: 'iso14001.mainProcessesActivities', certificateCode: 'ISO14001', labelKey: 'iso14001.mainProcessesActivities', questionType: 'TEXT' },
  { questionKey: 'iso14001.significantAspectsCount', certificateCode: 'ISO14001', labelKey: 'iso14001.significantAspectsCount', questionType: 'NUMBER' },
  { questionKey: 'iso14001.priorCertification', certificateCode: 'ISO14001', labelKey: 'iso14001.priorCertification', questionType: 'BOOLEAN' },
  { questionKey: 'iso14001.certifyingBody', certificateCode: 'ISO14001', labelKey: 'iso14001.certifyingBody', questionType: 'TEXT', dependsOn: 'iso14001.priorCertification' },

  // ISO 45001:2018 — Occupational Health & Safety (13 questions: 4 new, 1 change)
  { questionKey: 'iso45001.ohsSystemInPlace', certificateCode: 'ISO45001', labelKey: 'iso45001.ohsSystemInPlace', questionType: 'BOOLEAN' },
  { questionKey: 'iso45001.ohsStartDate', certificateCode: 'ISO45001', labelKey: 'iso45001.ohsStartDate', questionType: 'DATE', dependsOn: 'iso45001.ohsSystemInPlace' },
  { questionKey: 'iso45001.risksIdentified', certificateCode: 'ISO45001', labelKey: 'iso45001.risksIdentified', questionType: 'BOOLEAN' },
  { questionKey: 'iso45001.criticalRisks', certificateCode: 'ISO45001', labelKey: 'iso45001.criticalRisks', questionType: 'TEXT' },
  { questionKey: 'iso45001.complianceLaws', certificateCode: 'ISO45001', labelKey: 'iso45001.complianceLaws', questionType: 'TEXT' },
  { questionKey: 'iso45001.legalViolations', certificateCode: 'ISO45001', labelKey: 'iso45001.legalViolations', questionType: 'BOOLEAN' },
  { questionKey: 'iso45001.ohsCertification', certificateCode: 'ISO45001', labelKey: 'iso45001.ohsCertification', questionType: 'BOOLEAN' },
  { questionKey: 'iso45001.certifyingBody', certificateCode: 'ISO45001', labelKey: 'iso45001.certifyingBody', questionType: 'TEXT', dependsOn: 'iso45001.ohsCertification' },
  { questionKey: 'iso45001.internalAudits', certificateCode: 'ISO45001', labelKey: 'iso45001.internalAudits', questionType: 'BOOLEAN' },
  { questionKey: 'iso45001.highRiskWorkersCount', certificateCode: 'ISO45001', labelKey: 'iso45001.highRiskWorkersCount', questionType: 'NUMBER' },
  { questionKey: 'iso45001.contractorsCount', certificateCode: 'ISO45001', labelKey: 'iso45001.contractorsCount', questionType: 'NUMBER' },
  { questionKey: 'iso45001.seriousAccidentsPast3Years', certificateCode: 'ISO45001', labelKey: 'iso45001.seriousAccidentsPast3Years', questionType: 'BOOLEAN' },
  { questionKey: 'iso45001.seriousAccidentsDetails', certificateCode: 'ISO45001', labelKey: 'iso45001.seriousAccidentsDetails', questionType: 'TEXT', dependsOn: 'iso45001.seriousAccidentsPast3Years' },

  // ISO 50001:2018 — Energy Management Systems (11 questions: 2 new)
  { questionKey: 'iso50001.energyConsumers', certificateCode: 'ISO50001', labelKey: 'iso50001.energyConsumers', questionType: 'TEXT' },
  { questionKey: 'iso50001.enpi', certificateCode: 'ISO50001', labelKey: 'iso50001.enpi', questionType: 'TEXT' },
  { questionKey: 'iso50001.energyBaseline', certificateCode: 'ISO50001', labelKey: 'iso50001.energyBaseline', questionType: 'BOOLEAN' },
  { questionKey: 'iso50001.baselineUpdated', certificateCode: 'ISO50001', labelKey: 'iso50001.baselineUpdated', questionType: 'DATE', dependsOn: 'iso50001.energyBaseline' },
  { questionKey: 'iso50001.monitoringTools', certificateCode: 'ISO50001', labelKey: 'iso50001.monitoringTools', questionType: 'TEXT' },
  { questionKey: 'iso50001.energyConsumptionTj', certificateCode: 'ISO50001', labelKey: 'iso50001.energyConsumptionTj', questionType: 'NUMBER' },
  { questionKey: 'iso50001.energySourcesCount', certificateCode: 'ISO50001', labelKey: 'iso50001.energySourcesCount', questionType: 'NUMBER' },
  { questionKey: 'iso50001.seuCount', certificateCode: 'ISO50001', labelKey: 'iso50001.seuCount', questionType: 'NUMBER' },
  { questionKey: 'iso50001.monitoringAutomated', certificateCode: 'ISO50001', labelKey: 'iso50001.monitoringAutomated', questionType: 'BOOLEAN' },
  { questionKey: 'iso50001.enmsEffectivePersonnel', certificateCode: 'ISO50001', labelKey: 'iso50001.enmsEffectivePersonnel', questionType: 'NUMBER' },
  { questionKey: 'iso50001.enmsBoundariesSites', certificateCode: 'ISO50001', labelKey: 'iso50001.enmsBoundariesSites', questionType: 'TEXT' },

  // ISO 22000:2018 — Food Safety Management (9 questions: 2 change)
  { questionKey: 'iso22000.fteEmployees', certificateCode: 'ISO22000', labelKey: 'iso22000.fteEmployees', questionType: 'NUMBER' },
  { questionKey: 'iso22000.haccpPlansCount', certificateCode: 'ISO22000', labelKey: 'iso22000.haccpPlansCount', questionType: 'NUMBER' },
  { questionKey: 'iso22000.ccpCount', certificateCode: 'ISO22000', labelKey: 'iso22000.ccpCount', questionType: 'NUMBER' },
  { questionKey: 'iso22000.foodCategoriesScope', certificateCode: 'ISO22000', labelKey: 'iso22000.foodCategoriesScope', questionType: 'TEXT', widget: 'FSMS_CATEGORY_SUBCATEGORY' },
  { questionKey: 'iso22000.allergensHandled', certificateCode: 'ISO22000', labelKey: 'iso22000.allergensHandled', questionType: 'BOOLEAN' },
  { questionKey: 'iso22000.allergensList', certificateCode: 'ISO22000', labelKey: 'iso22000.allergensList', questionType: 'TEXT', dependsOn: 'iso22000.allergensHandled' },
  { questionKey: 'iso22000.outsourcedFoodSafety', certificateCode: 'ISO22000', labelKey: 'iso22000.outsourcedFoodSafety', questionType: 'BOOLEAN' },
  { questionKey: 'iso22000.foodSafetyIncidents', certificateCode: 'ISO22000', labelKey: 'iso22000.foodSafetyIncidents', questionType: 'BOOLEAN' },
  { questionKey: 'iso22000.productionSeasonality', certificateCode: 'ISO22000', labelKey: 'iso22000.productionSeasonality', questionType: 'TEXT', widget: 'SELECT' },

  // ISO 22301:2019 — Business Continuity Management (8 questions: 1 new)
  { questionKey: 'iso22301.criticalActivitiesCount', certificateCode: 'ISO22301', labelKey: 'iso22301.criticalActivitiesCount', questionType: 'NUMBER' },
  { questionKey: 'iso22301.mtpd', certificateCode: 'ISO22301', labelKey: 'iso22301.mtpd', questionType: 'TEXT' },
  { questionKey: 'iso22301.biaCompleted', certificateCode: 'ISO22301', labelKey: 'iso22301.biaCompleted', questionType: 'BOOLEAN' },
  { questionKey: 'iso22301.biaDate', certificateCode: 'ISO22301', labelKey: 'iso22301.biaDate', questionType: 'DATE', dependsOn: 'iso22301.biaCompleted' },
  { questionKey: 'iso22301.planTested', certificateCode: 'ISO22301', labelKey: 'iso22301.planTested', questionType: 'BOOLEAN' },
  { questionKey: 'iso22301.singleCriticalSupplier', certificateCode: 'ISO22301', labelKey: 'iso22301.singleCriticalSupplier', questionType: 'BOOLEAN' },
  { questionKey: 'iso22301.majorDisruptions', certificateCode: 'ISO22301', labelKey: 'iso22301.majorDisruptions', questionType: 'BOOLEAN' },
  { questionKey: 'iso22301.criticalSitesCount', certificateCode: 'ISO22301', labelKey: 'iso22301.criticalSitesCount', questionType: 'NUMBER' },

  // ISO/IEC 27001:2022 — Information Security Management (11 questions: 5 new)
  { questionKey: 'iso27001.criticalAssetsCount', certificateCode: 'ISO27001', labelKey: 'iso27001.criticalAssetsCount', questionType: 'NUMBER' },
  { questionKey: 'iso27001.annexAControlsCount', certificateCode: 'ISO27001', labelKey: 'iso27001.annexAControlsCount', questionType: 'NUMBER' },
  { questionKey: 'iso27001.processesRegulatedData', certificateCode: 'ISO27001', labelKey: 'iso27001.processesRegulatedData', questionType: 'BOOLEAN' },
  { questionKey: 'iso27001.securityIncidents', certificateCode: 'ISO27001', labelKey: 'iso27001.securityIncidents', questionType: 'BOOLEAN' },
  { questionKey: 'iso27001.outsourcedIT', certificateCode: 'ISO27001', labelKey: 'iso27001.outsourcedIT', questionType: 'BOOLEAN' },
  { questionKey: 'iso27001.locationsCount', certificateCode: 'ISO27001', labelKey: 'iso27001.locationsCount', questionType: 'NUMBER' },
  { questionKey: 'iso27001.personsUnderControlCount', certificateCode: 'ISO27001', labelKey: 'iso27001.personsUnderControlCount', questionType: 'NUMBER' },
  { questionKey: 'iso27001.inHouseSoftwareDev', certificateCode: 'ISO27001', labelKey: 'iso27001.inHouseSoftwareDev', questionType: 'BOOLEAN' },
  { questionKey: 'iso27001.usesCloudServices', certificateCode: 'ISO27001', labelKey: 'iso27001.usesCloudServices', questionType: 'BOOLEAN' },
  { questionKey: 'iso27001.mainCloudServicesList', certificateCode: 'ISO27001', labelKey: 'iso27001.mainCloudServicesList', questionType: 'TEXT', dependsOn: 'iso27001.usesCloudServices' },
  { questionKey: 'iso27001.soaVersionAndDate', certificateCode: 'ISO27001', labelKey: 'iso27001.soaVersionAndDate', questionType: 'TEXT', widget: 'TEXT_AND_DATE' },

  // ISO 13485:2016 — Medical Devices Quality Management (9 questions: 3 new, 2 change)
  { questionKey: 'iso13485.deviceFamiliesCount', certificateCode: 'ISO13485', labelKey: 'iso13485.deviceFamiliesCount', questionType: 'NUMBER' },
  { questionKey: 'iso13485.deviceClasses', certificateCode: 'ISO13485', labelKey: 'iso13485.deviceClasses', questionType: 'TEXT' },
  { questionKey: 'iso13485.designOrManufacture', certificateCode: 'ISO13485', labelKey: 'iso13485.designOrManufacture', questionType: 'TEXT', widget: 'SELECT' },
  { questionKey: 'iso13485.sterilizationInHouse', certificateCode: 'ISO13485', labelKey: 'iso13485.sterilizationInHouse', questionType: 'TEXT', widget: 'SELECT' },
  { questionKey: 'iso13485.recallsOrEvents', certificateCode: 'ISO13485', labelKey: 'iso13485.recallsOrEvents', questionType: 'BOOLEAN' },
  { questionKey: 'iso13485.regulatoryMarkets', certificateCode: 'ISO13485', labelKey: 'iso13485.regulatoryMarkets', questionType: 'TEXT' },
  { questionKey: 'iso13485.effectiveQmsEmployeesCount', certificateCode: 'ISO13485', labelKey: 'iso13485.effectiveQmsEmployeesCount', questionType: 'NUMBER' },
  { questionKey: 'iso13485.deviceFamilyTechnicalAreas', certificateCode: 'ISO13485', labelKey: 'iso13485.deviceFamilyTechnicalAreas', questionType: 'TEXT', widget: 'MD9_FAMILY_TECHNICAL_AREAS' },
  { questionKey: 'iso13485.deviceTypes', certificateCode: 'ISO13485', labelKey: 'iso13485.deviceTypes', questionType: 'TEXT', widget: 'MULTI_SELECT' },
]

/**
 * Rule for all standards: every "If yes…" follow-up field shows and becomes required
 * ONLY when its parent yes/no question is answered "yes". When "no" or unanswered,
 * hide it, clear any stale value, and do not require it.
 */
export function withSpecAnswer(
  answers: Record<string, string>,
  questionKey: string,
  value: string,
): Record<string, string> {
  const next: Record<string, string> = { ...answers, [questionKey]: value }
  for (const question of SPEC_QUESTIONS) {
    if (question.dependsOn === questionKey && !isSpecQuestionVisible(question, next)) {
      delete next[question.questionKey]
    }
  }
  return next
}

export function isSpecQuestionVisible(question: SpecQuestionDef, answers: Record<string, string>): boolean {
  return !question.dependsOn || answers[question.dependsOn] === 'yes'
}

/**
 * Upload slots → the document type stored with their file.
 *
 * Derived from `DOCUMENT_SLOTS` so the slot list and the stored type cannot drift:
 * every document the form asks for keeps its own type, and slots that ask for the
 * same document share one.
 */
export const DOCUMENT_SLOT_TYPES: Record<string, string> = DOCUMENT_SLOTS.reduce(
  (map, slot) => ({ ...map, [slot.id]: slot.documentType }),
  {} as Record<string, string>,
)

/**
 * Limits of POST /uploads/application-document: PDF, JPEG or PNG up to 5 MB.
 * Checked in the browser first so a rejected file never reaches the network.
 */
export const MAX_DOCUMENT_SIZE_MB = 5

export const DOCUMENT_UPLOAD_LIMITS = fileUploadLimits(
  '.pdf,.jpg,.jpeg,.png',
  MAX_DOCUMENT_SIZE_MB,
  ['application/pdf', 'image/jpeg', 'image/png']
)

/** Why a picked file cannot be uploaded; null means it is within the API limits. */
export type DocumentUploadRejection = FileUploadRejection

export function documentUploadRejection(file: File): DocumentUploadRejection | null {
  return fileUploadRejection(file, DOCUMENT_UPLOAD_LIMITS)
}
