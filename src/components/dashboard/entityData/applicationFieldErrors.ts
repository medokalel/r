import type { TFunction } from 'i18next'
import { ApiError } from '@/lib/api/client'
import { describeRule, getUserErrorMessage, parseValidationIssues, VALIDATION_EVENT } from '@/lib/errorMessages'
import { toast } from '@/lib/toast'
import {
  subSections,
  type EntityDataSubSection,
} from '@/components/dashboard/EntityDataNav'
import type { ApplicationFormValues } from '@/components/dashboard/entityData/applicationTypes'
import { missingFields, unansweredSpecQuestions } from '@/components/dashboard/entityData/applicationFieldRules'

export const FIELD_LABELS: Record<string, string> = {
  'legalInfo.organizationName': 'accreditation.form.organizationName',
  'legalInfo.website': 'accreditation.form.website',
  'legalInfo.auditSiteAddress': 'accreditation.form.auditPlaceAddress',
  'legalInfo.headOfficeAddress': 'accreditation.form.headOfficeAddress',
  'legalInfo.city': 'accreditation.form.city',
  'legalInfo.commercialRegisterNumber': 'accreditation.form.commercialRegistrationNo',
  'legalInfo.commercialRegisterFile': 'accreditation.form.commercialRegistrationNo',
  'legalInfo.allProductionLinesIncluded': 'accreditation.form.productionLinesActive',
  'legalInfo.excludedReason': 'accreditation.form.ifNoStateWhy',
  'legalInfo.country': 'accreditation.form.country',
  'legalInfo.email': 'accreditation.form.email',
  'legalInfo.representativeName': 'accreditation.form.representativeName',
  'legalInfo.jobTitle': 'accreditation.form.representativeTitle',
  'legalInfo.organizationNature': 'accreditation.form.organizationType',
  'legalInfo.mobile': 'accreditation.form.mobileNumber',
  'legalInfo.mainActivity': 'accreditation.form.mainActivity',
  'operationalInfo.fieldOfWork': 'accreditation.entityData.fields.scope.scopeOfWork',
  'operationalInfo.economicActivity': 'accreditation.entityData.fields.scope.economicField',
  'operationalInfo.productsServices': 'accreditation.entityData.fields.scope.productsServicesNature',
  'operationalInfo.annualCapacity': 'accreditation.entityData.fields.scope.annualProductionCapacity',
  'operationalInfo.technicalSpecifications':
    'accreditation.entityData.fields.scope.technicalSpecifications',
  'consultantInfo.usedConsultant': 'accreditation.entityData.fields.consulting.qualifiedByConsultant',
  'consultantInfo.consultantName': 'accreditation.entityData.fields.consulting.consultantName',
  'consultantInfo.consultantCvAttached': 'accreditation.entityData.fields.consulting.cvAttached',
  'consultantInfo.consultancyMonths': 'accreditation.entityData.fields.consulting.consultationPeriod',
  'consultantInfo.qualificationRating': 'accreditation.entityData.fields.consulting.consultantRating',
  'consultantInfo.qualificationRate': 'accreditation.entityData.fields.consulting.consultantRating',
  'consultantInfo.recommendationRating': 'accreditation.entityData.fields.consulting.recommendationRating',
  'consultantInfo.recommendationRate': 'accreditation.entityData.fields.consulting.recommendationRating',
  'consultantInfo.previousGrants': 'accreditation.entityData.fields.readiness.previousGrants',
  'consultantInfo.previousCertificates': 'accreditation.entityData.fields.readiness.otherManagementSystems',
  'consultantInfo.currentSystems': 'accreditation.entityData.fields.readiness.otherManagementSystems',
  'consultantInfo.systemLanguage': 'accreditation.entityData.fields.readiness.systemLanguage',
  'consultantInfo.systemLanguages': 'accreditation.entityData.fields.readiness.systemLanguage',
  'consultantInfo.easyAccess': 'accreditation.entityData.fields.readiness.easySiteAccess',
  'consultantInfo.usesSubcontractors': 'accreditation.entityData.fields.readiness.subcontracting',
  'consultantInfo.safetyProcedures': 'accreditation.entityData.fields.readiness.safetyProcedures',
  'consultantInfo.designActivity': 'accreditation.entityData.fields.readiness.designActivity',
  'consultantInfo.designException':
    'accreditation.entityData.fields.readiness.designExceptionReason',
  'declarationInfo.signatoryName': 'accreditation.entityData.fields.legal.authorizedSignatory',
  'declarationInfo.declarationDate': 'accreditation.entityData.fields.legal.date',
  'declarationInfo.certificateNameEn': 'accreditation.entityData.fields.legal.certificateNameEn',
  'declarationInfo.certificateNameAr': 'accreditation.entityData.fields.legal.certificateNameAr',
  'declarationInfo.certificateAddressEn':
    'accreditation.entityData.fields.legal.certificateAddressEn',
  'declarationInfo.certificateAddressAr':
    'accreditation.entityData.fields.legal.certificateAddressAr',
  'declarationInfo.certificateScopeEn': 'accreditation.entityData.fields.legal.certificateFieldEn',
  'declarationInfo.certificateScopeAr': 'accreditation.entityData.fields.legal.certificateFieldAr',
  'declarationInfo.agreed': 'accreditation.entityData.fields.legal.acknowledgement',
  // names the form uses where the saved request uses another
  selectedStandards: 'accreditation.form.requiredStandard',
  otherStandard: 'accreditation.form.otherStandard',
  mobileNumber: 'accreditation.form.mobileNumber',
  economicFields: 'accreditation.entityData.fields.scope.economicField',
  hasBranches: 'accreditation.entityData.fields.scope.hasBranches',
  signatorySignature: 'accreditation.entityData.fields.legal.signatureLabel',
  branchName: 'accreditation.entityData.fields.scope.branchName',
  address: 'accreditation.entityData.fields.scope.branchAddress',
  employees: 'accreditation.entityData.fields.scope.branchEmployees',
  totalEmployees: 'accreditation.entityData.fields.scope.totalEmployees',
  employeesInScope: 'accreditation.entityData.fields.scope.auditScopeEmployees',
  shifts: 'accreditation.entityData.fields.scope.shiftCount',
  productionLines: 'accreditation.entityData.fields.scope.productionLines',
  integratedSystem: 'accreditation.entityData.fields.scope.integratedSystem',
  centralManagement: 'accreditation.entityData.fields.scope.centralAdministration',
  activities: 'accreditation.entityData.fields.scope.activitiesToAudit',
  products: 'accreditation.entityData.fields.scope.productsServices',
  technicalCommunication: 'accreditation.entityData.fields.scope.technicalCommunication',
  phase1ExpectedDate: 'accreditation.entityData.fields.scope.firstPhaseDate',
  workingHours: 'accreditation.entityData.fields.scope.openingHours',
  weeklyHoliday: 'accreditation.entityData.fields.scope.weeklyVacation',
  branches: 'cab.applicationSubmission.fieldErrors.branches',
  certificates: 'cab.applicationSubmission.fieldErrors.certificates',
  documents: 'cab.applicationSubmission.fieldErrors.documents',
}

