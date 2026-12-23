export type WorkflowStepStatus = 'completed' | 'inProgress' | 'pending'
export type AssessmentStatus = 'feasible' | 'partiallyFeasible' | 'notFeasible' | 'notApplicable'

export interface FeasibilityAssessmentRow {
  id: number
  areaKey: string
  assessment: string
  status: AssessmentStatus
  comments: string
}

export interface CabApplicationTechnicalFeasibility {
  applicationId: string
  status: 'inProgress'
  /** The application's real status, so the page can refuse a rejected one (finding 1). */
  applicationStatus: string
  client: string
  applicationType: string
  certificationBody: string
  primaryStandard: string
  sitesCount: number
  requestedOnDate: string
  requestedOnTime: string
  requestedBy: { name: string; initials: string; role: string }
  documentCount: number
  assessmentDueDate: string
 
  assessments: FeasibilityAssessmentRow[]
  feasibleCount: number
  totalAssessments: number
  feasibilityPercent: number
  auditTeam: Array<{
    name: string
    initials: string
    roleKey: string
    certification: string
    experience: string
    color: string
  }>
  resources: Array<{ key: string; available: boolean }>
  internalComments: Array<{
    author: string
    initials: string
    role: string
    date: string
    time: string
    text: string
    color: string
  }>
  workflowSteps: Array<{ key: string; status: WorkflowStepStatus }>
}

const AREAS = [
  'scopeComplexity',
  'applicableStandards',
  'auditTeamAvailability',
  'technicalExpertise',
  'siteAccessibility',
  'resourceAvailability',
  'timelineScheduling',
  'regulatoryRequirements',
] as const

const EMPTY_STEPS: CabApplicationTechnicalFeasibility['workflowSteps'] = [
  'application', 'applicationReview', 'informationRequired', 'technicalFeasibility', 'quotation',
  'quotationApproval', 'payment', 'invoicing', 'contracting', 'auditPlanning',
].map((key) => ({ key, status: 'pending' as WorkflowStepStatus }))

const BLANK: CabApplicationTechnicalFeasibility = {
  applicationId: '',
  status: 'inProgress',
  applicationStatus: '',
  client: '',
  applicationType: '',
  certificationBody: '',
  primaryStandard: '',
  sitesCount: 0,
  requestedOnDate: '',
  requestedOnTime: '',
  requestedBy: { name: '', initials: '', role: '' },
  documentCount: 0,
  assessmentDueDate: '',
  assessments: [],
  feasibleCount: 0,
  totalAssessments: 0,
  feasibilityPercent: 0,
  auditTeam: [],
  resources: [],
  internalComments: [],
  workflowSteps: EMPTY_STEPS,
}

/** Feasibility checks that can be answered from the application itself and the CAB's own scheme list. */
export async function getCabApplicationTechnicalFeasibility(
  applicationId?: string,
  clientId?: string,
): Promise<CabApplicationTechnicalFeasibility> {
  const { loadCabApplicationOverlay } = await import('@/lib/api/cabCertificationApplicationApi')
  const overlay = await loadCabApplicationOverlay(applicationId, clientId)
  if (!overlay) return BLANK

  const { application, standards, submittedDate, clientName } = overlay
  const { cabDisplayName, getCabProfile } = await import('@/lib/api/cabApi')
  const cab = await getCabProfile().then((r) => r.cab).catch(() => null)
  const cabSchemes = (cab?.schemes ?? []).map((x) => x.schemeName.toLowerCase())
  const covered = standards.filter((x) => cabSchemes.some((c) => x.toLowerCase().includes(c) || c.includes(x.toLowerCase())))
  const sites = Math.max(1, application.branches?.length ?? 1)
  const scopeText = application.legalInfo?.mainActivity || application.operationalInfo?.productsServices || ''
  const NA = { status: 'notApplicable' as AssessmentStatus, assessment: 'Not assessed yet', comments: '' }

  const rows: Record<string, Omit<FeasibilityAssessmentRow, 'id' | 'areaKey'>> = {
    scopeComplexity: scopeText
      ? { status: 'feasible', assessment: scopeText, comments: application.operationalInfo?.fieldOfWork ?? '' }
      : { status: 'partiallyFeasible', assessment: 'No scope description in the application', comments: '' },
    applicableStandards: standards.length === 0
      ? { status: 'partiallyFeasible', assessment: 'No standard selected', comments: '' }
      : covered.length === standards.length
        ? { status: 'feasible', assessment: standards.join(', '), comments: 'Covered by the certification body schemes' }
        : { status: 'notFeasible', assessment: standards.join(', '), comments: 'Not all requested standards are in the certification body schemes' },
    siteAccessibility: { status: 'feasible', assessment: `${sites} site(s) declared`, comments: application.legalInfo?.auditSiteAddress ?? '' },
  }
  const assessments: FeasibilityAssessmentRow[] = AREAS.map((areaKey, i) => ({ id: i + 1, areaKey, ...(rows[areaKey] ?? NA) }))
  const feasible = assessments.filter((r) => r.status === 'feasible').length
  const assessed = assessments.filter((r) => r.status !== 'notApplicable').length
  const beyondReview = ['APPROVED', 'QUOTATION_CREATED', 'QUOTATION_ISSUED', 'QUOTATION_ACCEPTED', 'QUOTATION_REJECTED'].includes(application.status)
  const done = (key: string): WorkflowStepStatus => (key === 'application' || (key === 'applicationReview' && application.status !== 'SUBMITTED') ? 'completed' : 'pending')

  return {
    ...BLANK,
    applicationId: application.orderNumber || application.id,
    applicationStatus: application.status,
    client: clientName,
    applicationType: application.legalInfo?.requestType === 'RENEWAL' ? 'Renewal' : 'Initial Certification',
    certificationBody: cabDisplayName(cab),
    primaryStandard: standards[0] ?? '',
    sitesCount: sites,
    requestedOnDate: submittedDate.toLocaleDateString(),
    requestedOnTime: submittedDate.toLocaleTimeString(),
    documentCount: application.documents?.length ?? 0,
    assessments,
    feasibleCount: feasible,
    totalAssessments: assessed,
    feasibilityPercent: assessed ? Math.round((feasible / assessed) * 100) : 0,
    workflowSteps: EMPTY_STEPS.map((step) => ({
      key: step.key,
      status: step.key === 'technicalFeasibility' ? (beyondReview ? 'completed' : 'inProgress') : step.key === 'quotation' && beyondReview ? 'inProgress' : done(step.key),
    })),
  }
}
