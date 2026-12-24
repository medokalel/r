/**
 * MOCK DATA for the CAB "My subscription" page.
 *
 * The subscription endpoints are still being built on the backend. Every value the page
 * shows lives here, behind `getCabSubscription()`, so swapping in the real endpoints means
 * replacing this one function - the page never reads a number from anywhere else.
 */

export interface SubscriptionPlanCard {
  id: 'basic' | 'professional' | 'enterprise'
  name: string
  tagline: string
  pricePerYear: number
  pricePerMonthEquivalent: number
  namedUsers: number
  activeCertificates: number | 'unlimited'
  iafApiCallsPerMonth: number | 'unlimited'
  supportHoursPerMonth: number
  modules: string[]
}

export interface SubscriptionModuleOption {
  id: string
  partOfPlan?: string
  monthlyPriceSar: number
  includedEverywhere?: boolean
}

export interface SubscriptionInvoice {
  number: string
  periodStart: string
  periodEnd: string
  dueDate: string
  amountUsd: number
  amountSar: number
  status: 'paid' | 'due' | 'overdue'
}

export interface CabSubscription {
  planId: SubscriptionPlanCard['id']
  planName: string
  status: 'active' | 'trial' | 'past_due'
  billingCycle: 'monthly' | 'yearly'
  renewsOn: string
  daysUntilRenewal: number
  supportHoursPerMonth: number
  usage: { namedUsers: number; includedUsers: number; activeCertificates: number; certificateCap: number }
  priceUsdPerYear: number
  includedModules: string[]
  notIncludedModules: string[]
  plans: SubscriptionPlanCard[]
  buildYourPlan: {
    basePlanId: SubscriptionPlanCard['id']
    extraUsers: number
    extraUserMonthlySar: number
    modules: SubscriptionModuleOption[]
    includedEverywhere: string[]
    perMonthSar: number
    perYearSar: number
    subtotalSar: number
    vatSar: number
    vatRatePct: number
    invoicedUsd: number
    ratesUpdatedOn: string
  }
  invoices: SubscriptionInvoice[]
}

const MOCK: CabSubscription = {
  planId: 'professional',
  planName: 'Professional',
  status: 'active',
  billingCycle: 'yearly',
  renewsOn: '2027-02-10',
  daysUntilRenewal: 48,
  supportHoursPerMonth: 6,
  usage: { namedUsers: 14, includedUsers: 15, activeCertificates: 412, certificateCap: 500 },
  priceUsdPerYear: 6990,
  includedModules: [
    'quotations', 'offers', 'invoices', 'auditPlanning', 'auditReporting', 'nonconformities',
    'certificationDecisions', 'certificates', 'certificationCycles', 'competence', 'contacts',
    'clientPortal', 'digitalWallet', 'reportsAnalytics', 'excelImport', 'sso',
  ],
  notIncludedModules: ['aiAssistant', 'iafCertSearchApi'],
  plans: [
    {
      id: 'basic',
      name: 'Basic',
      tagline: 'Core certification workflow for small certification bodies.',
      pricePerYear: 2990,
      pricePerMonthEquivalent: 249.17,
      namedUsers: 5,
      activeCertificates: 100,
      iafApiCallsPerMonth: 50,
      supportHoursPerMonth: 3,
      modules: ['quotations', 'offers', 'invoices', 'auditPlanning', 'auditReporting', 'nonconformities', 'certificationDecisions', 'certificates', 'contacts'],
    },
    {
      id: 'professional',
      name: 'Professional',
      tagline: 'Full certification lifecycle with competence, cycles and the client portal.',
      pricePerYear: 6990,
      pricePerMonthEquivalent: 582.5,
      namedUsers: 15,
      activeCertificates: 500,
      iafApiCallsPerMonth: 250,
      supportHoursPerMonth: 6,
      modules: ['quotations', 'offers', 'invoices', 'auditPlanning', 'auditReporting', 'nonconformities', 'certificationDecisions', 'certificates', 'certificationCycles', 'competence', 'contacts', 'clientPortal', 'digitalWallet', 'reportsAnalytics', 'excelImport', 'sso'],
    },
    {
      id: 'enterprise',
      name: 'Enterprise',
      tagline: 'Every module, unlimited certificates and the IAF API.',
      pricePerYear: 14990,
      pricePerMonthEquivalent: 1249.17,
      namedUsers: 50,
      activeCertificates: 'unlimited',
      iafApiCallsPerMonth: 'unlimited',
      supportHoursPerMonth: 12,
      modules: ['quotations', 'offers', 'invoices', 'auditPlanning', 'auditReporting', 'nonconformities', 'certificationDecisions', 'certificates', 'certificationCycles', 'competence', 'contacts', 'clientPortal', 'digitalWallet', 'aiAssistant', 'reportsAnalytics', 'iafCertSearchApi', 'excelImport', 'sso'],
    },
  ],
  buildYourPlan: {
    basePlanId: 'professional',
    extraUsers: 2,
    extraUserMonthlySar: 37.5,
    modules: [
      { id: 'certificationCycles', partOfPlan: 'professional', monthlyPriceSar: 225 },
      { id: 'competence', partOfPlan: 'professional', monthlyPriceSar: 225 },
      { id: 'clientPortal', partOfPlan: 'professional', monthlyPriceSar: 262.5 },
      { id: 'digitalWallet', partOfPlan: 'professional', monthlyPriceSar: 150 },
      { id: 'aiAssistant', monthlyPriceSar: 450 },
      { id: 'reportsAnalytics', partOfPlan: 'professional', monthlyPriceSar: 187.5 },
      { id: 'iafCertSearchApi', monthlyPriceSar: 562.5 },
      { id: 'excelImport', partOfPlan: 'professional', monthlyPriceSar: 112.5 },
      { id: 'sso', partOfPlan: 'professional', monthlyPriceSar: 300 },
    ],
    includedEverywhere: ['quotations', 'offers', 'invoices', 'auditPlanning', 'auditReporting', 'nonconformities', 'certificationDecisions', 'certificates', 'contacts'],
    perMonthSar: 2996.25,
    perYearSar: 34456.88,
    subtotalSar: 29962.5,
    vatSar: 4494.38,
    vatRatePct: 15,
    invoicedUsd: 9188.5,
    ratesUpdatedOn: '2026-11-01',
  },
  invoices: [
    {
      number: 'ICS-INV-2026-0001',
      periodStart: '2026-02-10',
      periodEnd: '2027-02-05',
      dueDate: '2026-02-27',
      amountUsd: 8314.5,
      amountSar: 31179.38,
      status: 'paid',
    },
  ],
}

/** The one accessor the page uses. Replace the body with the real endpoints when they land. */
export async function getCabSubscription(): Promise<CabSubscription> {
  return MOCK
}
