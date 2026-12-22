export type LeadStageId =
  | 'new_lead'
  | 'qualified'
  | 'needs_analysis'
  | 'proposal_sent'
  | 'negotiation'
  | 'won'

export type LeadSource =
  | 'Added by team'
  | 'Client portal'
  | 'Referral'
  | 'Website'
  | 'Tender'

export interface LeadActivityItem {
  id: string
  title: string
  actor: string
  timestamp: string
  type: 'stage' | 'checklist' | 'created' | 'note'
}

export interface SalesLead {
  id: string
  leadCode: string
  companyName: string
  contactPerson: string
  contactRole?: string
  email: string
  phone: string
  city: string
  sector: string
  standards: string[]
  employees: number
  sites: number
  estimatedValueSar: number
  source: LeadSource
  owner: string
  stage: LeadStageId
  checklistCompleted: string[]
  nextAction?: string
  nextActionDate?: string
  activities: LeadActivityItem[]
  overdue?: boolean
  createdAt: string
}

export interface LeadStageConfig {
  id: LeadStageId
  stepNumber: number
  labelKey: string
  defaultLabel: string
  descriptionKey: string
  defaultDescription: string
  weight: number
  badgeClassName: string
  checklist: string[]
}

export const LEAD_STAGES: LeadStageConfig[] = [
  {
    id: 'new_lead',
    stepNumber: 1,
    labelKey: 'cab.salesHub.stages.new_lead.label',
    defaultLabel: 'New lead',
    descriptionKey: 'cab.salesHub.stages.new_lead.description',
    defaultDescription: 'Received from the portal or added by the team.',
    weight: 0.1,
    badgeClassName: 'bg-[#f1f5f9] text-[#475569]',
    checklist: [
      'Acknowledge the lead within 24 hours',
      'Assign an owner',
      'Check the audit client register for duplicates',
    ],
  },
  {
    id: 'qualified',
    stepNumber: 2,
    labelKey: 'cab.salesHub.stages.qualified.label',
    defaultLabel: 'Qualified',
    descriptionKey: 'cab.salesHub.stages.qualified.description',
    defaultDescription: 'Contact made and fit with our scope confirmed.',
    weight: 0.25,
    badgeClassName: 'bg-[#e8edfc] text-primary',
    checklist: [
      'First call or meeting held',
      'Standards and certification need confirmed',
      'Within our accreditation scope (IAF code)',
      'Decision maker identified',
    ],
  },
  {
    id: 'needs_analysis',
    stepNumber: 3,
    labelKey: 'cab.salesHub.stages.needs_analysis.label',
    defaultLabel: 'Needs analysis',
    descriptionKey: 'cab.salesHub.stages.needs_analysis.description',
    defaultDescription: 'Scope, sites and headcount collected.',
    weight: 0.5,
    badgeClassName: 'bg-[#e8edfc] text-primary',
    checklist: [
      'Headcount, shifts and sites collected',
      'Certification type set (initial, transfer or recertification)',
      'Impartiality check passed (no consultancy conflict)',
      'Target audit date agreed',
    ],
  },
  {
    id: 'proposal_sent',
    stepNumber: 4,
    labelKey: 'cab.salesHub.stages.proposal_sent.label',
    defaultLabel: 'Proposal sent',
    descriptionKey: 'cab.salesHub.stages.proposal_sent.description',
    defaultDescription: 'Audit time calculated and quotation sent.',
    weight: 0.7,
    badgeClassName: 'bg-[#fef3c6] text-[#a58401]',
    checklist: [
      'Audit time calculated (IAF MD 5)',
      'Quotation approved internally',
      'Proposal sent and walkthrough held',
    ],
  },
  {
    id: 'negotiation',
    stepNumber: 5,
    labelKey: 'cab.salesHub.stages.negotiation.label',
    defaultLabel: 'Negotiation',
    descriptionKey: 'cab.salesHub.stages.negotiation.description',
    defaultDescription: 'Terms and price being agreed.',
    weight: 0.85,
    badgeClassName: 'bg-[#ffedd5] text-[#c2410c]',
    checklist: [
      'Client questions answered',
      'Final price approved by the authorised person',
      'Certification agreement terms shared',
    ],
  },
  {
    id: 'won',
    stepNumber: 6,
    labelKey: 'cab.salesHub.stages.won.label',
    defaultLabel: 'Won',
    descriptionKey: 'cab.salesHub.stages.won.description',
    defaultDescription: 'Signed certification agreement received.',
    weight: 1.0,
    badgeClassName: 'bg-[#eafaf1] text-[#16a34a]',
    checklist: [
      'Offer accepted and agreement signed',
      'Converted to an audit client',
      'Application opened',
      'Handed over to audit planning',
    ],
  },
]

export const LEAD_OWNERS = [
  'Unassigned',
] as const

export const LEAD_SOURCES: LeadSource[] = [
  'Added by team',
  'Client portal',
  'Referral',
  'Website',
  'Tender',
]

const STORAGE_KEY = 'icasco_cab_sales_hub_leads_v4'
const LOST_COUNT_DEFAULT = 0

