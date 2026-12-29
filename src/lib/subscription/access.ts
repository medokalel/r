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
  /** Only for a team member who signs in: who they are, and what their roles add or take away. `modules` is already theirs. */
  member?: { id: string; name: string; roles: string[] }
  /** Modules without pages for this role, only the data another page needs. */
  reads?: string[]
  /** Modules this role looks at and changes nothing in. */
  readOnly?: string[]
  /** The named steps this role may take (memberRoles.js on the server). */
  can?: string[]
}

/** A team member who does not run the account. The main account and an Admin member open every page, some of them only to look at (`readOnly`, `can`). */
export const isLimited = (access: Pick<AccessState, 'member'>): boolean => Boolean(access.member && !access.member.roles.includes('ADMIN'))
/** All of a person's roles in one line. */
export const roleNames = (t: (key: string) => string, roles: string[]): string => roles.map((role) => t(`cab.impartialityRegister.roles.${role}`)).join(' · ')

export const PLAN_PAGE = '/cab/plan'
export const TEAM_PAGE = '/cab/team-limit'
export const SUPER_ADMIN_HOME = '/admin/subscriptions'
export const SUPER_ADMIN_PLANS = '/admin/plans'
export const SUPER_ADMIN_INVOICES = '/admin/invoices'
const HOME = '/workspace'
const FEASIBILITY = /\/technical-feasibility$/
const ONBOARDING = '/onboarding'
export const PROFILE_PAGE = '/cab/company-profile'

/** First match wins. An empty module = open to every active CAB. */
const PAGES: [RegExp, string][] = [
  [/^\/cab\/(workspace|company-profile|settings|subscription|onboarding|activity-log)$/, ''],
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
  [/^\/cab\/audit-reporting\/findings\/new$/, 'AUDIT_EXECUTION'], // saved with the audit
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

/** Pages that are one step of a module: only for the roles that may take it. */
const STEP_PAGES: [RegExp, string][] = [
  [/^\/cab\/audit-planning\/new$/, 'createPlan'],
  [/^\/cab\/certification-agreements\/[^/]+\/countersign$/, 'countersign'],
  [/^\/cab\/competence\/persons\/(new|[^/]+\/edit)$/, 'manageTeam'],
]
/** What the CAB pays, its own profile and who did what: the main account's and an Admin's. */
const ADMIN_PAGES = /^\/cab\/(company-profile|subscription|onboarding|activity-log)$/

/** Before the server has answered with the steps nothing is hidden; it refuses what is not allowed anyway. */
const takes = (access: Pick<AccessState, 'can'>, step: string): boolean => !access.can || access.can.includes(step)

export function canOpenPage(access: Pick<AccessState, 'modules' | 'member' | 'can' | 'readOnly'>, href: string): boolean {
  const need = moduleOfPage(href)
  if (need && !access.modules.includes(need)) return false
  const path = href.split(/[?#]/)[0]
  const step = STEP_PAGES.find(([pattern]) => pattern.test(path))
  if (step) return takes(access, step[1])
  return !(isLimited(access) && ADMIN_PAGES.test(path)) && !(/\/(new|edit)$/.test(path) && access.readOnly?.includes(need))
}

/** Whether to offer something: a page ("/cab/…"), work in a module ("CLIENTS") or a named step ("countersign"). */
export function may(access: AccessState, what: string): boolean {
  if (what.startsWith('/')) return canOpenPage(access, what)
  return takes(access, what) || (access.modules.includes(what) && !access.readOnly?.includes(what))
}

/** Pages with a step for roles that otherwise only read there. */
const STEPS_ON_PAGE: [RegExp, string[]][] = [
  [/\/stage-report$/, ['writeReport', 'reviewReport']],
  [/^\/cab\/(applications\/(.+\/)?quotation$|quotations\/)/, ['reviewReceipt']],
  [/^\/cab\/certification-agreements\/[^/]+$/, ['approveAgreement', 'countersign']],
  [/^\/cab\/audit-planning\/build\//, ['approveTeam', 'answerAssignment']],
]
/** A page this role only looks at. */
export const isViewOnly = (access: AccessState, pathname: string): boolean =>
  Boolean(access.readOnly?.includes(moduleOfPage(pathname))) && !STEPS_ON_PAGE.some(([page, steps]) => page.test(pathname) && steps.some((step) => access.can?.includes(step)))

/** Works while the company profile is unfinished; every other module prints or checks the CAB's own data (planModules.js). */
const WITHOUT_PROFILE = ['', 'COMPETENCE', 'COMPETENCE_IMPARTIALITY', 'COMPETENCE_AVAILABILITY', 'AUDIT_PLANNING_CHECKLISTS', 'QUOTATIONS_TRAVEL', 'ANALYTICS']
export const waitsForProfile = (access: Pick<AccessState, 'status'>, module: string): boolean =>
  access.status === 'ACTIVE_ONBOARDING' && !WITHOUT_PROFILE.includes(module)

/** The plan, the first setup or the team size has to be settled first, and only the main account or an Admin can do that. */
export const mustWait = (access: AccessState): boolean =>
  access.overLimit || !(access.status === 'ACTIVE' || (access.status === 'ACTIVE_ONBOARDING' && access.setupStarted))

/** Where a CAB has to go instead of `pathname`, or null when it may stay. */
export function cabRedirect(access: AccessState, pathname: string): { to: string; notInPlan?: boolean; notInRole?: boolean; needsProfile?: boolean; sameApplication?: boolean } | null {
  const unfinished = access.status === 'ACTIVE_ONBOARDING'
  const limited = isLimited(access)
  if (limited && mustWait(access)) return null // the gate says so in place of the page
  if (limited && pathname === ONBOARDING) return { to: HOME }
  if (unfinished && pathname === ONBOARDING) return null
  const step =
    unfinished && !access.setupStarted ? ONBOARDING : access.status !== 'ACTIVE' && !unfinished ? PLAN_PAGE : access.overLimit ? TEAM_PAGE : null
  if (step) return pathname === step ? null : { to: step }
  if (pathname === PLAN_PAGE || pathname === TEAM_PAGE) return { to: HOME }
  if (canOpenPage(access, pathname)) return waitsForProfile(access, moduleOfPage(pathname)) ? { to: limited ? HOME : PROFILE_PAGE, needsProfile: true } : null
  // the step between the review and the quotation: without it, an application goes straight on
  if (FEASIBILITY.test(pathname) && access.modules.includes('QUOTATIONS')) return { to: pathname.replace(FEASIBILITY, '/quotation'), sameApplication: true }
  return limited || access.modules.includes(moduleOfPage(pathname)) ? { to: HOME, notInRole: true } : { to: HOME, notInPlan: true }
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

const NOT_READY = ['CONTACTS', 'OFFERS', 'CLIENT_PORTAL', 'SSO', 'DATA_MIGRATION']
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
