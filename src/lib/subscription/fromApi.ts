/**
 * Turns the platform's subscription payloads into the shapes the My subscription
 * page renders. The page and its components were written against a demo model;
 * this is the one place that translates, so the design never learns about the API.
 */
import type { CabAccess, Offer, Plan as ApiPlan, SubscriptionInfo, TeamMember } from '@/lib/api/subscriptionApi'
import {
  FEATURES,
  PRICED_MODULES,
  type FeatureKey,
  type Plan,
  type Subscription,
} from './cabSubscriptionMock'

const round = (value: number) => Math.round(value * 100) / 100
/** Amounts arrive as strings ("99.00") and may be null when a period is not sold. */
const amount = (value: string | null | undefined) => {
  const parsed = Number(value ?? '')
  return Number.isFinite(parsed) ? parsed : 0
}

/** Plans arrive by id and name; the page keys them by a short code. */
const codeOf = (name: string) => name.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_')

/** Module codes arrive upper snake (`AUDIT_PLANNING`); the page's keys are lower snake. */
const FEATURE_BY_CODE = new Map<string, FeatureKey>(
  FEATURES.map((feature) => [feature.replace(/_/g, '').toUpperCase(), feature]),
)

export function featureOfModule(code: string): FeatureKey | null {
  return FEATURE_BY_CODE.get(String(code).replace(/[\s_-]+/g, '').toUpperCase()) ?? null
}

const emptyFeatures = () => Object.fromEntries(FEATURES.map((feature) => [feature, false])) as Record<string, boolean>

const featuresOf = (modules: string[] | undefined) => {
  const features = emptyFeatures()
  for (const code of modules ?? []) {
    const feature = featureOfModule(code)
    if (feature) features[feature] = true
  }
  return features
}

/** A platform plan in the page's model. The API has no IAF quota and no support hours. */
export function toPlan(plan: ApiPlan, index: number): Plan {
  return {
    id: plan.id,
    code: codeOf(plan.name) || plan.id,
    name: plan.name,
    description: plan.description ?? '',
    sortOrder: index + 1,
    priceMonthly: amount(plan.monthlyPrice),
    priceYearly: amount(plan.yearlyPrice),
    includedUsers: plan.teamLimit,
    maxActiveCertificates: plan.certificateLimit,
    iafApiQuota: null,
    supportHoursMonthly: null,
    features: featuresOf(plan.modules),
    fromApi: true,
  }
}

/** The platform's plans in the page's model, in the order the API returned them. */
export const toPlans = (apiPlans: ApiPlan[]): Plan[] => apiPlans.map(toPlan)

/** A custom plan (or one the offer no longer lists), rebuilt from the subscription row itself. */
function planFromSubscription(info: SubscriptionInfo): Plan {
  const yearly = info.billingPeriod === 'YEARLY'
  const price = amount(info.price)
  return {
    id: info.planId ?? 'custom',
    code: info.planId ? codeOf(info.planName) || info.planId : 'CUSTOM',
    name: info.planName,
    description: '',
    sortOrder: 0,
    priceMonthly: yearly ? round(price / 12) : price,
    priceYearly: yearly ? price : round(price * 12),
    includedUsers: info.teamLimit,
    maxActiveCertificates: info.certificateLimit,
    iafApiQuota: null,
    supportHoursMonthly: null,
    features: featuresOf(info.modules),
    fromApi: true,
  }
}

/** The page's subscription, filled from `/cab/access`, the offer and the team. */
export function toSubscription(access: CabAccess, offer: Offer, team: TeamMember[]): Subscription {
  const plans = toPlans(offer.plans ?? [])
  const info = access.current ?? access.ended
  const listed = info?.planId ? plans.find((plan) => plan.id === info.planId) : undefined
  const plan = listed ?? (info ? planFromSubscription(info) : plans[0])

  // The access payload carries the modules this CAB can actually open, which is
  // more accurate than the plan's list: it includes per-tenant overrides.
  const features = emptyFeatures()
  const source = access.modules?.length ? access.modules.filter((code) => !access.missing?.includes(code)) : null
  for (const code of source ?? Object.keys(plan?.features ?? {}).filter((key) => plan?.features[key])) {
    const feature = featureOfModule(code)
    if (feature && feature in features) features[feature] = true
  }

  const scheduled = access.request?.state === 'SCHEDULED' ? access.request : null
  const included = plan?.includedUsers ?? null
  const extraUsers = included == null ? 0 : Math.max(0, (access.limits?.teamMembers ?? included) - included)
  const pricedModules = PRICED_MODULES.filter((module) => plan?.features?.[module])
  const activeTeam = team.filter((member) => member.status === 'ACTIVE').length
  const billingCycle = (info?.billingPeriod ?? 'MONTHLY') as Subscription['billingCycle']

  return {
    plan: plan as Plan,
    status: access.status,
    billingCycle,
    currentPeriodEnd: info?.endDate ?? '',
    features,
    limits: {
      users: {
        used: access.usage?.teamMembers ?? activeTeam,
        limit: access.limits?.teamMembers ?? null,
      },
      certificates: {
        active: access.usage?.certificates ?? 0,
        limit: access.limits?.certificates ?? null,
        unknown: access.usage?.certificates == null,
      },
    },
    config: {
      tier: plan?.code ?? 'CUSTOM',
      modules: pricedModules,
      extraUsers,
      billingCycle,
      couponCode: null,
      monthly: plan?.priceMonthly ?? 0,
      custom: !info?.planId,
    },
    scheduledChange: scheduled
      ? {
          planCode: scheduled.planId ?? 'CUSTOM',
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
