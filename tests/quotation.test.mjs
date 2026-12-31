// Run: node --test tests/quotation.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

function load(name, dependencies = {}) {
  const exports = {}
  const source = readFileSync(new URL(`../src/${name}.ts`, import.meta.url), 'utf8')
  runInNewContext(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, {
    exports, URL,
    require: (dependency) => dependencies[dependency] ?? {},
  })
  return exports
}

const pricing = { isActive: true, standardId: null, dailyRate: 100.10, currency: 'USD' }
const { REVIEW_SECTIONS } = load('lib/api/cabApplicationReviewApi')
const complete = Object.fromEntries(REVIEW_SECTIONS.map((key) => [key, 'complete']))

test('quotation workflow: completed reviews, the live quotation, API failures, and profile persistence', async () => {
  let currentSections = complete
  let currentConfigs = [{ ...pricing, isActive: false }, { ...pricing, standardId: 'iso-9001' }, pricing]
  let fail = false
  const reviewRequests = []
  const applications = [
    { id: 'done', status: 'UNDER_REVIEW' },
    { id: 'incomplete', status: 'APPROVED' },
    { id: 'draft', status: 'DRAFT' },
    { id: 'rejected', status: 'REJECTED' },
  ]
  const api = load('lib/api/cabApplicationQuotationApi', {
    '@/lib/api/cabApi': { getCabProfile: async () => ({
      cab: { legalEntityName: 'Real CAB' },
    }) },
    '@/lib/api/cabApplicationRegisterApi': { listCabApplications: async () => applications },
    '@/lib/api/cabCertificationApplicationApi': { getCabCertificationApplication: async (id) => ({
      id, status: 'UNDER_REVIEW', orderNumber: 'APP-123',
    }) },
    '@/lib/subscription/store': { inPlan: () => true },
    '@/lib/api/cabApplicationTechnicalFeasibilityApi': { isStoredFeasibilityComplete: (stored) => stored === 'complete' },
    '@/lib/api/cabQuotationApi': {
      listPricingConfigs: async () => currentConfigs,
      listQuotations: async () => ({ items: [
        { id: 'old', status: 'REJECTED', createdAt: '2026-12-01' },
        { id: 'live', status: 'ISSUED', createdAt: '2026-12-02' },
        { id: 'cancelled', status: 'CANCELLED', createdAt: '2026-12-03' },
      ] }),
    },
    '@/lib/api/cabApplicationReviewApi': {
      REVIEW_SECTIONS,
      listSectionReviews: async (id) => {
        reviewRequests.push(id)
        if (fail) throw new Error('Unavailable')
        return id === 'incomplete' ? { ...complete, documents: 'partiallyComplete' } : currentSections
      },
    },
  })
  assert.equal(api.isQuotationReviewComplete('UNDER_REVIEW', complete), true)
  assert.equal(api.isQuotationReviewComplete('APPROVED', { ...complete, branches: 'notApplicable' }), true)
  assert.equal(api.isQuotationReviewComplete('DRAFT', complete), false)
  assert.equal(api.isQuotationReviewComplete('REJECTED', complete), false)
  for (const key of REVIEW_SECTIONS) {
    for (const status of [undefined, 'partiallyComplete', 'incomplete']) {
      assert.equal(api.isQuotationReviewComplete('UNDER_REVIEW', { ...complete, [key]: status }), false)
    }
  }
  const eligible = await api.listQuotationApplications()
  assert.equal(eligible.length, 1)
  assert.equal(eligible[0].id, 'done')
  assert.deepEqual(reviewRequests, ['done', 'incomplete'])
  const quote = await api.getCabApplicationQuotation('done')
  assert.equal(quote.application.orderNumber, 'APP-123')
  assert.equal(quote.cab.legalEntityName, 'Real CAB')
  assert.equal(quote.pricing.dailyRate, 100.10)
  assert.equal(quote.quotation.id, 'live')
  assert.equal(quote.feasible, false)
  assert.equal(quote.reviewComplete, true)
  currentSections = { ...complete, documents: 'incomplete' }
  assert.equal((await api.getCabApplicationQuotation('done')).reviewComplete, false)
  currentConfigs = []
  assert.equal((await api.getCabApplicationQuotation('done')).pricing, null)
  fail = true
  await assert.rejects(api.listQuotationApplications(), /Unavailable/)
  await assert.rejects(api.getCabApplicationQuotation('done'), /Unavailable/)

  // A subsequent profile/onboarding save must retain pricing and other JSON settings.
  const setup = load('lib/cabSetupForm')
  const mapper = load('lib/cabSetupMapper', {
    '@/lib/cabSetupForm': setup,
    '@/lib/api/cabSetupApi': { getSchemeOptions: () => [] },
    '@/lib/timeZone': { zoneName: (zone) => zone },
  })
  const form = { cabSetup: setup.emptyCabSetupForm, languages: [], legalEntityName: 'Updated CAB' }
  const draft = mapper.mapFormToCabSetupDraft(form, {
    certificateSettings: { quotationDefaults: pricing, retainedSetting: 'keep' },
  })
  assert.equal(draft.legalEntityName, 'Updated CAB')
  assert.equal(draft.certificateSettings.quotationDefaults, pricing)
  assert.equal(draft.certificateSettings.retainedSetting, 'keep')
})
