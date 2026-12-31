import { isScheme } from '@/lib/accreditedScheme'
import { loadCabApplicationOverlay } from '@/lib/api/cabCertificationApplicationApi'
import { cabDisplayName, getCabProfile } from '@/lib/api/cabApi'
import { loadPersonnelRegister } from '@/lib/teamSelection/personnelRegisterApi'
import { getRegister } from '@/lib/teamSelection/personnelRegister'
import { inPlan } from '@/lib/subscription/store'
import { authorizedRequest } from '@/lib/api/authorizedClient'
export type WorkflowStepStatus = 'completed' | 'inProgress' | 'pending'
export type AssessmentStatus = 'feasible' | 'partiallyFeasible' | 'notFeasible' | 'notApplicable' | 'pending'

export interface FeasibilityAssessmentRow {
  id: number
  areaKey: string
  assessment: string
  status: AssessmentStatus
  comments: string
}

export interface CabApplicationTechnicalFeasibility {
  rawApplicationId: string
  applicationId: string
  status: 'inProgress' | 'feasible' | 'notFeasible'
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
  unassessedCount: number
  notFeasibleCount: number
  totalAssessments: number
  feasibilityPercent: number
  isFeasible: boolean
  resources: Array<{ key: string; available: boolean }>
  workflowSteps: Array<{ key: string; status: WorkflowStepStatus }>
  /** What was worked out from the application and is not on the server yet: goes with the next save. */
  filledIn: FeasibilityChange
}

const AREAS = [
  'scopeComplexity',
  'applicableStandards',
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
  rawApplicationId: '',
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
  unassessedCount: 0,
  notFeasibleCount: 0,
  totalAssessments: 0,
  feasibilityPercent: 0,
  isFeasible: false,
  resources: [],
  workflowSteps: EMPTY_STEPS,
  filledIn: {},
}

export interface FeasibilityChange {
  rows?: Partial<Record<string, { status: AssessmentStatus; comments: string }>>
}

/** Saves what was changed in the assessment; the server keeps the other rows as they are. */
export const saveFeasibility = (applicationId: string, change: FeasibilityChange): Promise<FeasibilityChange> =>
  authorizedRequest(`/cab/certification-applications/${encodeURIComponent(applicationId)}/feasibility`, { method: 'PUT', body: JSON.stringify(change) })

/** An assessment written before the server kept them, moved there by the first person who may write it. */
async function moveFromBrowser(applicationId: string): Promise<FeasibilityChange> {
  const key = `icasco_cab_tech_feasibility_v1_${applicationId}`
  try {
    const draft = JSON.parse(localStorage.getItem(key) ?? 'null') as FeasibilityChange | null
    if (!draft) return {}
    const saved = await saveFeasibility(applicationId, { rows: Object.fromEntries(AREAS.flatMap((area) => (draft.rows?.[area] ? [[area, draft.rows[area]]] : []))) })
    localStorage.removeItem(key)
    return saved
  } catch {
    return {}
  }
}

/** Whether a saved assessment allows a quotation: the rule the server applies. */
export function isStoredFeasibilityComplete(saved?: FeasibilityChange | null): boolean {
  const assessments = AREAS.map((areaKey, id) => ({ id, areaKey, assessment: '', comments: '', status: saved?.rows?.[areaKey]?.status ?? ('pending' as const) }))
  return computeFeasibilityMetrics(assessments).isFeasible
}

export function computeFeasibilityMetrics(assessments: FeasibilityAssessmentRow[]) {
  const applicable = assessments.filter((r) => r.status !== 'notApplicable')
  const feasibleCount = applicable.filter((r) => r.status === 'feasible').length
  const partialCount = applicable.filter((r) => r.status === 'partiallyFeasible').length
  const unassessedCount = assessments.filter((r) => r.status === 'pending').length
  const notFeasibleCount = assessments.filter((r) => r.status === 'notFeasible').length
  const totalAssessments = applicable.length
  const feasibilityPercent = totalAssessments
    ? Math.round(((feasibleCount + partialCount * 0.5) / totalAssessments) * 100)
    : 0
  const isFeasible =
    totalAssessments > 0 &&
    unassessedCount === 0 &&
    notFeasibleCount === 0
  const status: CabApplicationTechnicalFeasibility['status'] =
    notFeasibleCount > 0 ? 'notFeasible' : isFeasible ? 'feasible' : 'inProgress'
  return {
    feasibleCount,
    unassessedCount,
    notFeasibleCount,
    totalAssessments,
    feasibilityPercent,
    isFeasible,
    status,
  }
}

