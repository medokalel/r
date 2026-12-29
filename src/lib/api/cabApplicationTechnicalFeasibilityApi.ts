import { loadCabApplicationOverlay } from '@/lib/api/cabCertificationApplicationApi'
import { cabDisplayName, getCabProfile } from '@/lib/api/cabApi'
import { getStoredPersonnel } from '@/lib/api/cabCompetenceApi'
import { loadPersonnelRegister } from '@/lib/teamSelection/personnelRegisterApi'
import { getRegister } from '@/lib/teamSelection/personnelRegister'
import { fetchAuditPlans } from '@/lib/api/cabAuditPlanningApi'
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

export interface FeasibilityTeamMember {
  id: string
  name: string
  initials: string
  roleKey: string
  certification: string
  experience: string
  color: string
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
  auditTeam: FeasibilityTeamMember[]
  availablePersonnel: FeasibilityTeamMember[]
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
  auditTeam: [],
  availablePersonnel: [],
  resources: [],
  internalComments: [],
  workflowSteps: EMPTY_STEPS,
}

export interface FeasibilityChange {
  rows?: Partial<Record<string, { status: AssessmentStatus; comments: string }>>
  teamIds?: string[]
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
    const saved = await saveFeasibility(applicationId, draft)
    localStorage.removeItem(key)
    return saved
  } catch {
    return {}
  }
}

const TEAM_COLORS = ['#1236a3', '#0f766e', '#7c3aed', '#b45309']

function initialsFromName(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('') || 'AU'
  )
}

export function computeFeasibilityMetrics(
  assessments: FeasibilityAssessmentRow[],
  auditTeam: FeasibilityTeamMember[],
) {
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
    notFeasibleCount === 0 &&
    auditTeam.length > 0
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
  const [, cab, plans] = await Promise.all([
    inPlan('COMPETENCE') ? loadPersonnelRegister().catch(() => undefined) : undefined,
    getCabProfile().then((r) => r.cab).catch(() => null),
    fetchAuditPlans().catch(() => []),
  ])
  const cabSchemes = (cab?.schemes ?? []).map((x) => x.schemeName.toLowerCase())
  const covered = standards.filter((x) => cabSchemes.some((c) => x.toLowerCase().includes(c) || c.includes(x.toLowerCase())))
  const sites = Math.max(1, application.branches?.length ?? 1)
  const scopeText = application.legalInfo?.mainActivity || application.operationalInfo?.productsServices || ''
  const PENDING_ROW = { status: 'pending' as AssessmentStatus, assessment: 'Not assessed yet', comments: '' }

  const registerPeople = getRegister().people
  const storedPersonnel = getStoredPersonnel().filter((person) =>
    ['Lead Auditor', 'Auditor', 'Technical Expert'].includes(person.role),
  )

  const mergedPersonnelMap = new Map<string, FeasibilityTeamMember>()
  registerPeople.forEach((person, index) => {
    mergedPersonnelMap.set(person.id, {
      id: person.id,
      name: person.name,
      initials: initialsFromName(person.name),
      roleKey: person.competenceRole === 'Lead Auditor' ? 'leadAuditor' : 'auditor',
      certification: (person.standards ?? []).join(', ') || standards[0] || '—',
      experience: `${person.experienceYears ? Math.max(1, person.experienceYears) : 5} yrs`,
      color: TEAM_COLORS[index % TEAM_COLORS.length],
    })
  })
  storedPersonnel.forEach((person, index) => {
    if (!mergedPersonnelMap.has(person.id)) {
      mergedPersonnelMap.set(person.id, {
        id: person.id,
        name: person.name,
        initials: initialsFromName(person.name),
        roleKey: person.role === 'Lead Auditor' ? 'leadAuditor' : 'auditor',
        certification: (person.schemes ?? []).join(', ') || standards[0] || '—',
        experience: '5 yrs',
        color: TEAM_COLORS[index % TEAM_COLORS.length],
      })
    }
  })

  // Hydrate team from an existing AuditPlan linked to this application when no local override is saved
  const matchingPlans = plans.filter(
    (plan) =>
      (Boolean(application.orderNumber) && plan.applicationNumber === application.orderNumber) ||
      plan.applicationNumber === application.id,
  )
  const planTeamIds: string[] = []
  for (const plan of matchingPlans) {
    if (plan.teamMembers?.length) {
      plan.teamMembers.forEach((tm, idx) => {
        const byId = mergedPersonnelMap.get(tm.id)
        const byName = [...mergedPersonnelMap.values()].find(
          (m) => m.name.trim().toLowerCase() === tm.name.trim().toLowerCase(),
        )
        const resolved = byId ?? byName
        if (resolved) {
          if (!planTeamIds.includes(resolved.id)) planTeamIds.push(resolved.id)
        } else if (tm.name?.trim()) {
          const syntheticId = tm.id || `plan-member-${idx}-${tm.name.trim().toLowerCase()}`
          mergedPersonnelMap.set(syntheticId, {
            id: syntheticId,
            name: tm.name.trim(),
            initials: initialsFromName(tm.name),
            roleKey: /lead/i.test(tm.role) ? 'leadAuditor' : 'auditor',
            certification: standards.join(', ') || plan.standardName || '—',
            experience: '5 yrs',
            color: TEAM_COLORS[mergedPersonnelMap.size % TEAM_COLORS.length],
          })
          planTeamIds.push(syntheticId)
        }
      })
    } else {
      const names = [...new Set([plan.leadAuditor, ...(plan.auditTeam ?? [])].filter(Boolean))]
      names.forEach((rawName, idx) => {
        const cleanName = rawName.trim()
        if (!cleanName) return
        const byName = [...mergedPersonnelMap.values()].find(
          (m) => m.name.trim().toLowerCase() === cleanName.toLowerCase(),
        )
        if (byName) {
          if (!planTeamIds.includes(byName.id)) planTeamIds.push(byName.id)
        } else {
          const syntheticId = `plan-name-${idx}-${cleanName.toLowerCase()}`
          mergedPersonnelMap.set(syntheticId, {
            id: syntheticId,
            name: cleanName,
            initials: initialsFromName(cleanName),
            roleKey: cleanName === plan.leadAuditor?.trim() ? 'leadAuditor' : 'auditor',
            certification: standards.join(', ') || plan.standardName || '—',
            experience: '5 yrs',
            color: TEAM_COLORS[mergedPersonnelMap.size % TEAM_COLORS.length],
          })
          planTeamIds.push(syntheticId)
        }
      })
    }
  }

  const availablePersonnel = [...mergedPersonnelMap.values()]

  const saved = application.technicalFeasibility ?? (await moveFromBrowser(application.id))
  const effectiveTeamIds = saved.teamIds !== undefined ? saved.teamIds : planTeamIds
  const auditTeam = effectiveTeamIds.length
    ? availablePersonnel.filter((member) => effectiveTeamIds.includes(member.id))
    : []

  const resources = [
    { key: 'sectorSpecialists', available: availablePersonnel.length > 0 },
    { key: 'technicalExpertsOnCall', available: auditTeam.length > 0 },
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

  const metrics = computeFeasibilityMetrics(assessments, auditTeam)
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
    auditTeam,
    availablePersonnel,
    resources,
    ...metrics,
    workflowSteps: EMPTY_STEPS.map((step) => ({
      key: step.key,
      status: step.key === 'technicalFeasibility' ? (beyondReview ? 'completed' : 'inProgress') : step.key === 'quotation' && beyondReview ? 'inProgress' : done(step.key),
    })),
  }
}
