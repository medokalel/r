/**
 * My subscription — mock data and the pricing rules behind the page.
 *
 * The shape mirrors what the iCASCO platform returns for a CAB subscription so
 * the page can be swapped onto the real endpoints without touching the layout.
 * Every figure here is demo data: plans, the module catalog, the current
 * subscription and its invoices.
 */

export type Cycle = 'MONTHLY' | 'YEARLY'
export type PlanCode = string
export type SubscriptionStatus = string

/** Every module the platform sells, in the order the designs list them. */
export const FEATURES = [
  'quotations',
  'offers',
  'invoices',
  'audit_planning',
  'audit_reporting',
  'nonconformities',
  'decisions',
  'certificates',
  'certification_cycles',
  'competence',
  'contacts',
  'client_portal',
  'wallet',
  'assistant',
  'dashboard_analytics',
  'iaf_api',
  'excel_import',
  'sso',
] as const

export type FeatureKey = (typeof FEATURES)[number]

/** Modules that carry their own price; everything else is part of every plan. */
export const MODULE_PRICES: Partial<Record<FeatureKey, number>> = {
  certification_cycles: 60,
  competence: 60,
  client_portal: 70,
  wallet: 40,
  assistant: 120,
  dashboard_analytics: 50,
  iaf_api: 150,
  excel_import: 30,
  sso: 80,
}

export const PRICED_MODULES = FEATURES.filter((feature) => MODULE_PRICES[feature] != null)
export const CORE_FEATURES = FEATURES.filter((feature) => MODULE_PRICES[feature] == null)

export interface Plan {
  id: string
  code: PlanCode
  name: string
  description: string
  sortOrder: number
  priceMonthly: number
  priceYearly: number
  /** `null` = unlimited (the platform sends teamLimit null for unlimited). */
  includedUsers: number | null
  maxActiveCertificates: number | null
  iafApiQuota: number | null
  supportHoursMonthly: number | null
  features: Record<string, boolean>
  /** True for a plan that came from the platform API: it carries no IAF quota or support hours. */
  fromApi?: boolean
}

const featuresOf = (keys: FeatureKey[]): Record<string, boolean> =>
  Object.fromEntries(FEATURES.map((feature) => [feature, keys.includes(feature)]))

const BASIC_FEATURES: FeatureKey[] = [
  'quotations',
  'offers',
  'invoices',
  'audit_planning',
  'audit_reporting',
  'nonconformities',
  'decisions',
  'certificates',
  'contacts',
]

const PROFESSIONAL_FEATURES: FeatureKey[] = [
  ...BASIC_FEATURES,
  'certification_cycles',
  'competence',
  'client_portal',
  'wallet',
  'dashboard_analytics',
  'excel_import',
]

export const PLANS: Plan[] = [
  {
    id: 'plan-basic',
    code: 'BASIC',
    name: 'Basic',
    description: 'Core certification workflow for small certification bodies.',
    sortOrder: 1,
    priceMonthly: 299,
    priceYearly: 2990,
    includedUsers: 5,
    maxActiveCertificates: 100,
    iafApiQuota: 50,
    supportHoursMonthly: 3,
    features: featuresOf(BASIC_FEATURES),
  },
  {
    id: 'plan-professional',
    code: 'PROFESSIONAL',
    name: 'Professional',
    description: 'Full certification lifecycle with competence, cycles and the client portal.',
    sortOrder: 2,
    priceMonthly: 699,
    priceYearly: 6990,
    includedUsers: 15,
    maxActiveCertificates: 500,
    iafApiQuota: 250,
    supportHoursMonthly: 6,
    features: featuresOf(PROFESSIONAL_FEATURES),
  },
  {
    id: 'plan-enterprise',
    code: 'ENTERPRISE',
    name: 'Enterprise',
    description: 'Every module, unlimited certificates and the IAF API.',
    sortOrder: 3,
    priceMonthly: 1499,
    priceYearly: 14990,
    includedUsers: 50,
    maxActiveCertificates: null,
    iafApiQuota: null,
    supportHoursMonthly: 12,
    features: featuresOf([...FEATURES]),
  },
]

/** Monthly base of each plan inside the configurator (before modules). */
export const TIER_BASE: Record<string, number> = {
  BASIC: 299,
  PROFESSIONAL: 389,
  ENTERPRISE: 839,
}

