import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

function transpile(relPath) {
  return ts.transpileModule(readFileSync(new URL(relPath, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
}

function loadModule(relPath, requires = {}, globals = {}) {
  const exports = {}
  runInNewContext(transpile(relPath), {
    exports,
    Date,
    JSON,
    Promise,
    Number,
    String,
    Math,
    RegExp,
    Set,
    Map,
    Array,
    Object,
    Boolean,
    ...globals,
    require: (name) => requires[name] ?? {},
  })
  return exports
}

test('#11: feasibility is NOT feasible when 5 items are pending or auditTeam is empty', () => {
  const feasibility = loadModule(
    '../src/lib/api/cabApplicationTechnicalFeasibilityApi.ts',
    {},
    { localStorage: { getItem: () => null, setItem() {} } },
  )
  const rows = [
    { id: 1, areaKey: 'scopeComplexity', assessment: 'ok', status: 'feasible', comments: '' },
    { id: 2, areaKey: 'applicableStandards', assessment: 'ok', status: 'feasible', comments: '' },
    { id: 3, areaKey: 'siteAccessibility', assessment: 'ok', status: 'feasible', comments: '' },
    { id: 4, areaKey: 'auditTeamAvailability', assessment: 'Not assessed yet', status: 'pending', comments: '' },
    { id: 5, areaKey: 'technicalExpertise', assessment: 'Not assessed yet', status: 'pending', comments: '' },
    { id: 6, areaKey: 'resourceAvailability', assessment: 'Not assessed yet', status: 'pending', comments: '' },
    { id: 7, areaKey: 'timelineScheduling', assessment: 'Not assessed yet', status: 'pending', comments: '' },
    { id: 8, areaKey: 'regulatoryRequirements', assessment: 'Not assessed yet', status: 'pending', comments: '' },
  ]
  const partialMetrics = feasibility.computeFeasibilityMetrics(rows, [])
  assert.equal(partialMetrics.totalAssessments, 8)
  assert.equal(partialMetrics.feasibleCount, 3)
  assert.equal(partialMetrics.unassessedCount, 5)
  assert.equal(partialMetrics.feasibilityPercent, 38)
  assert.equal(partialMetrics.isFeasible, false)

  // Even if all 8 rows are assessed feasible, empty auditTeam still blocks isFeasible
  const allAssessed = rows.map((r) => ({ ...r, status: 'feasible' }))
  assert.equal(feasibility.computeFeasibilityMetrics(allAssessed, []).isFeasible, false)

  // Once team is assigned and all rows assessed without notFeasible -> isFeasible = true
  const withTeam = feasibility.computeFeasibilityMetrics(allAssessed, [
    { id: 'p1', name: 'Dr Ahmed', initials: 'DA', roleKey: 'leadAuditor', certification: 'ISO 9001', experience: '8', color: '#1236a3' },
  ])
  assert.equal(withTeam.isFeasible, true)
  assert.equal(withTeam.feasibilityPercent, 100)
})

test('#12 & #28: quotationApproval is not marked completed on rejection and Workflow Progress reflects downstream reality', () => {
  const wf = loadModule('../src/lib/workflowSteps.ts')
  const t = (k) => k

  const rejectedSteps = wf.cabWorkflowStepsForStatus(t, 'QUOTATION_REJECTED')
  const rejectedApproval = rejectedSteps.find((s) => s.key === 'quotationApproval')
  assert.notEqual(rejectedApproval.status, 'completed')

  const draftQuoteSteps = wf.cabWorkflowStepsForStatus(t, 'APPROVED', { quotationStatus: 'DRAFT' })
  assert.equal(draftQuoteSteps.find((s) => s.key === 'quotation').status, 'inProgress')
  assert.equal(draftQuoteSteps.find((s) => s.key === 'quotationApproval').status, 'pending')

  const issuedCertSteps = wf.cabWorkflowStepsForStatus(t, 'QUOTATION_ACCEPTED', {
    quotationStatus: 'ACCEPTED',
    paymentReceiptStatus: 'APPROVED',
    agreementStatus: 'active',
    hasAuditPlan: true,
    auditExecutionCompleted: true,
    hasIssuedCertificate: true,
  })
  assert.equal(issuedCertSteps.find((s) => s.key === 'reporting').status, 'completed')
  assert.equal(issuedCertSteps.find((s) => s.key === 'surveillance').status, 'inProgress')
})

test('#31: SUBMITTED application maps to submitted in client portal, matching CAB portal', () => {
  const quotationsApi = loadModule(
    '../src/lib/api/clientQuotationsApi.ts',
    {},
    { localStorage: { getItem: () => null, setItem() {} } },
  )
  const clientStatus = loadModule('../src/lib/clientRequestStatus.ts', {
    '@/lib/api/clientQuotationsApi': quotationsApi,
  })
  assert.equal(clientStatus.resolveRequestStatus({ id: 'a1', status: 'SUBMITTED' }, []).status, 'submitted')
})

test('#38 & #41: decision gates reject a future decisionDate and allow recording for a maker without a login', () => {
  let currentSession = { user: { id: 'admin-1', email: 'cab.admin@icasco.co', fullName: 'CAB Admin' } }
  const signedIn = loadModule('../src/lib/signedInEmployee.ts', {
    '@/lib/authStorage': { getAuthSession: () => currentSession },
    '@/lib/api/cabCompetenceApi': {
      getStoredPersonnel: () => [
        { id: 'maker-sara', name: 'Eng. Sara Al-Qahtani', email: 'sara.qahtani@icasco.co' },
        { id: 'maker-admin', name: 'CAB Admin', email: 'cab.admin@icasco.co' },
      ],
    },
  })
  const decisions = loadModule('../src/lib/api/cabDecisionsApi.ts', {
    '@/lib/api/client': { ApiError: Error },
    '@/lib/api/authorizedClient': { authorizedRequest: async () => ({}) },
    '@/lib/signedInEmployee': signedIn,
  })

  const detail = {
    technicalReviewCompleted: true,
    findings: [],
    decisionMakers: [
      { id: 'maker-sara', name: 'Eng. Sara Al-Qahtani', authorized: true, independentFromAudit: true, roles: ['CERTIFICATION_MANAGER'] },
      { id: 'maker-admin', name: 'CAB Admin', authorized: true, independentFromAudit: true, roles: ['CERTIFICATION_MANAGER'] },
    ],
  }

  // A future date is blocked. Recording for Sara from the CAB account is allowed (no team logins yet); the server logs who did it.
  const blocked = decisions.evaluateGates(
    detail,
    {
      outcome: 'grant',
      rationale: 'All audit requirements satisfied.',
      decisionMakerId: 'maker-sara',
      decisionDate: '2099-05-01',
      confirmedScope: 'Industrial manufacturing',
      deferralFindingIds: [],
      deferralReasons: [],
    },
    '2026-12-24',
  )
  assert.equal(blocked.dateOk, false)
  assert.equal(blocked.canRecord, false)
  assert.ok(blocked.blockerKeys.includes('dateInFuture'))
  assert.equal(blocked.blockerKeys.join(), 'dateInFuture')

  // Signed-in user acting in their own name + today's date -> passes!
  const allowed = decisions.evaluateGates(
    detail,
    {
      outcome: 'grant',
      rationale: 'All audit requirements satisfied.',
      decisionMakerId: 'maker-admin',
      decisionDate: '2026-12-24',
      confirmedScope: 'Industrial manufacturing',
      deferralFindingIds: [],
      deferralReasons: [],
    },
    '2026-12-24',
  )
  assert.equal(allowed.dateOk, true)
  assert.equal(allowed.canRecord, true)
})
