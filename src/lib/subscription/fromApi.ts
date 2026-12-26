/**
 * Turns the platform's subscription payloads into the shapes the My subscription
 * page renders. The page and its components were written against a demo model;
 * this is the one place that translates, so the design never learns about the API.
 */
import type { CabAccess, Plan as ApiPlan, TeamMember } from '@/lib/api/subscriptionApi'
import {
  FEATURES,
  PRICED_MODULES,
  type FeatureKey,
  type Plan,
  type Subscription,
} from './cabSubscriptionMock'

const round = (value: number) => Math.round(value * 100) / 100

/** The API sells plans by id and name only; the page keys plans by a short code. */
const codeOf = (name: string) => name.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_')

/** Module codes arrive upper snake (`AUDIT_PLANNING`); the page's keys are lower snake. */
const FEATURE_BY_CODE = new Map<string, FeatureKey>(
  FEATURES.map((feature) => [feature.replace(/_/g, '').toUpperCase(), feature]),
)

export function featureOfModule(code: string): FeatureKey | null {
  return FEATURE_BY_CODE.get(String(code).replace(/[\s_-]+/g, '').toUpperCase()) ?? null
}

const emptyFeatures = () => Object.fromEntries(FEATURES.map((feature) => [feature, false])) as Record<string, boolean>

/** A platform plan in the page's model. The API has no IAF quota, support hours or per-cycle prices. */
export function toPlan(plan: ApiPlan, index: number): Plan {
  const yearly = plan.billingPeriod === 'YEARLY'
  const features = emptyFeatures()
  for (const code of plan.modules ?? []) {
    const feature = featureOfModule(code)
    if (feature) features[feature] = true
  }
  return {
    id: plan.id,
    code: codeOf(plan.name) || plan.id,
    name: plan.name,
    description: plan.description ?? '',
    sortOrder: index + 1,
    priceMonthly: yearly ? round(plan.price / 12) : plan.price,
    priceYearly: yearly ? plan.price : round(plan.price * 12),
    includedUsers: plan.teamLimit,
    maxActiveCertificates: plan.certificateLimit,
    iafApiQuota: null,
    supportHoursMonthly: null,
    features,
    fromApi: true,
  }
}

/** A plan the API no longer lists, rebuilt from the subscription row itself. */
function planFromSubscription(info: NonNullable<CabAccess['current']>): Plan {
  const yearly = info.billingPeriod === 'YEARLY'
  return {
    id: info.planId,
    code: codeOf(info.planName) || info.planId,
    name: info.planName,
    description: '',
    sortOrder: 0,
    priceMonthly: yearly ? round(info.price / 12) : info.price,
    priceYearly: yearly ? info.price : round(info.price * 12),
    includedUsers: null,
    maxActiveCertificates: null,
    iafApiQuota: null,
    supportHoursMonthly: null,
    features: emptyFeatures(),
    fromApi: true,
  }
}

/** The platform's plans in the page's model, in the order the API returned them. */
export const toPlans = (apiPlans: ApiPlan[]): Plan[] => apiPlans.map(toPlan)

/** The page's subscription, filled from `/cab/access`, the plan list and the team. */
export function toSubscription(access: CabAccess, apiPlans: ApiPlan[], team: TeamMember[]): Subscription {
  const plans = apiPlans.map(toPlan)
  const info = access.current ?? access.ended
  const listed = info ? plans.find((plan) => plan.id === info.planId) : undefined
  const plan = listed ?? (info ? planFromSubscription(info) : plans[0] ?? planFromSubscription({
    id: '', planId: '', planName: '—', price: 0, currency: 'USD', billingPeriod: 'MONTHLY', startDate: null, endDate: null,
  }))

  // The access payload carries the modules this CAB can actually open, which is
  // more accurate than the plan's list: it includes per-tenant overrides.
  const features = emptyFeatures()
  const source = access.modules?.length ? access.modules : plan.features ? Object.keys(plan.features).filter((key) => plan.features[key]) : []
  for (const code of source) {
    const feature = featureOfModule(code) ?? (FEATURES as readonly string[]).includes(code) ? (featureOfModule(code) ?? (code as FeatureKey)) : null
    if (feature && feature in features) features[feature] = true
  }

  const scheduled = access.request?.state === 'SCHEDULED' ? access.request : null
  const extraUsers =
    plan.includedUsers == null
      ? 0
      : Math.max(0, (access.limits?.teamMembers ?? plan.includedUsers) - plan.includedUsers)
  const pricedModules = PRICED_MODULES.filter((module) => plan.features?.[module])
  const activeTeam = team.filter((member) => member.status === 'ACTIVE').length

  return {
    plan,
    status: access.status,
    billingCycle: (info?.billingPeriod ?? 'MONTHLY') as Subscription['billingCycle'],
    currentPeriodEnd: info?.endDate ?? '',
    features,
    limits: {
      users: {
        used: access.usage?.teamMembers ?? activeTeam,
        limit: access.limits?.teamMembers ?? null,
      },
      certificates: {
        active: 0,
        limit: access.limits?.certificates ?? null,
        unknown: true,
      },
    },
    config: {
      tier: plan.code,
      modules: pricedModules,
      extraUsers,
      billingCycle: (info?.billingPeriod ?? 'MONTHLY') as Subscription['billingCycle'],
      couponCode: null,
      monthly: plan.priceMonthly,
      custom: false,
    },
    scheduledChange: scheduled
      ? {
          planCode: scheduled.planId,
          planName: scheduled.planName,
          billingCycle: scheduled.billingPeriod as Subscription['billingCycle'],
          effectiveAt: scheduled.effectiveDate ?? scheduled.endDate ?? '',
        }
      : null,
    invoices: [],
    readOnly: access.status === 'ENDED' || access.status === 'REJECTED',
    ended: access.status === 'ENDED',
    impersonation: false,
  }
}
