import { fetchAgreementTerms, type AuditPlanGateMode } from './cabAgreementTermsApi'
import { listCertificationAgreements } from './cabCertificationAgreementsApi'
import type { AuditStageType } from './cabAuditPlanningApi'

/** Stages that need the client's certification agreement to be active before the plan is sent. */
const GATED_STAGES: AuditStageType[] = ['Stage 1', 'Stage 2', 'Recertification']

export interface AgreementGate {
  /** The stage needs an active agreement. */
  required: boolean
  /** The gate lets the plan through: the stage needs no agreement or the client has an active one. */
  satisfied: boolean
  /** The client has an active agreement, whatever the stage. */
  active: boolean
  /** Reference of the client's active agreement (else its latest), for example `AGR-0001 v1`; empty when there is none. */
  agreement: string
  /** What the CAB chose to happen when it is missing: stop the plan or only warn. */
  mode: AuditPlanGateMode
}

/** The CAB's audit plan gate (agreement terms) applied to one client and stage. */
export async function evaluateAgreementGate(organizationId: string, stage: AuditStageType): Promise<AgreementGate> {
  const [terms, agreements] = await Promise.all([
    fetchAgreementTerms().catch(() => null),
    listCertificationAgreements().catch(() => []),
  ])
  const owned = agreements.filter((agreement) => (agreement as { clientId?: string }).clientId === organizationId)
  const active = owned.find((agreement) => agreement.status === 'active')
  const latest = active ?? owned[0]
  const required = GATED_STAGES.includes(stage)
  return {
    required,
    satisfied: !required || Boolean(active),
    active: Boolean(active),
    agreement: latest ? `${latest.reference} v${latest.version}` : '',
    mode: terms?.auditPlanGate ?? 'block',
  }
}
