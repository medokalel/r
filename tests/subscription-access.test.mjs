// Run: node --test tests/subscription-access.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const load = async (path) =>
  import(`data:text/javascript,${encodeURIComponent(ts.transpileModule(read(path).replace(/^import .*'react-i18next'\r?$/m, ''), { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } }).outputText)}`)
const { cabRedirect, canOpenPage, isLimited, isViewOnly, may, moduleOfPage, toggleModule, PLAN_PAGE, TEAM_PAGE } = await load('../src/lib/subscription/access.ts')
const { yearlyFor, yearlySaving } = await load('../src/lib/subscription/format.ts')
const { ROUTES } = await load('../src/lib/routes.ts')
const words = JSON.parse(read('../src/i18n/locales/en.json')).subscription

const access = (over = {}) => ({ status: 'ACTIVE', modules: [], overLimit: false, ...over })
/** Every CAB page of the app, with sample ids. */
const pages = [...read('../src/App.tsx').matchAll(/path=(?:"([^"]+)"|\{ROUTES\.(\w+)\})/g)]
  .map((m) => m[1] ?? ROUTES[m[2]])
  .filter((p) => p.startsWith('/cab/'))
  .map((p) => p.replace(/:\w+/g, 'x1'))

test('every CAB page belongs to a known module or is open to all', () => {
  assert.ok(pages.length > 50)
  for (const page of pages) {
    const need = moduleOfPage(page)
    assert.ok(need === '' || need in words.modules, `${page} -> ${need}`)
  }
  assert.equal(moduleOfPage('/cab/something-new'), 'UNLISTED', 'a page nobody listed is closed')
})

test('without an active plan every page leads to the plan page', () => {
  for (const status of ['PENDING_PLAN', 'PENDING_REVIEW', 'REJECTED', 'ENDED']) {
    for (const page of [...pages, '/workspace', '/onboarding', TEAM_PAGE]) assert.deepEqual(cabRedirect(access({ status, modules: Object.keys(words.modules) }), page), { to: PLAN_PAGE }, `${status} ${page}`)
    assert.equal(cabRedirect(access({ status }), PLAN_PAGE), null)
  }
})

test('onboarding and the team choice come before everything else', () => {
  for (const page of [...pages, '/workspace', PLAN_PAGE]) {
    assert.deepEqual(cabRedirect(access({ status: 'ACTIVE_ONBOARDING' }), page), { to: '/onboarding' })
    assert.deepEqual(cabRedirect(access({ overLimit: true }), page), { to: TEAM_PAGE })
  }
})

test('after "Save & continue later" the workspace is open, and pages that need the company data lead to the company profile', () => {
  const later = access({ status: 'ACTIVE_ONBOARDING', setupStarted: true, modules: Object.keys(words.modules).flatMap((m) => [m]) })
  for (const page of ['/workspace', '/onboarding', '/cab/company-profile', '/cab/subscription', '/cab/settings', '/cab/competence', '/cab/audit-checklists', '/cab/dashboard']) assert.equal(cabRedirect(later, page), null, page)
  for (const page of ['/cab/audit-clients', '/cab/applications', '/cab/applications/1/quotation', '/cab/certification-agreements', '/cab/audit-planning', '/cab/certificates']) assert.deepEqual(cabRedirect(later, page), { to: '/cab/company-profile', needsProfile: true }, page)
  assert.deepEqual(cabRedirect(later, PLAN_PAGE), { to: '/workspace' })
  assert.deepEqual(cabRedirect({ ...later, modules: [] }, '/cab/certificates'), { to: '/workspace', notInPlan: true }, 'the plan comes first')
})

test('an active CAB sees exactly the pages of its modules', () => {
  for (const module of [null, ...Object.keys(words.modules)]) {
    for (const page of pages) {
      const need = moduleOfPage(page)
      const move = cabRedirect(access({ modules: module ? [module] : [] }), page)
      const skipped = module === 'QUOTATIONS' && page.endsWith('/technical-feasibility') && { to: page.replace('technical-feasibility', 'quotation'), sameApplication: true }
      assert.deepEqual(move, !need || need === module ? null : skipped || { to: '/workspace', notInPlan: true }, `${module} ${page}`)
    }
  }
  assert.equal(cabRedirect(access(), '/workspace'), null)
  assert.deepEqual(cabRedirect(access(), PLAN_PAGE), { to: '/workspace' })
})

test('a team member opens the pages of the role, only looks at some, and does only the steps of the role', () => {
  const as = (role, over) => access({ member: { id: 'm1', name: 'M', roles: [role] }, reads: [], readOnly: [], can: [], ...over })
  const accountant = as('ACCOUNTANT', { modules: ['INVOICES', 'QUOTATIONS'], readOnly: ['QUOTATIONS'], reads: ['CLIENTS'], can: ['reviewReceipt'] })
  for (const page of ['/workspace', '/cab/applications/1/quotation', '/cab/settings']) assert.equal(cabRedirect(accountant, page), null, page)
  for (const page of ['/cab/audit-planning', '/cab/certificates', '/cab/company-profile', '/cab/subscription', '/cab/audit-clients']) {
    assert.deepEqual(cabRedirect(accountant, page), { to: '/workspace', notInRole: true }, page)
    assert.equal(canOpenPage(accountant, page), false, page)
  }
  assert.equal(isViewOnly(accountant, '/cab/applications/1/quotation'), false, 'confirms the payment there')
  assert.equal(isViewOnly({ ...accountant, can: [] }, '/cab/applications/1/quotation'), true)
  assert.equal(isLimited({ member: { id: 'm', name: 'M', roles: ['AUDITOR', 'ADMIN'] } }), false)
  assert.equal(canOpenPage(accountant, '/cab/activity-log'), false)
  assert.deepEqual(['reviewReceipt', 'QUOTATIONS', 'decideApplication', 'manageTeam', 'CLIENTS'].map((what) => may(accountant, what)), [true, false, false, false, false])

  // a member never pays or finishes the profile, and the plan still comes first
  for (const status of ['ENDED', 'PENDING_REVIEW']) assert.equal(cabRedirect({ ...accountant, status }, '/cab/audit-planning')?.to !== PLAN_PAGE, true, status)

  // the main account and an Admin member run the account, and only look at what follows the audit plan
  const office = { modules: ['CLIENTS', 'CERTIFICATES', 'AUDIT_EXECUTION'], readOnly: ['CERTIFICATES', 'AUDIT_EXECUTION'], can: ['manageTeam'] }
  for (const main of [access(office), as('ADMIN', office)]) {
    for (const page of ['/cab/certificates', '/cab/subscription', '/cab/company-profile', '/cab/activity-log', '/cab/audit-clients/new']) assert.equal(cabRedirect(main, page), null, page)
    assert.deepEqual(['manageTeam', 'CLIENTS', 'issueCertificate', 'CERTIFICATES'].map((what) => may(main, what)), [true, true, false, false])
    assert.deepEqual([isViewOnly(main, '/cab/certificates'), isViewOnly(main, '/cab/audit-clients')], [true, false])
    assert.deepEqual(cabRedirect(main, '/cab/audit-reporting/findings/new'), { to: '/workspace', notInRole: true })
  }
})

test('the plan form keeps modules and what they need together', () => {
  const catalogue = [
    { code: 'CLIENTS', needs: [], features: ['CLIENTS_IMPORT'] },
    { code: 'APPLICATIONS', needs: ['CLIENTS'], features: [] },
    { code: 'QUOTATIONS', needs: ['APPLICATIONS'], features: ['QUOTATIONS_TRAVEL'] },
  ]
  const on = toggleModule(catalogue, [], 'QUOTATIONS_TRAVEL')
  assert.deepEqual(on, ['CLIENTS', 'APPLICATIONS', 'QUOTATIONS', 'QUOTATIONS_TRAVEL'])
  assert.deepEqual(toggleModule(catalogue, on, 'APPLICATIONS'), ['CLIENTS'])
  assert.deepEqual(toggleModule(catalogue, on, 'QUOTATIONS_TRAVEL'), ['CLIENTS', 'APPLICATIONS', 'QUOTATIONS'])
})

test('both languages have the same texts for team members', () => {
  const texts = (lang) => JSON.parse(read(`../src/i18n/locales/${lang}.json`)).memberAccess
  const keys = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'string' ? [p + k] : keys(v, `${p}${k}.`)))
  assert.deepEqual(keys(texts('ar')), keys(texts('en')))
})

