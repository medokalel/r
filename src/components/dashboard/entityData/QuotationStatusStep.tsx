import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { useApplicationForm } from '@/components/dashboard/entityData/ApplicationFormContext'
import { ROUTES } from '@/lib/routes'

/**
 * Finding 6: the four quotation statuses used to open the read-only application form
 * with no explanation of where the application stands. This is the smallest screen
 * that says it, and it opens the client's offers when there is one to open.
 */
export function QuotationStatusStep({ stageKey }: { stageKey?: string } = {}) {
  const { t, i18n } = useTranslation()
  const { status } = useApplicationForm()
  // The bar's own derived stage wins over the request's raw status: the raw status
  // freezes at QUOTATION_ACCEPTED, which left this screen saying "next step is the
  // payment receipt" long after the payment, the agreement and the audit plan.
  const stageCopyKey =
    stageKey && i18n.exists(`accreditation.requestStageCopy.${stageKey}.title`)
      ? `accreditation.requestStageCopy.${stageKey}`
      : null
  const key =
    status === 'QUOTATION_ACCEPTED'
      ? 'accepted'
      : status === 'QUOTATION_REJECTED'
        ? 'rejected'
        : status === 'QUOTATION_ISSUED'
          ? 'issued'
          : 'created'
  const hasOffer = key !== 'created' && (!stageKey || stageKey === 'quotation' || stageKey === 'financial')

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 py-16 text-center">
      <img src="/icon-hourglass.svg" alt="" width={213} height={247} aria-hidden />
      <div className="max-w-[600px] space-y-3">
        <h2 className="text-h2 font-semibold leading-[1.6] text-[#1236a3]">
          {t(`${stageCopyKey ?? `accreditation.status.quotation.${key}`}.title`)}
        </h2>
        <p className="text-body-2 leading-[1.6] text-neutral-500">
          {t(`${stageCopyKey ?? `accreditation.status.quotation.${key}`}.subtitle`)}
        </p>
      </div>
      {hasOffer && (
        <Link
          to={ROUTES.quotations}
          className="inline-flex h-12 items-center justify-center rounded-[8px] bg-[#1236a3] px-6 text-[15px] font-semibold text-white transition-colors hover:bg-[#0f2d8a]"
        >
          {t('accreditation.status.quotation.openOffers')}
        </Link>
      )}
    </div>
  )
}
