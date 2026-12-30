import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { AgreementGate } from '@/lib/api/auditPlanGate'
import { ROUTES, cabCertificationAgreementDetailsPath } from '@/lib/routes'
import { useMay } from '@/lib/subscription/store'

/** Tells the CAB what the application's agreement still needs before an audit can be planned or started. */
export function AgreementGateNotice({ gate }: { gate: AgreementGate | null }) {
  const { t } = useTranslation()
  const may = useMay()
  if (!gate || gate.ready) return null

  return (
    <div role="alert" className="flex flex-col gap-1 rounded-[8px] border border-error-100 bg-error-50 px-4 py-3 text-[13px] text-error-700">
      <p className="font-semibold">{t(gate.step === 'agreementEnded' ? 'cab.auditPlanning.gate.endedTitle' : 'cab.auditPlanning.gate.title')}</p>
      <p>{t(`cab.auditPlanning.gate.${gate.step}`)}</p>
      {may(ROUTES.cabCertificationAgreements) && (
        <Link
          to={gate.number ? cabCertificationAgreementDetailsPath(gate.number) : ROUTES.cabCertificationAgreements}
          className="w-fit font-semibold underline underline-offset-4"
        >
          {gate.number ? t('cab.auditPlanning.gate.openAgreement', { number: gate.number }) : t('cab.auditPlanning.gate.openAgreements')}
        </Link>
      )}
    </div>
  )
}
