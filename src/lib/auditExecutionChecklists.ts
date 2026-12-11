import type { AuditChecklistSection, ChecklistResultValue } from '@/lib/api/cabAuditPlanningApi'
import type { AuditChecklist } from '@/lib/auditChecklistTypes'

/** Id of the section an assigned checklist becomes: `lib:` for the platform library, `cab:` for the CAB's own. */
export const sectionIdOf = (checklist: AuditChecklist) => `${checklist.source === 'cab' ? 'cab' : 'lib'}:${checklist.id}`

/** An assigned checklist section with one empty result per requirement. */
export function sectionFromChecklist(
  checklist: AuditChecklist,
  tag: string,
  assignedAuditor: string,
): AuditChecklistSection {
  const id = sectionIdOf(checklist)
  return {
    id,
    title: checklist.name,
    libraryTag: tag,
    assignedAuditor,
    items: checklist.items.map((item, index) => ({
      id: `${id}-${index + 1}`,
      clauseRef: item.clause || item.code,
      title: item.title,
      mandatory: item.mandatory,
      description: item.requirement,
      whatToLookFor: item.guidance,
      evidenceToAskFor: item.evidencePrompts,
      result: '' as ChecklistResultValue,
      evidenceNotes: '',
      documentsSampled: '',
      peopleInterviewed: '',
    })),
  }
}