export interface Catalog {
  /** Monthly base per plan code, when the API supplies the plans. */
  tierBase?: Record<string, number>
  modulePrices: Partial<Record<FeatureKey, number>>
  extraUserPrice: number
  vatRate: number
  currencies: { code: string; rate: number }[]
  ratesUpdatedAt: string
}

export const CATALOG: Catalog = {
  modulePrices: MODULE_PRICES,
  extraUserPrice: 10,
  vatRate: 0.15,
  currencies: [
    { code: 'SAR', rate: 3.75 },
    { code: 'USD', rate: 1 },
  ],
  ratesUpdatedAt: '2026-11-01',
}

export interface PlanConfig {
  tier: PlanCode
  modules: FeatureKey[]
  extraUsers: number
  billingCycle: Cycle
  couponCode: string | null
  monthly: number
  custom: boolean
}

export interface Invoice {
  id: string
  number: string
  periodStart: string
  periodEnd: string
  dueDate: string
  total: number
  totalSar: number
  status: 'PAID' | 'ISSUED' | 'OVERDUE'
}

export interface ScheduledChange {
  planCode: PlanCode
  planName: string
  billingCycle: Cycle
  effectiveAt: string
}

export interface Subscription {
  plan: Plan
  status: SubscriptionStatus
  billingCycle: Cycle
  currentPeriodEnd: string
  features: Record<string, boolean>
  limits: {
    users: { used: number; limit: number | null }
    /** `unknown` marks a usage figure the API does not report yet. */
    certificates: { active: number; limit: number | null; unknown?: boolean }
  }
  config: PlanConfig
  scheduledChange: ScheduledChange | null
  invoices: Invoice[]
  readOnly: boolean
  ended: boolean
  impersonation: boolean
}

/** The CAB account the demo signs in as: Professional, yearly, 14 users, 412 certificates. */
export const SUBSCRIPTION: Subscription = {
  plan: PLANS[1],
  status: 'ACTIVE',
  billingCycle: 'YEARLY',
  currentPeriodEnd: '2027-02-11',
  features: featuresOf([...PROFESSIONAL_FEATURES, 'sso']),
  limits: {
    users: { used: 14, limit: 17 },
    certificates: { active: 412, limit: 500 },
  },
  config: {
    tier: 'PROFESSIONAL',
    modules: ['certification_cycles', 'competence', 'client_portal', 'wallet', 'dashboard_analytics', 'excel_import', 'sso'],
    extraUsers: 2,
    billingCycle: 'YEARLY',
    couponCode: null,
    monthly: 799,
    custom: false,
  },
  scheduledChange: null,
  invoices: [
    {
      id: 'inv-1',
      number: 'ICS-INV-2026-0001',
      periodStart: '2026-02-11',
      periodEnd: '2027-02-06',
      dueDate: '2026-02-28',
      total: 8314.5,
      totalSar: 31179.38,
      status: 'PAID',
    },
  ],
  readOnly: false,
  ended: false,
  impersonation: false,
}

/* ── Pricing rules ─────────────────────────────────────────────────────── */

export type PlanState = 'CURRENT' | 'CYCLE' | 'UPGRADE' | 'DOWNGRADE'

/** What pressing the button on a plan card would do. */
export function planState(
  sub: Subscription,
  currentPlan: Plan | undefined,
  plan: Plan,
  cycle: Cycle,
): PlanState {
  if (plan.code === sub.plan.code) return cycle === sub.billingCycle ? 'CURRENT' : 'CYCLE'
  if (currentPlan && plan.sortOrder < currentPlan.sortOrder) return 'DOWNGRADE'
  return 'UPGRADE'
}

/** Monthly-equivalent price of a plan on a cycle, in USD. */
export const monthlyEquivalent = (plan: Plan, cycle: Cycle) =>
  cycle === 'YEARLY' ? plan.priceYearly / 12 : plan.priceMonthly

export interface Coupon {
  code: string
  percentOff: number
  durationMonths: number | null
}

/** Demo coupon table. Anything else is reported as an invalid code. */
export function validateCoupon(code: string): Coupon {
  const normalised = code.trim().toUpperCase()
  if (normalised === 'WELCOME10') return { code: normalised, percentOff: 0.1, durationMonths: null }
  if (normalised === 'YEARLY20') return { code: normalised, percentOff: 0.2, durationMonths: 12 }
  throw new Error('COUPON_INVALID')
}

export interface PriceLine {
  kind: 'tier' | 'module' | 'users' | 'discount'
  key: string
  monthly: number
}