test('both languages have the same subscription texts', () => {
  const keys = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? keys(v, `${p}${k}.`) : [p + k]))
  const [en, ar] = ['en', 'ar'].map((l) => JSON.parse(read(`../src/i18n/locales/${l}.json`)))
  for (const block of ['subscription', 'superAdmin']) assert.deepEqual(keys(ar[block]), keys(en[block]))
})

test('the yearly price is 12 months until someone writes another amount', () => {
  let [monthly, yearly] = ['', '']
  for (const [typed, expected] of [['1', '12.00'], ['19', '228.00'], ['19.', '228.00'], ['19.9', '238.80'], ['19.99', '239.88'], ['', ''], ['0', '0.00']]) {
    yearly = yearlyFor(monthly, typed, yearly)
    monthly = typed
    assert.equal(yearly, expected, `monthly ${typed}`)
  }
  assert.equal(yearlyFor('10', '20', '100'), '100', 'an amount written by hand stays')
  assert.equal(yearlyFor('10', '20', ''), '240.00', 'an empty one is filled in again')
  assert.equal(yearlyFor('10', '10x', '120.00'), '')
})

test('the yearly saving is what 12 months would cost more, and never negative', () => {
  assert.equal(yearlySaving('100.00', '1000.00'), 200)
  assert.equal(yearlySaving('0.10', '1.00'), 0.2)
  for (const [monthly, yearly] of [['100.00', '1200.00'], ['100.00', '1500.00'], [null, '1000.00'], ['100.00', null]]) assert.equal(yearlySaving(monthly, yearly), 0)
})
