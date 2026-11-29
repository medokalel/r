import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { evaluateAgreementGate, type AgreementGate } from '@/lib/api/auditPlanGate'
import type { AuditStageType } from '@/lib/api/cabAuditPlanningApi'
import { ROUTES } from '@/lib/routes'
import { cn } from '@/lib/utils'

interface AgreementGateNoticeProps {
  organizationId: string
  stage: AuditStageType
}

/** Tells the CAB the client has no active certification agreement, when the stage needs one. */
export function AgreementGateNotice({ organizationId, stage }: AgreementGateNoticeProps) {
  const { t } = useTranslation()
  const key = `${organizationId}|${stage}`
  const [result, setResult] = useState<{ key: string; gate: AgreementGate } | null>(null)

  useEffect(() => {
    let active = true
    evaluateAgreementGate(organizationId, stage)
      .then((gate) => active && setResult({ key, gate }))
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [organizationId, stage, key])

  const gate = result?.key === key ? result.gate : null
  if (!gate || gate.satisfied) return null
  const block = gate.mode === 'block'

  return (
    <div
      role={block ? 'alert' : 'status'}
      className={cn(
        'flex flex-col gap-1 rounded-[8px] border px-4 py-3 text-[13px]',
        block ? 'border-error-100 bg-error-50 text-error-700' : 'border-warning-100 bg-warning-50 text-warning-700',
      )}
    >
      <p className="font-semibold">{t(block ? 'cab.auditPlanning.gate.blockTitle' : 'cab.auditPlanning.gate.warnTitle')}</p>
      <p>{t(block ? 'cab.auditPlanning.gate.blockBody' : 'cab.auditPlanning.gate.warnBody')}</p>
      <Link to={ROUTES.cabCertificationAgreements} className="w-fit font-semibold underline underline-offset-4">
        {t('cab.auditPlanning.gate.openAgreements')}
      </Link>
    </div>
  )
}
