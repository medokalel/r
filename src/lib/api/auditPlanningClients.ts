import { getCountryOptions } from '@/lib/countries'
import { getCabProfile } from './cabApi'
import { getCabCertificationApplication } from './cabCertificationApplicationApi'
import { listCertificationAgreements } from './cabCertificationAgreementsApi'
import { listQuotations, type Quotation } from './cabQuotationApi'
import {
  fetchAuditPlans,
  type AuditPlanningClient,
  type AuditStageType,
  type ClientApplicationOption,
} from './cabAuditPlanningApi'

/**
 * The clients a CAB can plan an audit for: those with an accepted quotation. Each client offers the
 * stages of its quotation (the next one due first), taken from the application's sites, standards
 * and the quotation's audit days, plus a special audit.
 */

const STAGES: [string, AuditStageType][] = [
  ['STAGE_1', 'Stage 1'],
  ['STAGE_2', 'Stage 2'],
  ['SURVEILLANCE_1', 'Surveillance 1'],
  ['SURVEILLANCE_2', 'Surveillance 2'],
  ['RECERTIFICATION', 'Recertification'],
]

const shortCode = (id: string): string => id.replace(/-/g, '').slice(0, 8).toUpperCase()

export async function listAuditPlanningClients(): Promise<AuditPlanningClient[]> {
  const [{ items: quotations }, plans, agreements] = await Promise.all([
    listQuotations({ status: 'ACCEPTED', limit: 100 }),
    fetchAuditPlans(),
    listCertificationAgreements().catch(() => []),
  ])
  const newest = new Map<string, Quotation>()
  for (const quotation of quotations) if (!newest.has(quotation.applicationId)) newest.set(quotation.applicationId, quotation)
  const applications = (await Promise.all([...newest.keys()].map((id) => getCabCertificationApplication(id).catch(() => null)))).filter(
    (application): application is NonNullable<typeof application> => Boolean(application),
  )
  const countries = new Map<string, string>(getCountryOptions('en').map((option) => [option.code, option.name]))
  const clients = new Map<string, AuditPlanningClient>()
  const cab = (await getCabProfile().catch(() => null))?.cab
  const cabLocation = [cab?.mainOfficeAddress, cab?.city].filter(Boolean).join(', ')

  for (const application of applications) {
    const quotation = newest.get(application.id)!
    const organizationId = application.organizationId ?? ''
    const number = application.orderNumber ?? shortCode(application.id)
    const standards = (application.certificates ?? []).map((c) => c.certificateName || c.certificateCode || '').filter(Boolean)
    const standardName = standards.join(', ')
    // "No Branch" / "N/A" is a placeholder: the site is then the CAB's own registered location.
    const real = ((application.branches ?? [])[0] as { id?: string; branchName?: string; address?: string } | undefined)
    const branch = real && real.branchName !== 'No Branch' ? real : undefined
    const legal = application.legalInfo
    const site = {
      siteCode: `SITE-${shortCode(branch?.id ?? application.id).slice(0, 4)}`,
      siteName: branch?.branchName || legal?.organizationName || application.organization?.name || '',
      siteAddress: (branch?.address !== 'N/A' && branch?.address) || cabLocation || legal?.auditSiteAddress || legal?.headOfficeAddress || '',
    }
    const scope = application.declarationInfo?.certificateScopeEn || application.declarationInfo?.certificateScopeAr || ''
    const present = STAGES.filter(([code]) => quotation.events.some((event) => event.auditEventType === code))
    const stages = present.length ? present : STAGES.slice(0, 1)
    const planned = new Set(plans.filter((plan) => plan.applicationNumber === number).map((plan) => plan.stage))
    const ordered = [...stages.filter(([, label]) => !planned.has(label)), ...stages.filter(([, label]) => planned.has(label))]

    let client = clients.get(organizationId)
    if (!client) {
      const owned = agreements.filter((agreement) => (agreement as { clientId?: string }).clientId === organizationId)
      const agreement = owned.find((item) => item.status === 'active') ?? owned[0]
      client = {
        organizationId,
        code: shortCode(organizationId),
        name: application.organization?.name ?? legal?.organizationName ?? '',
        country: countries.get((legal?.country ?? '').toUpperCase()) ?? legal?.country ?? '',
        primaryContactName: legal?.representativeName ?? '',
        primaryContactEmail: legal?.email ?? '',
        primaryContactPhone: legal?.mobile ?? '',
        agreementId: agreement ? `${agreement.reference} v${agreement.version}` : '',
        agreementActive: agreement?.status === 'active',
        options: [],
      }
      clients.set(organizationId, client)
    }

    const days = (label: string, total: number) => `${number} · ${label} — ${standardName || number}${total ? ` (${total} day${total === 1 ? '' : 's'})` : ''}`
    const options: ClientApplicationOption[] = ordered.map(([code, stage], index): ClientApplicationOption => {
      const total = quotation.stageDays?.[code] ?? 0
      return {
        id: `${application.id}:${code}`,
        applicationId: application.id,
        paid: quotation.paymentReceipt?.status === 'APPROVED',
        branchId: branch?.id ?? null,
        type: index === 0 && code === 'STAGE_1' ? 'application' : 'cycle',
        label: days(stage, total),
        stage,
        applicationNumber: number,
        standardName,
        standards,
        reviewedDurationDays: total,
        scope,
        ...site,
      }
    })
    client.options.push(...options)
  }

  // A special audit is for one certificate, so each application gets its own special option.
  for (const client of clients.values()) {
    const applications = new Map(client.options.map((option) => [option.applicationId, option]))
    for (const first of applications.values()) {
      client.options.push({
        id: `special:${first.applicationId}`,
        applicationId: first.applicationId,
        paid: first.paid,
        branchId: first.branchId,
        type: 'special',
        label: 'None: special audit (reason required)',
        stage: 'Special Audit',
        applicationNumber: first.applicationNumber,
        standardName: 'Special Audit',
        standards: first.standards,
        reviewedDurationDays: 1,
        siteCode: first.siteCode,
        siteName: first.siteName,
        siteAddress: first.siteAddress,
        scope: first.scope,
      })
    }
  }
  return [...clients.values()].sort((a, b) => a.name.localeCompare(b.name))
}
