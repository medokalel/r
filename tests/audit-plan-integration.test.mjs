import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInThisContext } from 'node:vm'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

// Audit planning against the audit plan service: the translation between the service's plan and the
// page's plan, the diff that decides what a save sends, and the agreement gate.
const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../src')
let agreements = []
let terms = { auditPlanGate: 'block' }
const stubs = {
  '@/lib/api/cabAgreementTermsApi': { fetchAgreementTerms: async () => terms },
  '@/lib/api/cabCertificationAgreementsApi': { listCertificationAgreements: async () => agreements },
  '@/lib/api/cabEmployeesApi': {},
  '@/lib/subscription/store': { inPlan: () => true },
  '@/lib/countries': { getCountryOptions: () => [{ code: 'SA', name: 'Saudi Arabia' }] },
}
// The gate imports its neighbours by relative path.
stubs['./cabAgreementTermsApi'] = stubs['@/lib/api/cabAgreementTermsApi']
stubs['./cabCertificationAgreementsApi'] = stubs['@/lib/api/cabCertificationAgreementsApi']
const cache = new Map()
function load(file) {
  const key = resolve(file)
  if (cache.has(key)) return cache.get(key)
  const exports = {}
  cache.set(key, exports)
  const js = ts.transpileModule(readFileSync(key, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const require = (id) => {
    if (stubs[id]) return stubs[id]
    const base = id.startsWith('@/') ? resolve(SRC, id.slice(2)) : resolve(dirname(key), id)
    return load(`${base}.ts`)
  }
  runInThisContext(`(function (exports, require) {${js}\n})`)(exports, require)
  return exports
}

const mapping = load(resolve(SRC, 'lib/api/auditPlanMapping.ts'))
const gate = load(resolve(SRC, 'lib/api/auditPlanGate.ts'))
const register = load(resolve(SRC, 'lib/teamSelection/personnelRegisterApi.ts'))
const registerStore = load(resolve(SRC, 'lib/teamSelection/personnelRegister.ts'))

const LEAD = 'a1111111-1111-4111-8111-111111111111'
const AUDITOR = 'b2222222-2222-4222-8222-222222222222'
const context = {
  buildExecution: (lead) => ({ lead, preparation: { planSentToClient: false, planConfirmedByClient: false, clientResponse: null } }),
  countryName: (code) => (code === 'SA' ? 'Saudi Arabia' : ''),
}
const backendPlan = (over = {}) => ({
  id: 'p1',
  planNumber: 'AUD-0007',
  organizationId: 'c3333333-3333-4333-8333-333333333333',
  applicationId: 'app1',
  auditStage: 'STAGE_1',
  status: 'DRAFT',
  specialAuditReason: null,
  auditMode: 'ON_SITE',
  startDate: '2027-01-10T00:00:00.000Z',
  endDate: '2027-01-14T00:00:00.000Z',
  timezone: 'Asia/Riyadh',
  leadAuditorId: LEAD,
  reviewedDurationDays: '2.50',
  auditObjectives: 'Objectives',
  scopeSummary: 'Scope',
  includeRemoteActivities: false,
  remoteActivities: [],
  remotePlatform: null,
  remoteNotes: null,
  travelEstimatedTotal: null,
  travelCurrency: null,
  travelEstimateSnapshot: null,
  teamAvailabilityConfirmed: false,
  teamImpartialityConfirmed: false,
  sentToClientAt: null,
  clientAcknowledged: false,
  clientAcknowledgedAt: null,
  clientAcknowledgementNotes: null,
  createdAt: '2026-11-28T10:00:00.000Z',
  updatedAt: '2026-11-28T10:00:00.000Z',
  organization: { id: 'c3333333-3333-4333-8333-333333333333', name: 'Acme', address: 'Riyadh' },
  application: {
    id: 'app1',
    orderNumber: 'CASCO-N-QMS-008-26',
    country: 'SA',
    contact: { name: 'Sara', email: 's@acme.test', phone: '+966' },
    certificates: [{ certificateName: 'ISO 9001', sectors: [{ iafCodes: [{ code: '03' }, { code: '01' }] }] }],
  },
  teamMembers: [
    { id: 'm1', employeeProfileId: LEAD, role: 'TEAM_LEADER', fullName: 'Lena Lead', professionalRole: 'LEAD_AUDITOR' },
    { id: 'm2', employeeProfileId: AUDITOR, role: 'AUDITOR', fullName: 'Ali Auditor', professionalRole: 'AUDITOR' },
  ],
  agendaItems: [
    { id: 'a1', activityTitle: 'Opening', activityDate: '2027-01-10T00:00:00.000Z', startTime: '09:00', endTime: '09:30', durationHours: '0.50', assignedAuditorId: 'm1' },
    { id: 'a2', activityTitle: 'Site tour', activityDate: '2027-01-10T00:00:00.000Z', startTime: '10:00', endTime: '12:00', durationHours: '2.00', assignedAuditorId: 'm1' },
  ],
  sites: [{ applicationBranchId: 'br1', siteName: 'Head office', siteAddress: 'King Fahd Road', onSiteTeamMemberIds: ['m1', 'm2'] }],
  ...over,
})
const toPage = (plan, extras = {}) => mapping.planFromBackend(plan, extras, context)

test('a service plan becomes the page plan: client, team, agenda, site, scope codes and status', () => {
  const plan = toPage(backendPlan())
  assert.equal(plan.stage, 'Stage 1')
  assert.equal(plan.status, 'Draft')
  assert.equal(plan.clientName, 'Acme')
  assert.equal(plan.country, 'Saudi Arabia')
  assert.equal(plan.primaryContactName, 'Sara')
  assert.deepEqual(plan.iafCodes, ['01', '03'])
  assert.deepEqual(plan.standards, ['ISO 9001'])
  assert.equal(plan.proposedStartDate, '2027-01-10')
  assert.equal(plan.durationDays, 5)
  assert.equal(plan.leadAuditor, 'Lena Lead')
  assert.deepEqual(plan.auditTeam, ['Lena Lead', 'Ali Auditor'])
  assert.deepEqual(plan.teamMembers.map((member) => member.role), ['Lead Auditor', 'Auditor'])
  assert.equal(plan.totalEffortHours, 2.5)
  assert.deepEqual(plan.agendaActivities[0].auditors, ['Lena Lead'])
  assert.deepEqual(plan.siteAllocation.onSitePersonnel, ['Lena Lead', 'Ali Auditor'])
  assert.equal(plan.siteAllocation.applicationBranchId, 'br1')
  assert.equal(plan.execution.preparation.planSentToClient, false)
})

test('sending and the client\'s acknowledgement come from the service, not from the saved overlay', () => {
  const sent = toPage(backendPlan({ status: 'PLANNED', sentToClientAt: '2026-11-29T08:00:00.000Z' }), {
    execution: { preparation: { planSentToClient: false, planConfirmedByClient: true, clientResponse: null } },
  })
  assert.equal(sent.status, 'Planned')
  assert.equal(sent.execution.preparation.planSentToClient, true)
  assert.equal(sent.execution.preparation.planConfirmedByClient, false)
  assert.ok(sent.events.some((event) => event.action === 'plan.sent'))

  const confirmed = toPage(
    backendPlan({ status: 'CLIENT_ACKNOWLEDGED', sentToClientAt: '2026-11-29T08:00:00.000Z', clientAcknowledged: true, clientAcknowledgedAt: '2026-11-29T09:00:00.000Z' }),
    { lifecycle: 'In progress' },
  )
  assert.equal(confirmed.status, 'In progress')
  assert.equal(confirmed.execution.preparation.planConfirmedByClient, true)
  assert.equal(confirmed.execution.preparation.clientResponse.decision, 'confirmed')
  assert.ok(confirmed.events.some((event) => event.action === 'client.confirmed'))
  // A draft never shows an execution status, whatever the overlay says.
  assert.equal(toPage(backendPlan(), { lifecycle: 'Completed' }).status, 'Draft')
  // An issued stage report completes the audit even if a later save wrote "In progress".
  const acknowledged = backendPlan({ status: 'CLIENT_ACKNOWLEDGED' })
  assert.equal(toPage(acknowledged, { lifecycle: 'In progress', stageReport: { status: 'issued' } }).status, 'Completed')
  assert.equal(toPage(acknowledged, { lifecycle: 'In progress', stageReport: { status: 'approved' } }).status, 'In progress')
})

test('a save sends only what changed: nothing for overlay-only changes, the field for a real one', () => {
  const plan = toPage(backendPlan())
  const sameAfterOverlay = mapping.changedFields(mapping.payloadFromPlan({ ...plan, auditTrailNote: 'note', events: [{ id: 'e', at: 'x', action: 'x' }] }), mapping.payloadFromPlan(plan))
  // Overlay-only changes (notes, events) travel in the one shared-execution field, never as plan fields.
  assert.deepEqual(Object.keys(sameAfterOverlay), ['executionSharedData'])
  const moved = mapping.changedFields(mapping.payloadFromPlan({ ...plan, proposedEndDate: '2027-01-15', auditObjectives: '' }), mapping.payloadFromPlan(plan))
  assert.deepEqual(Object.keys(moved).sort(), ['auditObjectives', 'endDate'])
  assert.equal(moved.executionSharedData, undefined)
  assert.equal(moved.endDate, '2027-01-15')
  assert.equal(moved.auditObjectives, null)
})

test('the payload resolves auditors by name to employee ids and carries the travel estimate', () => {
  const plan = toPage(backendPlan())
  const estimate = {
    mode: 'ON_SITE', firstDay: '2027-01-10', lastDay: '2027-01-14', currency: 'SAR', total: 825, savedAt: 'now',
    sites: [{ name: 'Head office', address: 'King Fahd Road', cityKey: 'riyadh', onsite: true }],
    team: [{ name: 'Lena Lead', baseKey: 'riyadh' }, { name: 'Nobody', baseKey: '' }],
    lines: [{ key: 'localTransport', amount: 750 }], bySite: [{ name: 'Head office', total: 825 }],
  }
  const payload = mapping.payloadFromPlan({
    ...plan,
    travelEstimate: estimate,
    agendaActivities: [{ ...plan.agendaActivities[0], auditors: ['Ali Auditor', 'Lena Lead'] }],
    remoteActivities: { enabled: true, activities: ['Document review'], platform: 'Zoom', notes: '' },
  })
  assert.equal(payload.leadAuditorId, LEAD)
  assert.deepEqual(payload.teamMembers, [{ employeeProfileId: LEAD, role: 'TEAM_LEADER' }, { employeeProfileId: AUDITOR, role: 'AUDITOR' }])
  assert.equal(payload.agendaItems[0].employeeProfileId, AUDITOR)
  assert.equal(payload.remotePlatform, 'ZOOM')
  assert.equal(payload.travelEstimatedTotal, 825)
  assert.equal(payload.travelCurrency, 'SAR')
  assert.deepEqual(payload.travelSites, [{ siteName: 'Head office', city: 'riyadh' }])
  // An auditor typed by hand who is not on the team is left out of the structured copy.
  assert.deepEqual(payload.travelAuditors, [{ employeeProfileId: LEAD, travelsFrom: 'riyadh' }])
})

test('only Stage 1 starts with the Stage 1 recommendation', () => {
  const text = mapping.STAGE_1_RECOMMENDATION
  const recommendation = (auditStage, extras = {}, own = text) =>
    toPage(backendPlan({ auditStage }), { execution: { report: { recommendation: own } }, ...extras }).execution.report.recommendation
  assert.equal(recommendation('STAGE_1'), text)
  assert.equal(recommendation('STAGE_2'), '')
  assert.equal(recommendation('SURVEILLANCE_1'), '')
  assert.equal(recommendation('STAGE_2', {}, 'Recommend certification.'), 'Recommend certification.')
  // a report already with the reviewer is not changed under them
  assert.equal(recommendation('STAGE_2', { stageReport: { status: 'inReview' } }), text)
})

test('planned days: the reviewed days, else the agenda (8 h a day), else the dates; never zero', () => {
  assert.equal(toPage(backendPlan()).reviewedDurationDays, 2.5)
  for (const missing of [null, '0.00']) {
    assert.equal(toPage(backendPlan({ reviewedDurationDays: missing })).reviewedDurationDays, 0.31)
    assert.equal(toPage(backendPlan({ reviewedDurationDays: missing, agendaItems: [] })).reviewedDurationDays, 5)
  }
})

test('the whole auditor list of an agenda item survives although the service keeps one assignee', () => {
  const extras = mapping.extrasOfPatch({ agendaActivities: [{ id: 'x', date: '2027-01-10', startTime: '09:00', endTime: '10:00', activity: 'Tour', auditors: ['Lena Lead', 'Ali Auditor'], durationHours: 1 }] })
  assert.deepEqual(extras.agendaAuditors, [['Lena Lead', 'Ali Auditor']])
  const plan = toPage(backendPlan(), { agendaAuditors: [['Lena Lead', 'Ali Auditor'], ['Someone else']] })
  assert.deepEqual(plan.agendaActivities[0].auditors, ['Lena Lead', 'Ali Auditor'])
  assert.deepEqual(plan.agendaActivities[1].auditors, ['Lena Lead'], 'a saved list that no longer starts with the assignee is ignored')
  assert.deepEqual(mapping.extrasOfPatch({ status: 'In progress', siteCode: 'S-1' }), { lifecycle: 'In progress', siteCode: 'S-1' })
  assert.deepEqual(mapping.extrasOfPatch({ status: 'Planned', auditObjectives: 'x' }), {})
})

test('the agreement gate: only Stage 1, Stage 2 and recertification need an active agreement; the mode says block or warn', async () => {
  const org = 'org-1'
  agreements = []
  terms = { auditPlanGate: 'block' }
  const none = await gate.evaluateAgreementGate(org, 'Stage 1')
  assert.deepEqual([none.required, none.satisfied, none.active, none.mode], [true, false, false, 'block'])
  assert.equal((await gate.evaluateAgreementGate(org, 'Surveillance 1')).satisfied, true)
  assert.equal((await gate.evaluateAgreementGate(org, 'Special Audit')).required, false)

  agreements = [
    { clientId: org, status: 'sent', reference: 'AGR-0001', version: 1 },
    { clientId: 'other', status: 'active', reference: 'AGR-0009', version: 1 },
  ]
  terms = { auditPlanGate: 'warn' }
  const sentOnly = await gate.evaluateAgreementGate(org, 'Recertification')
  assert.deepEqual([sentOnly.satisfied, sentOnly.mode, sentOnly.agreement], [false, 'warn', 'AGR-0001 v1'])

  agreements.push({ clientId: org, status: 'active', reference: 'AGR-0002', version: 2 })
  const active = await gate.evaluateAgreementGate(org, 'Stage 2')
  assert.deepEqual([active.satisfied, active.active, active.agreement], [true, true, 'AGR-0002 v2'])
})

test('an employee becomes a person for the team rules: role, standards, IAF codes, country and languages', () => {
  const person = register.employeeToPerson({
    id: 'e1', userId: 'u1', cabId: 'c1', fullName: 'Lena Lead', email: 'l@cab.test', professionalRole: 'LEAD_AUDITOR',
    schemes: ['ISO 9001 — QMS'], iafCodes: ['03'], standardsCompetence: [{ standard: 'ISO/IEC 27001', iafCodes: ['33'] }],
    baseCountry: 'SA', baseCity: 'Riyadh', auditLanguages: ['Arabic', 'English'], employmentStartDate: '2020-01-01T00:00:00.000Z',
    scopeExpiryDate: '2028-05-01T00:00:00.000Z', status: 'ACTIVE', createdAt: '', updatedAt: '', user: { id: 'u1', fullName: 'Lena Lead', email: 'l@cab.test', status: 'ACTIVE' },
  })
  assert.equal(person.competenceRole, 'Lead Auditor')
  assert.deepEqual(Array.from(person.standards).sort(), ['ISO 9001', 'ISO/IEC 27001'])
  assert.deepEqual(Array.from(person.iafCodes), ['03', '33'])
  assert.equal(person.country, 'Saudi Arabia')
  assert.deepEqual(Array.from(person.languages), ['ar', 'en'])
  assert.equal(person.authorizedUntil, '2028-05-01')
  registerStore.setRegister({ people: [person], unavailability: [], relationships: [], annualDeclarations: {} })
  assert.equal(registerStore.findPersonByName(' lena lead ').id, 'e1')
  registerStore.clearRegister()
  assert.equal(registerStore.findPersonById('e1'), undefined)
})
