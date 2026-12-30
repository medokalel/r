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

const pricing = { auditDays: 2.5, dailyRate: 100.10, currency: 'USD' }
const money = load('lib/cabQuotation')
const { REVIEW_SECTIONS } = load('lib/api/cabApplicationReviewApi')
const complete = Object.fromEntries(REVIEW_SECTIONS.map((key) => [key, 'complete']))

test('quotation workflow: precise prices, completed reviews, API failures, and profile persistence', async () => {
  const travel = { id: 'travel', description: 'Travel', amount: '50.20' }
  const other = { id: 'other', description: 'Other', amount: '0.10' }
  assert.equal(money.calculateQuotation(pricing, []).total, 250.25)
  assert.equal(money.calculateQuotation(pricing, [travel, other]).total, 300.55)
  assert.equal(money.calculateQuotation(pricing, [{ ...travel, amount: '25.00' }]).total, 275.25)
  assert.equal(money.calculateQuotation(pricing, [other]).total, 250.35)
  assert.equal(money.calculateQuotation({ ...pricing, auditDays: 0.5, dailyRate: 0.03 }, []).total, 0.02)
  for (const amount of ['', ' ', '-1', 'NaN', 'Infinity', '0.001', '9007199254740991']) {
    assert.equal(money.calculateQuotation(pricing, [{ ...travel, amount }]), null, amount)
  }
  assert.equal(money.calculateQuotation(pricing, [{ ...travel, description: ' ' }]), null)
  for (const value of [undefined, {}, { ...pricing, auditDays: 0 }, { ...pricing, dailyRate: -1 },
    { ...pricing, dailyRate: 0.001 }, { ...pricing, auditDays: Infinity },
    { ...pricing, currency: 'invalid' }]) {
    assert.equal(money.readQuotationPricing(value), null)
  }

  let currentSections = complete
  let currentPricing = pricing
  let fail = false
  const reviewRequests = []
  const applications = [
    { id: 'done', status: 'UNDER_REVIEW' },
    { id: 'incomplete', status: 'APPROVED' },
    { id: 'draft', status: 'DRAFT' },
    { id: 'rejected', status: 'REJECTED' },
  ]
  const api = load('lib/api/cabApplicationQuotationApi', {
    '@/lib/cabQuotation': money,
    '@/lib/api/cabApi': { getCabProfile: async () => ({
      cab: { legalEntityName: 'Real CAB', certificateSettings: { quotationDefaults: currentPricing } },
    }) },
    '@/lib/api/cabApplicationRegisterApi': { listCabApplications: async () => applications },
    '@/lib/api/cabCertificationApplicationApi': { getCabCertificationApplication: async (id) => ({
      id, status: 'UNDER_REVIEW', orderNumber: 'APP-123',
    }) },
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
  assert.equal(quote.reviewComplete, true)
  currentSections = { ...complete, documents: 'incomplete' }
  assert.equal((await api.getCabApplicationQuotation('done')).reviewComplete, false)
  currentPricing = undefined
  assert.equal((await api.getCabApplicationQuotation('done')).pricing, null)
  fail = true
  await assert.rejects(api.listQuotationApplications(), /Unavailable/)
  await assert.rejects(api.getCabApplicationQuotation('done'), /Unavailable/)

  // A subsequent profile/onboarding save must retain pricing and other JSON settings.
  const setup = load('lib/cabSetupForm')
  const mapper = load('lib/cabSetupMapper', {
    '@/lib/cabSetupForm': setup,
    '@/lib/api/cabSetupApi': { getSchemeOptions: () => [] },
  })
  const form = { cabSetup: setup.emptyCabSetupForm, languages: [], legalEntityName: 'Updated CAB' }
  const draft = mapper.mapFormToCabSetupDraft(form, {
    certificateSettings: { quotationDefaults: pricing, retainedSetting: 'keep' },
  })
  assert.equal(draft.legalEntityName, 'Updated CAB')
  assert.equal(draft.certificateSettings.quotationDefaults, pricing)
  assert.equal(draft.certificateSettings.retainedSetting, 'keep')
})
