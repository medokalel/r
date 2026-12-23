import type { EntityDataSubSection } from '@/components/dashboard/EntityDataNav'
import type { ApplicationFormValues } from '@/components/dashboard/entityData/applicationTypes'
import {
  areSpecQuestionsComplete,
  isFieldSectionComplete,
  type FieldSection,
} from '@/components/dashboard/entityData/applicationFieldRules'

/** The steps whose fields are listed in FIELD_RULES; the rest have no fixed field list. */
const RULED_SECTIONS: FieldSection[] = [
  'legalIdentity',
  'scopeOfActivity',
  'consultingReadiness',
  'legalDeclarations',
]

/**
 * Whether a step can be completed. Every rule comes from applicationFieldRules,
 * the same list that decides which fields show a star, so a step cannot be
 * blocked by a field the client was never told was required.
 */
export function isSectionComplete(
  section: EntityDataSubSection,
  form: ApplicationFormValues,
): boolean {
  if (section === 'specificationQuestions') return areSpecQuestionsComplete(form)
  if (!RULED_SECTIONS.includes(section as FieldSection)) return true
  return isFieldSectionComplete(section as FieldSection, form)
}