const DEFAULT_DEMO_LEADS: SalesLead[] = []

export function getSalesHubLeads(): SalesLead[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_DEMO_LEADS))
      return DEFAULT_DEMO_LEADS
    }
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) return parsed
    return DEFAULT_DEMO_LEADS
  } catch {
    return DEFAULT_DEMO_LEADS
  }
}

export function getSalesHubLeadById(leadId: string): SalesLead | undefined {
  return getSalesHubLeads().find((lead) => lead.id === leadId)
}

export function saveSalesHubLeads(leads: SalesLead[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(leads))
  } catch {
    // Ignore storage quota errors
  }
}

export interface CreateSalesLeadInput {
  companyName: string
  contactPerson: string
  contactRole?: string
  email: string
  phone: string
  city: string
  sector: string
  standardsText: string
  employees: number
  sites: number
  estimatedValueSar: number
  source: LeadSource
  owner: string
}

export function createSalesLead(input: CreateSalesLeadInput): SalesLead[] {
  const current = getSalesHubLeads()
  const standards = input.standardsText
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

  const nextNum = 200 + current.length + 1
  const nowStamp = new Date().toISOString().slice(0, 16).replace('T', ' ')
  const newLead: SalesLead = {
    id: `lead-${Date.now()}`,
    leadCode: `LD-0${nextNum}`,
    companyName: input.companyName.trim(),
    contactPerson: input.contactPerson.trim(),
    contactRole: input.contactRole?.trim() || 'Quality Manager',
    email: input.email.trim(),
    phone: input.phone.trim(),
    city: input.city.trim() || 'Riyadh',
    sector: input.sector.trim() || 'General',
    standards: standards.length > 0 ? standards : ['ISO 9001:2015'],
    employees: Math.max(1, Number(input.employees) || 1),
    sites: Math.max(1, Number(input.sites) || 1),
    estimatedValueSar: Math.max(0, Number(input.estimatedValueSar) || 0),
    source: input.source,
    owner: input.owner || 'Unassigned',
    stage: 'new_lead',
    checklistCompleted: [],
    nextAction: '',
    nextActionDate: '',
    activities: [
      {
        id: `act-${Date.now()}`,
        title: `Lead created (${input.source})`,
        actor: input.owner || 'Team',
        timestamp: nowStamp,
        type: 'created',
      },
    ],
    overdue: false,
    createdAt: new Date().toISOString().slice(0, 10),
  }

  const next = [newLead, ...current]
  saveSalesHubLeads(next)
  return next
}

export function updateSalesLead(
  leadId: string,
  input: CreateSalesLeadInput,
): SalesLead[] {
  const current = getSalesHubLeads()
  const standards = input.standardsText
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

  const next = current.map((lead) =>
    lead.id === leadId
      ? {
          ...lead,
          companyName: input.companyName.trim(),
          contactPerson: input.contactPerson.trim(),
          contactRole:
            input.contactRole?.trim() || lead.contactRole || 'Quality Manager',
          email: input.email.trim(),
          phone: input.phone.trim(),
          city: input.city.trim() || 'Riyadh',
          sector: input.sector.trim() || 'General',
          standards: standards.length > 0 ? standards : ['ISO 9001:2015'],
          employees: Math.max(1, Number(input.employees) || 1),
          sites: Math.max(1, Number(input.sites) || 1),
          estimatedValueSar: Math.max(0, Number(input.estimatedValueSar) || 0),
          source: input.source,
          owner: input.owner || 'Unassigned',
        }
      : lead,
  )
  saveSalesHubLeads(next)
  return next
}

export function computeSalesHubMetrics(leads: SalesLead[]) {
  const openLeads = leads.filter((l) => l.stage !== 'won')
  const wonLeads = leads.filter((l) => l.stage === 'won')
  const openCount = openLeads.length
  const unassignedOpenCount = openLeads.filter(
    (l) => !l.owner || l.owner === 'Unassigned',
  ).length

  const pipelineValueSar = openLeads.reduce(
    (sum, l) => sum + (Number(l.estimatedValueSar) || 0),
    0,
  )

  const weightedForecastSar = Math.round(
    openLeads.reduce((sum, lead) => {
      const stageCfg = LEAD_STAGES.find((s) => s.id === lead.stage)
      const weight = stageCfg?.weight ?? 0.1
      return sum + (Number(lead.estimatedValueSar) || 0) * weight
    }, 0),
  )

  const weightedPct =
    pipelineValueSar > 0
      ? Math.round((weightedForecastSar / pipelineValueSar) * 100)
      : 0

  const wonCount = wonLeads.length
  const lostCount = LOST_COUNT_DEFAULT
  const totalClosed = wonCount + lostCount
  const winRatePct =
    totalClosed > 0 ? Math.round((wonCount / totalClosed) * 100) : 0

  const needsActionCount = openLeads.filter((l) => l.overdue).length

  return {
    openCount,
    unassignedOpenCount,
    pipelineValueSar,
    weightedForecastSar,
    weightedPct,
    winRatePct,
    wonCount,
    lostCount,
    needsActionCount,
  }
}