const SECTION_LABELS: Record<EntityDataSubSection, string> = {
  legalIdentity: 'accreditation.entityData.sections.legalIdentity',
  scopeOfActivity: 'accreditation.entityData.sections.scopeOfActivity',
  consultingReadiness: 'accreditation.entityData.sections.consultingReadiness',
  specificationQuestions: 'accreditation.entityData.sections.specificationQuestions',
  legalDeclarations: 'accreditation.entityData.sections.legalDeclarations',
}

function labelForPath(path: string, t: TFunction): string {
  const branchMatch = path.match(/^branches\[(\d+)\](?:\.(.+))?$/)
  if (branchMatch) {
    const index = Number(branchMatch[1]) + 1
    const leaf = branchMatch[2]
    const field = leaf
      ? t(FIELD_LABELS[leaf] ?? FIELD_LABELS[`branches.${leaf}`] ?? leaf, { defaultValue: leaf })
      : t('cab.applicationRegister.table.clientName')
    return t('cab.applicationSubmission.fieldErrors.branchField', {
      index,
      field,
    })
  }
  const certificateMatch = path.match(/^certificates\[(\d+)\](?:\.(.+))?$/)
  if (certificateMatch) {
    const leaf = certificateMatch[2] ?? 'certificate'
    return t('cab.applicationSubmission.fieldErrors.certificateField', {
      index: Number(certificateMatch[1]) + 1,
      field: leaf,
    })
  }
  if (FIELD_LABELS[path]) return t(FIELD_LABELS[path])
  const leaf = path.split('.').pop() ?? path
  if (FIELD_LABELS[leaf]) return t(FIELD_LABELS[leaf])
  if (path.startsWith('consultantInfo.')) return t(SECTION_LABELS.consultingReadiness)
  if (path.startsWith('legalInfo.')) return t(SECTION_LABELS.legalIdentity)
  if (path.startsWith('operationalInfo.')) return t(SECTION_LABELS.scopeOfActivity)
  if (path.startsWith('declarationInfo.')) return t(SECTION_LABELS.legalDeclarations)
  return leaf.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/"/g, '')
}