export interface PriceBreakdown {
  lines: PriceLine[]
  monthlyList: number
  monthly: number
  perCycle: number
  perCycleVat: number
  perCycleTotal: number
  yearlySaving: number
}

/** Base + modules + extra users, then the yearly discount and VAT. */
export function priceBreakdown(
  catalog: Catalog,
  config: PlanConfig,
  coupon: Coupon | null = null,
): PriceBreakdown {
  const base = catalog.tierBase?.[config.tier] ?? TIER_BASE[config.tier] ?? 0
  const lines: PriceLine[] = [{ kind: 'tier', key: config.tier, monthly: base }]

  for (const module of PRICED_MODULES) {
    if (!config.modules.includes(module)) continue
    lines.push({ kind: 'module', key: module, monthly: catalog.modulePrices[module] ?? 0 })
  }
  if (config.extraUsers > 0) {
    lines.push({ kind: 'users', key: String(config.extraUsers), monthly: config.extraUsers * catalog.extraUserPrice })
  }

  const monthlyList = lines.reduce((total, line) => total + line.monthly, 0)
  const discount = coupon ? Math.round(monthlyList * coupon.percentOff * 100) / 100 : 0
  if (discount > 0) lines.push({ kind: 'discount', key: coupon!.code, monthly: -discount })

  const monthly = Math.round((monthlyList - discount) * 100) / 100
  const perCycle = config.billingCycle === 'YEARLY' ? Math.round(monthly * 10 * 100) / 100 : monthly
  const perCycleVat = Math.round(perCycle * catalog.vatRate * 100) / 100
  return {
    lines,
    monthlyList,
    monthly,
    perCycle,
    perCycleVat,
    perCycleTotal: Math.round((perCycle + perCycleVat) * 100) / 100,
    yearlySaving: Math.round(monthly * 2 * 100) / 100,
  }
}

export const configDiffers = (
  a: Pick<PlanConfig, 'tier' | 'modules' | 'extraUsers' | 'billingCycle'>,
  b: Pick<PlanConfig, 'tier' | 'modules' | 'extraUsers' | 'billingCycle'>,
) =>
  a.tier !== b.tier ||
  a.billingCycle !== b.billingCycle ||
  a.extraUsers !== b.extraUsers ||
  a.modules.length !== b.modules.length ||
  a.modules.some((module) => !b.modules.includes(module))

/** Days left in the paid period, capped at the length of the period. */
export function daysLeft(currentPeriodEnd: string, cycle: Cycle, today = new Date()): number {
  const periodDays = cycle === 'YEARLY' ? 365 : 30
  const remaining = Math.ceil((new Date(currentPeriodEnd).getTime() - today.getTime()) / 86_400_000)
  return Math.max(0, Math.min(periodDays, remaining))
}

/** Pro-rated charge for the rest of the period when upgrading mid-cycle. */
export function proration(sub: Subscription, currentPlan: Plan | undefined, nextPlan: Plan) {
  const days = daysLeft(sub.currentPeriodEnd, sub.billingCycle)
  const delta = monthlyEquivalent(nextPlan, sub.billingCycle) - (currentPlan ? monthlyEquivalent(currentPlan, sub.billingCycle) : 0)
  return { amount: Math.max(0, Math.round(((delta * 12 * days) / 365) * 100) / 100), days }
}

/* ── Formatting ────────────────────────────────────────────────────────── */

const LOCALE = 'en-US'

export const formatDate = (value: string | null | undefined) => {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).format(date)
}

export const formatNumber = (value: number) => new Intl.NumberFormat(LOCALE).format(value)

export const formatMoney = (value: number, currency = 'USD') =>
  new Intl.NumberFormat(LOCALE, {
    style: 'currency',
    currency,
    maximumFractionDigits: ['KWD', 'BHD', 'OMR', 'JOD'].includes(currency) ? 3 : 2,
  }).format(value)

export const formatPercent = (value: number) =>
  new Intl.NumberFormat(LOCALE, { style: 'percent', maximumFractionDigits: 2 }).format(value)

/** Converts a USD amount into the display currency. */
export const convert = (catalog: Catalog, usd: number, currency: string) => {
  const entry = catalog.currencies.find((item) => item.code === currency)
  return usd * (entry?.rate ?? 1)
}

export const currencyMoney = (catalog: Catalog, usd: number, currency: string) =>
  formatMoney(convert(catalog, usd, currency), currency)

export const planByCode = (code: string) => PLANS.find((plan) => plan.code === code)
