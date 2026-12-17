import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { useApplicationForm } from '@/components/dashboard/entityData/ApplicationFormContext'
import { ROUTES } from '@/lib/routes'
import type { ApplicationStatusHistoryEntry } from '@/lib/api/certificationApplicationApi'

function InfoCircleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
      <circle cx="8" cy="8" r="6.5" stroke="#e74d3c" strokeWidth="1.2" />
      <path d="M8 5.5v.5M8 7v4" stroke="#e74d3c" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  )
}

function MessageMinusIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path d="M5.33 13.33 2 14l.67-3.33A6 6 0 1 1 5.33 13.33Z" stroke="#6b7280" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M6 8h4" stroke="#6b7280" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  )
}

interface RejectionReason {
  text: string
  at: string
}

/**
 * Finding 3: the reasons come from the status history the application payload already
 * returns. The API leaves the history item shape untyped, so the reason is read from
 * whichever note-like field the entry carries, and a rejection with no note reports
 * that instead of inventing a reason.
 */
function rejectionReasons(history: ApplicationStatusHistoryEntry[] = []): RejectionReason[] {
  return history
    .filter((entry) => {
      const value = entry.toStatus ?? entry.status
      return typeof value === 'string' && value.toUpperCase() === 'REJECTED'
    })
    .map((entry) => {
      const candidates = [entry.note, entry.reason, entry.comment, entry.message, entry.description]
      const text = candidates.find((value): value is string => typeof value === 'string' && value.trim().length > 0)
      const at = [entry.createdAt, entry.changedAt, entry.at].find(
        (value): value is string => typeof value === 'string' && value.length > 0,
      )
      return { text: text ? text.trim() : '', at: at ?? '' }
    })
    .filter((entry) => entry.text.length > 0)
}

export function RejectedStep() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { statusHistory } = useApplicationForm()
  const reasons = rejectionReasons(statusHistory)
  const reviewedAt = reasons.find((reason) => reason.at)?.at

  const formattedReviewDate = reviewedAt
    ? new Intl.DateTimeFormat(i18n.language, {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(reviewedAt))
    : null

  return (
    <div className="flex flex-1 flex-col gap-5 rounded-[16px] border border-[#ececec] bg-white p-[21px]">
      {/* Banner */}
      <div className="flex items-center justify-between gap-5 rounded-[16px] bg-[rgba(252,234,232,0.5)] px-5 py-6">
        <div className="flex items-center gap-5">
          <img src="/icon-rejected.svg" alt="" width={96} height={96} aria-hidden className="shrink-0" />
          <div>
            <h2 className="text-[24px] font-medium leading-[1.6] tracking-[-0.6px] text-error-500">
              {t('accreditation.status.rejected.title')}
            </h2>
            <p className="text-[18px] font-light leading-[1.6] text-neutral-500">
              {t('accreditation.status.rejected.subtitle')}
            </p>
          </div>
        </div>
        <Button variant="secondary" size="lg" className="shrink-0 rounded-[8px] text-[16px]">
          {t('accreditation.status.rejected.contactUs')}
        </Button>
      </div>

      {/* Rejection file section */}
      <div className="overflow-clip rounded-[16px] border border-[#ececec] bg-[#fcfcfc]">
        <div className="flex items-center justify-between border-b border-[#ececec] bg-[#f4f4f4] px-5 py-6 text-[16px]">
          <p className="font-bold text-neutral-500">
            {t('accreditation.status.rejected.fileTitle')}
          </p>
          {formattedReviewDate && (
            <div className="flex items-center gap-1 text-neutral-500">
              <span className="font-bold text-primary">
                {t('accreditation.status.rejected.reviewDate')}
              </span>
              <span className="font-semibold">{formattedReviewDate}</span>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-10 px-5 pb-10 pt-10">
          {reasons.length === 0 ? (
            <div className="flex items-start gap-[17px]">
              <div className="flex h-14 w-[82px] shrink-0 items-center justify-center rounded-[8px] bg-[#ececec] text-[18px] font-medium leading-[1.6] text-neutral-900">
                01
              </div>
              <div className="flex min-w-0 flex-1 flex-col items-start gap-3">
                <p className="text-[18px] font-medium leading-[1.6] tracking-[-0.6px] text-neutral-900">
                  {t('accreditation.status.rejected.noReasonTitle')}
                </p>
                <p className="text-[16px] leading-[1.6] text-neutral-500">
                  {t('accreditation.status.rejected.noReasonRecorded')}
                </p>
              </div>
            </div>
          ) : (
            reasons.map((reason, index) => (
              <Fragment key={`${reason.at}-${index}`}>
                {index > 0 && <hr className="border-[#ececec]" />}
                <div className="flex items-start gap-[17px]">
                  <div className="flex h-14 w-[82px] shrink-0 items-center justify-center rounded-[8px] bg-[#ececec] text-[18px] font-medium leading-[1.6] text-neutral-900">
                    {String(index + 1).padStart(2, '0')}
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col items-start gap-3">
                    <p className="whitespace-pre-wrap text-[18px] font-medium leading-[1.6] tracking-[-0.6px] text-neutral-900">
                      {reason.text}
                    </p>
                    <div className="flex items-center gap-1 rounded-[8px] bg-[rgba(252,234,232,0.5)] p-2">
                      <InfoCircleIcon />
                      <span className="text-[14px] leading-[1.6] text-error-500">
                        {t('accreditation.status.rejected.reasonTag')}
                      </span>
                    </div>
                  </div>
                </div>
              </Fragment>
            ))
          )}
        </div>
      </div>

      {/* Are you ready for correction? */}
      <div className="overflow-clip rounded-[16px] border border-[#ececec] bg-[#fcfcfc] py-10">
        <div className="mx-auto flex max-w-[616px] flex-col items-center gap-5 text-center">
          <div className="flex flex-col items-center gap-4">
            <h3 className="text-[24px] font-medium leading-[1.6] tracking-[-0.6px] text-neutral-900">
              {t('accreditation.status.rejected.correctionTitle')}
            </h3>
            <p className="whitespace-pre-line text-[16px] font-light leading-[1.6] text-neutral-500">
              {t('accreditation.status.rejected.correctionSubtitle')}
            </p>
          </div>
          <div className="flex flex-col items-center gap-2">
            <Button
              variant="primary"
              size="lg"
              className="w-[293px] rounded-[8px]"
              onClick={() => navigate(ROUTES.certificationRequestNew)}
            >
              {t('accreditation.status.rejected.editAndResubmit')}
            </Button>
          </div>
        </div>
      </div>

      {/* Help footer strip */}
      <div className="flex items-center justify-center gap-4 rounded-[16px] border border-[#d1dbfa] bg-[#f3f6fd] py-5">
        <button type="button" className="text-[14px] font-medium leading-[1.6] text-neutral-900 underline underline-offset-2">
          {t('accreditation.status.rejected.talkToSupport')}
        </button>
        <div className="h-[29px] w-px bg-[#ececec]" />
        <div className="flex items-center gap-3">
          <p className="text-[14px] font-light leading-[1.6] text-neutral-500">
            {t('accreditation.status.rejected.helpText')}
          </p>
          <MessageMinusIcon />
        </div>
      </div>
    </div>
  )
}
