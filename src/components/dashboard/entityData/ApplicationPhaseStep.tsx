import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import type { ApplicationPhase } from '@/lib/api/certificationApplicationApi'
import { cabPhaseText, clientPhaseText } from '@/lib/applicationPhase'
import { ROUTES } from '@/lib/routes'

/** The screen of a sent application: what it is waiting for right now. */
export function ApplicationPhaseStep({ phase, forCab }: { phase?: ApplicationPhase | null; forCab?: boolean }) {
  const { t } = useTranslation()
  if (!phase) return null
  const { title, subtitle } = forCab ? { title: cabPhaseText(t, phase), subtitle: '' } : clientPhaseText(t, phase)
  const issued = phase.step === 'certificateIssued'
  const hasOffer = !forCab && (phase.stage === 'financial' || (phase.stage === 'quotation' && phase.step !== 'offerPreparing'))

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 px-4 py-8 text-center sm:gap-6 sm:py-12">
      <img
        src={issued ? '/icon-approved.svg' : '/icon-hourglass.svg'}
        alt=""
        width={213}
        height={247}
        className="h-32 w-auto sm:h-44 lg:h-52"
        aria-hidden
      />
      <div className="max-w-[600px] space-y-2 sm:space-y-3" role="status">
        <h2 className="text-[20px] font-semibold leading-[1.5] text-[#1236a3] sm:text-h2">{title}</h2>
        {subtitle && <p className="text-[14px] leading-[1.6] text-neutral-500 sm:text-body-2">{subtitle}</p>}
      </div>
      {hasOffer && (
        <Link
          to={ROUTES.quotations}
          className="inline-flex h-12 items-center justify-center rounded-[8px] bg-[#1236a3] px-6 text-[15px] font-semibold text-white transition-colors hover:bg-[#0f2d8a]"
        >
          {t('accreditation.phase.openOffers')}
        </Link>
      )}
    </div>
  )
}
