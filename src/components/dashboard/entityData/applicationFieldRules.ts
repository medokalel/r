import type { EntityDataSubSection } from '@/components/dashboard/EntityDataNav'
import {
  SPEC_QUESTIONS,
  isSpecQuestionVisible,
  type ApplicationFormValues,
  type BranchFormValues,
} from '@/components/dashboard/entityData/applicationTypes'
import { isSpecAnswerComplete } from '@/components/dashboard/entityData/specQuestionOptions'

/**
 * What each step of the client request requires, in one place.
 *
 * The asterisk on a field and the check that decides whether the step can be
 * completed used to be two separate sets, and they had drifted: the scope step
 * refused to move on until the branch's employees in scope was filled, and that
 * field carried no star, so the button looked dead with nothing to fix. The star
 * and the gate now both read this list, so a field without a star cannot block a
 * step and a field that blocks a step always shows one.
 */

export type FieldSection = Extract<
  EntityDataSubSection,
  'legalIdentity' | 'scopeOfActivity' | 'consultingReadiness' | 'legalDeclarations'
>

interface FieldRule {
  /** The form value the field writes, as the step components name it. */
  field: string
  /** Whether the field shows a star for the form as it stands. */
  required: (form: ApplicationFormValues) => boolean
  /**
   * Fields that live on each entry of form.branches rather than on the form
   * itself. Returns true when that branch's value is present.
   */
  branchCheck?: (branch: BranchFormValues, form: ApplicationFormValues) => boolean
}

const always = () => true

const filled = (value: string | undefined | null) => Boolean(value && value.trim().length > 0)

const hasBranches = (form: ApplicationFormValues) => form.hasBranches !== 'no'

const usedConsultant = (form: ApplicationFormValues) => form.usedConsultant === 'yes'

/** Design and development is a clause of ISO 9001 (8.3) and ISO 13485 (7.3) only. */
export const asksDesign = (form: Pick<ApplicationFormValues, 'selectedStandards'>) =>
  form.selectedStandards.some((standard) => standard === 'iso9001' || standard === 'iso13485')