/** Feasibility checks that can be answered from the application itself and the CAB's own scheme list. */
export async function getCabApplicationTechnicalFeasibility(
  applicationId?: string,
  clientId?: string,
): Promise<CabApplicationTechnicalFeasibility> {
  const overlay = await loadCabApplicationOverlay(applicationId, clientId)
  if (!overlay) return BLANK

  const { application, standards, submittedDate, clientName } = overlay
  const [, cab] = await Promise.all([
    inPlan('COMPETENCE') ? loadPersonnelRegister().catch(() => undefined) : undefined,
    getCabProfile().then((r) => r.cab).catch(() => null),
  ])
  const cabSchemes = (cab?.schemes ?? []).map((x) => x.schemeName)
  const covered = standards.filter((x) => cabSchemes.some((c) => isScheme(c, x) || isScheme(x, c)))
  const sites = Math.max(1, application.branches?.length ?? 1)
  const scopeText = application.legalInfo?.mainActivity || application.operationalInfo?.productsServices || ''
  const PENDING_ROW = { status: 'pending' as AssessmentStatus, assessment: 'Not assessed yet', comments: '' }

  const saved = application.technicalFeasibility ?? (await moveFromBrowser(application.id))
  const hasPeople = getRegister().people.length > 0
  const resources = [
    { key: 'sectorSpecialists', available: hasPeople },
    { key: 'technicalExpertsOnCall', available: hasPeople },
    { key: 'documentReviewers', available: true },
    { key: 'travelResources', available: true },
  ]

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
  const assessments: FeasibilityAssessmentRow[] = AREAS.map((areaKey, i) => {
    const baseRow = rows[areaKey] ?? PENDING_ROW
    const override = saved.rows?.[areaKey]
    return {
      id: i + 1,
      areaKey,
      ...baseRow,
      ...(override ? { status: override.status, comments: override.comments } : {}),
    }
  })

  const metrics = computeFeasibilityMetrics(assessments)
  const beyondReview = ['QUOTATION_CREATED', 'QUOTATION_ISSUED', 'QUOTATION_ACCEPTED', 'QUOTATION_REJECTED'].includes(application.status)
  const done = (key: string): WorkflowStepStatus => (key === 'application' || (key === 'applicationReview' && application.status !== 'SUBMITTED') ? 'completed' : 'pending')

  return {
    ...BLANK,
    rawApplicationId: application.id,
    applicationId: application.orderNumber || application.id,
    applicationStatus: application.status,
    client: clientName,
    applicationType: application.legalInfo?.requestType === 'RENEWAL' ? 'Renewal' : 'Initial Certification',
    certificationBody: cabDisplayName(cab) || '—',
    primaryStandard: standards[0] ?? '',
    sitesCount: sites,
    requestedOnDate: submittedDate.toLocaleDateString(),
    requestedOnTime: submittedDate.toLocaleTimeString(),
    documentCount: application.documents?.length ?? 0,
    assessments,
    resources,
    ...metrics,
    filledIn: {
      rows: Object.fromEntries(assessments.filter((row) => row.status !== 'pending' && !saved.rows?.[row.areaKey]).map((row) => [row.areaKey, { status: row.status, comments: row.comments }])),
    },
    workflowSteps: EMPTY_STEPS.map((step) => ({
      key: step.key,
      status: step.key === 'technicalFeasibility' ? (beyondReview ? 'completed' : 'inProgress') : step.key === 'quotation' && beyondReview ? 'inProgress' : done(step.key),
    })),
  }
}
