import type { EntityDataSubSection, EntityDataViewTab } from '@/components/dashboard/EntityDataNav'
import type { StandardKey } from '@/components/dashboard/entityData/fieldTypes'
import { useApplicationForm } from '@/components/dashboard/entityData/ApplicationFormContext'
import { ApplicationPhaseStep } from '@/components/dashboard/entityData/ApplicationPhaseStep'
import { ConsultingReadinessStep } from '@/components/dashboard/entityData/ConsultingReadinessStep'
import { EntityDataDocumentsStep } from '@/components/dashboard/entityData/EntityDataDocumentsStep'
import { EntityDataFeedbackStep } from '@/components/dashboard/entityData/EntityDataFeedbackStep'
import { LegalDeclarationsStep } from '@/components/dashboard/entityData/LegalDeclarationsStep'
import { LegalIdentityStep } from '@/components/dashboard/entityData/LegalIdentityStep'
import { RejectedStep } from '@/components/dashboard/entityData/RejectedStep'
import { ScopeOfActivityStep } from '@/components/dashboard/entityData/ScopeOfActivityStep'
import { SpecificationQuestionsStep } from '@/components/dashboard/entityData/SpecificationQuestionsStep'
import type { ApplicationPhase } from '@/lib/api/certificationApplicationApi'

interface EntityDataFormProps {
  section: EntityDataSubSection
  viewTab: EntityDataViewTab
  selectedStandards?: StandardKey[]
  onSelectedStandardsChange?: (standards: StandardKey[]) => void
  onEditRejected?: () => void
  onOpenFeedback?: () => void
  /** Where the application stands, shown once it was sent. */
  phase?: ApplicationPhase | null
  /** Says it in the CAB's words instead of the client's. */
  forCab?: boolean
}

interface EntityDataSectionsStepProps {
  section: EntityDataSubSection
  selectedStandards?: StandardKey[]
  onSelectedStandardsChange?: (standards: StandardKey[]) => void
}

function EntityDataSectionsStep({
  section,
  selectedStandards,
  onSelectedStandardsChange,
}: EntityDataSectionsStepProps) {
  switch (section) {
    case 'legalIdentity':
      return (
        <LegalIdentityStep
          selectedStandards={selectedStandards}
          onSelectedStandardsChange={onSelectedStandardsChange}
        />
      )
    case 'scopeOfActivity':
      return <ScopeOfActivityStep />
    case 'consultingReadiness':
      return <ConsultingReadinessStep />
    case 'specificationQuestions':
      return <SpecificationQuestionsStep />
    case 'legalDeclarations':
      return <LegalDeclarationsStep />
    default:
      return null
  }
}

export function EntityDataForm({
  section,
  viewTab,
  selectedStandards,
  onSelectedStandardsChange,
  onEditRejected,
  onOpenFeedback,
  phase,
  forCab,
}: EntityDataFormProps) {
  // a sent application can be read, not changed: the browser switches every control inside off
  const locked = useApplicationForm().readOnly
  switch (viewTab) {
    case 'documents':
      return (
        <fieldset disabled={locked} className="locked-fields min-w-0">
          <EntityDataDocumentsStep />
        </fieldset>
      )
    case 'feedback':
      return <EntityDataFeedbackStep />
    case 'progress':
      return <ApplicationPhaseStep phase={phase} forCab={forCab} />
    case 'rejected':
      return (
        <RejectedStep
          onEditAndResubmit={onEditRejected}
          onOpenFeedback={onOpenFeedback}
        />
      )
    case 'entityData':
    default:
      return (
        <fieldset disabled={locked} className="locked-fields min-w-0">
          <EntityDataSectionsStep
            section={section}
            selectedStandards={selectedStandards}
            onSelectedStandardsChange={onSelectedStandardsChange}
          />
        </fieldset>
      )
  }
}
