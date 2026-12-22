import { useTranslation } from 'react-i18next'

export function UnderReviewStep() {
  const { t } = useTranslation()

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 px-4 py-8 text-center sm:gap-6 sm:py-12">
      <img
        src="/icon-hourglass.svg"
        alt=""
        width={213}
        height={247}
        className="h-32 w-auto sm:h-44 lg:h-52"
        aria-hidden
      />
      <div className="max-w-[600px] space-y-2 sm:space-y-3">
        <h2 className="text-[20px] font-semibold leading-[1.5] text-[#f59e0b] sm:text-h2">
          {t('accreditation.status.underReview.title')}
        </h2>
        <p className="text-[14px] leading-[1.6] text-neutral-500 sm:text-body-2">
          {t('accreditation.status.underReview.subtitle')}
        </p>
      </div>
    </div>
  )
}