export const FIELD_RULES: Record<FieldSection, FieldRule[]> = {
  legalIdentity: [
    { field: 'selectedStandards', required: (form) => !form.otherStandardSelected },
    { field: 'otherStandard', required: (form) => form.otherStandardSelected },
    { field: 'organizationName', required: always },
    { field: 'headOfficeAddress', required: always },
    { field: 'auditSiteAddress', required: always },
    { field: 'commercialRegisterNumber', required: always },
    { field: 'allProductionLinesIncluded', required: always },
    { field: 'excludedReason', required: (form) => form.allProductionLinesIncluded === 'no' },
    { field: 'email', required: always },
    { field: 'country', required: always },
    { field: 'city', required: always },
    { field: 'representativeName', required: always },
    { field: 'jobTitle', required: always },
    { field: 'mobileNumber', required: always },
    { field: 'organizationNature', required: always },
    { field: 'mainActivity', required: always },
  ],
  scopeOfActivity: [
    { field: 'fieldOfWork', required: always },
    { field: 'economicFields', required: always },
    { field: 'productsServices', required: always },
    { field: 'annualCapacity', required: always },
    { field: 'technicalSpecifications', required: always },
    { field: 'hasBranches', required: always },
    // The list of branches is itself required: without a row there is nothing to
    // fill, so the branch-count control carries the star that explains the gate.
    { field: 'branches', required: hasBranches },
    // The fields below are read from each branch row; the star shows on the row.
    {
      field: 'employees',
      required: always,
      branchCheck: (branch) => filled(branch.employees),
    },
    {
      field: 'employeesInScope',
      required: always,
      // A company without branches still has to audit at least one employee.
      branchCheck: (branch, form) =>
        filled(branch.employeesInScope) &&
        (form.hasBranches === 'no' ? Number(branch.employeesInScope) >= 1 : true),
    },
    { field: 'shifts', required: hasBranches, branchCheck: (branch) => filled(branch.shifts) },
    {
      field: 'phase1ExpectedDate',
      required: hasBranches,
      branchCheck: (branch) => branch.phase1ExpectedDate !== undefined,
    },
    {
      field: 'branchName',
      required: hasBranches,
      // A branch picked from the organisation's saved branches carries its name.
      branchCheck: (branch) => filled(branch.branchName) || Boolean(branch.sourceBranchId),
    },
    { field: 'address', required: hasBranches, branchCheck: (branch) => filled(branch.address) },
    {
      field: 'integratedSystem',
      required: hasBranches,
      branchCheck: (branch) => branch.integratedSystem !== '',
    },
    {
      field: 'centralManagement',
      required: hasBranches,
      branchCheck: (branch) => branch.centralManagement !== '',
    },
    { field: 'activities', required: hasBranches, branchCheck: (branch) => filled(branch.activities) },
    { field: 'products', required: hasBranches, branchCheck: (branch) => filled(branch.products) },
    {
      field: 'technicalCommunication',
      required: hasBranches,
      branchCheck: (branch) => filled(branch.technicalCommunication),
    },
  ],
  consultingReadiness: [
    { field: 'usedConsultant', required: always },
    { field: 'consultantName', required: usedConsultant },
    { field: 'consultantCvAttached', required: usedConsultant },
    { field: 'consultancyMonths', required: usedConsultant },
    { field: 'systemLanguages', required: always },
    { field: 'easyAccess', required: always },
    { field: 'safetyProcedures', required: always },
    { field: 'usesSubcontractors', required: always },
    { field: 'designActivity', required: asksDesign },
    { field: 'designException', required: (form) => asksDesign(form) && form.designActivity === 'no' },
  ],
  legalDeclarations: [
    { field: 'signatoryName', required: always },
    { field: 'declarationDate', required: always },
    { field: 'signatorySignature', required: always },
    { field: 'certificateNameAr', required: always },
    { field: 'certificateNameEn', required: always },
    { field: 'certificateAddressAr', required: always },
    { field: 'certificateAddressEn', required: always },
    { field: 'certificateScopeAr', required: always },
    { field: 'certificateScopeEn', required: always },
    { field: 'agreed', required: always },
  ],
}

/** Whether the star shows on this field, from the same rule the step gate uses. */
export function isFieldRequired(
  section: FieldSection,
  field: string,
  form: ApplicationFormValues,
): boolean {
  const rule = FIELD_RULES[section].find((entry) => entry.field === field)
  return rule ? rule.required(form) : false
}

function ruleIsMissing(rule: FieldRule, form: ApplicationFormValues): boolean {
  if (!rule.required(form)) return false
  if (rule.branchCheck) {
    if (form.branches.length === 0) return true
    return form.branches.some((branch) => !rule.branchCheck!(branch, form))
  }
  return !isFilled((form as unknown as Record<string, unknown>)[rule.field])
}

function isFilled(value: unknown): boolean {
  if (typeof value === 'boolean') return value
  if (value instanceof Date) return true
  if (Array.isArray(value)) return value.length > 0
  if (value === null || value === undefined) return false
  if (typeof value === 'string') return filled(value)
  return true
}

/** The fields still empty on a step. */
export function missingFields(section: FieldSection, form: ApplicationFormValues): string[] {
  return FIELD_RULES[section]
    .filter((rule) => ruleIsMissing(rule, form))
    .map((rule) => rule.field)
}

/** A step is complete when every required field is filled. */
export function isFieldSectionComplete(section: FieldSection, form: ApplicationFormValues): boolean {
  return missingFields(section, form).length === 0
}

/** The specification questions have no fixed list: every visible question must be answered. */
export function unansweredSpecQuestions(form: ApplicationFormValues) {
  return SPEC_QUESTIONS.filter(
    (question) =>
      form.selectedStandards.some((standard) => standard.toUpperCase() === question.certificateCode) &&
      isSpecQuestionVisible(question, form.specAnswers) &&
      !isSpecAnswerComplete(question.questionKey, question.widget, form.specAnswers),
  )
}
