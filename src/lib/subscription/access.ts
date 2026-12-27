/**
 * Which page a CAB may see. The server enforces the same rules on every request (planModules.js);
 * this only decides what to show and where to send someone. No imports, so the tests can run it alone.
 */
export type CabStatus = 'PENDING_PLAN' | 'PENDING_REVIEW' | 'REJECTED' | 'ACTIVE_ONBOARDING' | 'ACTIVE' | 'ENDED'

export interface AccessState {
  status: CabStatus
  modules: string[]
  overLimit: boolean
  /** The company profile was saved at least once, so the onboarding is no longer forced. */
  setupStarted?: boolean
}

export const PLAN_PAGE = '/cab/plan'
export const TEAM_PAGE = '/cab/team-limit'
export const SUPER_ADMIN_HOME = '/admin/subscriptions'
export const SUPER_ADMIN_PLANS = '/admin/plans'
const HOME = '/workspace'
const FEASIBILITY = /\/technical-feasibility$/
const ONBOARDING = '/onboarding'
export const PROFILE_PAGE = '/cab/company-profile'

/** First match wins. An empty module = open to every active CAB. */
const PAGES: [RegExp, string][] = [
  [/^\/cab\/(workspace|company-profile|settings|subscription|onboarding)$/, ''],
  [/^\/cab\/sales-hub(\/|$)/, 'SALES_HUB'],
  [/^\/cab\/contacts(\/|$)/, 'CONTACTS'],
  [/^\/cab\/offers(\/|$)/, 'OFFERS'],
  [/^\/cab\/invoices(\/|$)/, 'INVOICES'],
  [/^\/portal(\/|$)/, 'CLIENT_PORTAL'],
  [/^\/cab\/settings\/sso$/, 'SSO'],
  [/^\/cab\/data-migration$/, 'DATA_MIGRATION'],
  [/^\/cab\/(audit-clients|clients)(\/|$)/, 'CLIENTS'],
  [/^\/cab\/applications\/(.+\/)?information-required$/, 'APPLICATIONS_INFORMATION'],
  [/^\/cab\/applications\/(.+\/)?technical-feasibility$/, 'APPLICATIONS_FEASIBILITY'],
  [/^\/cab\/quotations\/approval$/, 'QUOTATIONS_APPROVAL'],
  [/^\/cab\/(applications\/(.+\/)?quotation$|quotations\/)/, 'QUOTATIONS'],
  [/^\/cab\/applications(\/|$)/, 'APPLICATIONS'],
  [/^\/cab\/settings\/travel-policy$/, 'QUOTATIONS_TRAVEL'],
  [/^\/cab\/agreement-terms$/, 'AGREEMENTS_TERMS'],
  [/^\/cab\/certification-agreements(\/|$)/, 'AGREEMENTS'],
  [/^\/cab\/(audit-execution$|audit-planning\/[^/]+\/execution$)/, 'AUDIT_EXECUTION'],
  [/^\/cab\/(audit-reporting(\/|$)|audit-planning\/[^/]+\/stage-report$)/, 'AUDIT_REPORTING'],
  [/^\/cab\/audit-planning(\/|$)/, 'AUDIT_PLANNING'],
  [/^\/cab\/audit-checklists$/, 'AUDIT_PLANNING_CHECKLISTS'],
  [/^\/cab\/nonconformities(\/|$)/, 'NONCONFORMITIES'],
  [/^\/cab\/decisions(\/|$)/, 'DECISIONS'],
  [/^\/cab\/certificates(\/|$)/, 'CERTIFICATES'],
  [/^\/cab\/certification(\/|$)/, 'CERTIFICATION_CYCLES'],
  [/^\/cab\/competence(\/|$)/, 'COMPETENCE'],
  [/^\/cab\/impartiality$/, 'COMPETENCE_IMPARTIALITY'],
  [/^\/cab\/team-availability$/, 'COMPETENCE_AVAILABILITY'],
  [/^\/cab\/dashboard$/, 'ANALYTICS'],
]