function reasonForRule(rule: string, t: TFunction): string {
  const normalized = rule.trim().toLowerCase()
  if (normalized.includes('is required') || normalized.includes('is not allowed to be empty')) {
    return t('cab.applicationSubmission.fieldErrors.missing')
  }
  if (normalized.includes('must be a number') || normalized.includes('must be a valid number')) {
    return t('cab.applicationSubmission.fieldErrors.mustBeNumber')
  }
  if (normalized.includes('must be a valid email')) {
    return t('cab.applicationSubmission.fieldErrors.invalidEmail')
  }
  if (normalized.includes('must be a valid uri') || normalized.includes('must be a valid url')) {
    return t('cab.applicationSubmission.fieldErrors.invalidUrl')
  }
  if (normalized.includes('must be [true]') || normalized.includes('must be true')) {
    return t('cab.applicationSubmission.fieldErrors.mustBeAccepted')
  }
  const minItems = normalized.match(/must contain at least (\d+)/)
  if (minItems) return t('errors.reasons.minItems', { count: Number(minItems[1]) })
  return describeRule(rule, t)
}

/** A required answer still missing, and the step it is asked on. */
export interface MissingAnswer {
  section: EntityDataSubSection
  field: string
  label: string
}

const labelKeyFor = (field: string) =>
  FIELD_LABELS[Object.keys(FIELD_LABELS).find((key) => key === field || key.endsWith(`.${field}`)) ?? field] ?? field

/** Every required answer still missing, in the order of the form. The stars read the same rules. */
export function listMissingAnswers(
  form: ApplicationFormValues,
  t: TFunction,
  sections: readonly EntityDataSubSection[] = subSections,
): MissingAnswer[] {
  return sections.flatMap((section): MissingAnswer[] =>
    section === 'specificationQuestions'
      ? unansweredSpecQuestions(form).map((question) => ({
          section,
          field: question.questionKey,
          label: t(`accreditation.entityData.fields.spec.${question.labelKey}`),
        }))
      : missingFields(section, form).map((field) => ({
          section,
          field,
          // without branches the same count is asked for the whole company
          label: t(labelKeyFor(field === 'employees' && form.hasBranches === 'no' ? 'totalEmployees' : field)),
        })),
  )
}

/** One message naming every missing answer; choosing one opens its step and marks the field. */
export function showMissingAnswers(
  missing: MissingAnswer[],
  t: TFunction,
  openSection: (section: EntityDataSubSection) => void,
): void {
  toast.error(t('cab.applicationSubmission.fieldErrors.title'), {
    fields: missing.map(({ section, field, label }) => ({
      id: `${section}.${field}`,
      label,
      onClick: () => {
        openSection(section)
        window.dispatchEvent(new CustomEvent(VALIDATION_EVENT, { detail: [{ path: field, label }] }))
      },
    })),
  })
}

export function formatCertificationSubmitError(error: unknown, t: TFunction): string {
  // Only validation failures (400/422) carry per-field details; everything else gets a plain message.
  if (!(error instanceof ApiError) || (error.status !== 400 && error.status !== 422)) {
    return getUserErrorMessage(error, t)
  }

  const issues = parseValidationIssues(error)
  if (issues.length === 0) return getUserErrorMessage(error, t)

  const lines = [
    ...new Set(
      issues.map(({ path, rule }) =>
        t('cab.applicationSubmission.fieldErrors.line', {
          field: labelForPath(path, t),
          reason: reasonForRule(rule, t),
        }),
      ),
    ),
  ]
  return [t('cab.applicationSubmission.fieldErrors.title'), ...lines.map((line) => `• ${line}`)].join('\n')
}