/** The module a page belongs to, '' when it needs none. A /cab page nobody listed is closed. */
export function moduleOfPage(href: string): string {
  const path = href.split(/[?#]/)[0].replace(/\/+$/, '').toLowerCase()
  const page = PAGES.find(([pattern]) => pattern.test(path))
  return page ? page[1] : path.startsWith('/cab/') ? 'UNLISTED' : ''
}

export function canOpenPage(access: Pick<AccessState, 'modules'>, href: string): boolean {
  const need = moduleOfPage(href)
  return !need || access.modules.includes(need)
}

/** Works while the company profile is unfinished; every other module prints or checks the CAB's own data (planModules.js). */
const WITHOUT_PROFILE = ['', 'COMPETENCE', 'COMPETENCE_IMPARTIALITY', 'COMPETENCE_AVAILABILITY', 'AUDIT_PLANNING_CHECKLISTS', 'QUOTATIONS_TRAVEL', 'ANALYTICS']
export const waitsForProfile = (access: Pick<AccessState, 'status'>, module: string): boolean =>
  access.status === 'ACTIVE_ONBOARDING' && !WITHOUT_PROFILE.includes(module)

/** Where a CAB has to go instead of `pathname`, or null when it may stay. */
export function cabRedirect(access: AccessState, pathname: string): { to: string; notInPlan?: boolean; needsProfile?: boolean; sameApplication?: boolean } | null {
  const unfinished = access.status === 'ACTIVE_ONBOARDING'
  if (unfinished && pathname === ONBOARDING) return null
  const step =
    unfinished && !access.setupStarted ? ONBOARDING : access.status !== 'ACTIVE' && !unfinished ? PLAN_PAGE : access.overLimit ? TEAM_PAGE : null
  if (step) return pathname === step ? null : { to: step }
  if (pathname === PLAN_PAGE || pathname === TEAM_PAGE) return { to: HOME }
  if (canOpenPage(access, pathname)) return waitsForProfile(access, moduleOfPage(pathname)) ? { to: PROFILE_PAGE, needsProfile: true } : null
  // the step between the review and the quotation: without it, an application goes straight on
  if (FEASIBILITY.test(pathname) && access.modules.includes('QUOTATIONS')) return { to: pathname.replace(FEASIBILITY, '/quotation'), sameApplication: true }
  return { to: HOME, notInPlan: true }
}

export interface CatalogueModule {
  code: string
  /** Only a module the Super Admin added has these two. */
  id?: string
  name?: string
  needs: string[]
  features: string[]
}

export const allModules = (catalogue: CatalogueModule[]): string[] => catalogue.flatMap((m) => [m.code, ...m.features])

const NOT_READY = ['CONTACTS', 'OFFERS', 'INVOICES', 'CLIENT_PORTAL', 'SSO', 'DATA_MIGRATION']
/** In the menu but not ready yet, or added by the Super Admin for later. */
export const isSoon = (code: string): boolean => NOT_READY.includes(code) || code.startsWith('EXTRA_')

/** The groups of the CAB's menu (cab.sidebar.groups); `extra` holds what the Super Admin added. */
const GROUPS: [string, string[]][] = [
  ['customerCommercial', ['SALES_HUB', 'CLIENTS', 'CONTACTS', 'APPLICATIONS', 'QUOTATIONS', 'OFFERS', 'AGREEMENTS', 'INVOICES']],
  ['auditOperations', ['AUDIT_PLANNING', 'AUDIT_EXECUTION', 'AUDIT_REPORTING', 'NONCONFORMITIES']],
  ['certification', ['DECISIONS', 'CERTIFICATION_CYCLES', 'CERTIFICATES']],
  ['peoplePortals', ['COMPETENCE', 'CLIENT_PORTAL']],
  ['insights', ['ANALYTICS']],
  ['administration', ['SSO', 'DATA_MIGRATION']],
]
export function groupModules(catalogue: CatalogueModule[]): { group: string; modules: CatalogueModule[] }[] {
  const listed = GROUPS.flatMap(([, codes]) => codes)
  return [...GROUPS.map(([group, codes]) => ({ group, modules: catalogue.filter((m) => codes.includes(m.code)) })), { group: 'extra', modules: catalogue.filter((m) => !listed.includes(m.code)) }].filter((g) => g.modules.length)
}

/** Ticks or unticks a module in the plan form, together with what it needs or what cannot work without it. */
export function toggleModule(catalogue: CatalogueModule[], selected: string[], code: string): string[] {
  const needsOf = (c: string) => catalogue.find((m) => m.code === c)?.needs ?? catalogue.filter((m) => m.features.includes(c)).map((m) => m.code)
  const all = allModules(catalogue)
  const next = new Set(selected)
  const add = (c: string) => {
    next.add(c)
    needsOf(c).filter((n) => !next.has(n)).forEach(add)
  }
  const remove = (c: string) => {
    next.delete(c)
    all.filter((other) => next.has(other) && needsOf(other).includes(c)).forEach(remove)
  }
  if (next.has(code)) remove(code)
  else add(code)
  return all.filter((c) => next.has(c))
}
