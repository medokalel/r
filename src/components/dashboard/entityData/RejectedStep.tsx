import { Fragment, useState } from 'react'
import { useTranslation } from 'react-i18next'
import * as Dialog from '@radix-ui/react-dialog'
import { Button } from '@/components/ui/Button'
import { Textarea } from '@/components/ui/TextField'
import { toast } from '@/lib/toast'

function InfoCircleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <circle cx="8" cy="8" r="6.5" stroke="#e74d3c" strokeWidth="1.2" />
      <path d="M8 5.5v.5M8 7v4" stroke="#e74d3c" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  )
}

function MessageMinusIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path d="M5.33 13.33 2 14l.67-3.33A6 6 0 1 1 5.33 13.33Z" stroke="#6b7280" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M6 8h4" stroke="#6b7280" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  )
}

const rejectionReasons = [
  { key: 'commercialExpired', num: '01' },
  { key: 'nonCompliance', num: '02' },
] as const

interface RejectedStepProps {
  onEditAndResubmit?: () => void
  onOpenFeedback?: () => void
}

export function RejectedStep({ onEditAndResubmit, onOpenFeedback }: RejectedStepProps) {
  const { t } = useTranslation()
  const [contactOpen, setContactOpen] = useState(false)
  const [supportMessage, setSupportMessage] = useState('')

  const handleDownloadReport = () => {
    const lines = [
      t('accreditation.status.rejected.title'),
      t('accreditation.status.rejected.fileTitle'),
      '',
      ...rejectionReasons.map(
        ({ key, num }) =>
          `${num}. ${t(`accreditation.status.rejected.reasons.${key}.title`)}\n   ${t(
            `accreditation.status.rejected.reasons.${key}.description`,
          )}`,
      ),
    ]
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'rejection-summary-report.txt'
    link.click()
    URL.revokeObjectURL(url)
  }

  const handleSendSupportMessage = () => {
    if (!supportMessage.trim()) {
      toast.error(t('validation.required', 'Please enter your message.'))
      return
    }
    setSupportMessage('')
    setContactOpen(false)
    toast.success(
      t(
        'accreditation.status.rejected.messageSent',
        'Your inquiry has been sent to the certification body.',
      ),
    )
  }

  return (
    <div className="flex flex-1 flex-col gap-5 rounded-[16px] border border-[#ececec] bg-white p-[21px]">
      {/* Banner */}
      <div className="flex flex-wrap items-center justify-between gap-5 rounded-[16px] bg-[rgba(252,234,232,0.5)] px-5 py-6">
        <div className="flex items-center gap-5">
          <img src="/icon-rejected.svg" alt="" width={72} height={72} aria-hidden className="shrink-0" />
          <div>
            <h2 className="text-[22px] font-medium leading-[1.6] tracking-[-0.6px] text-error-500 sm:text-[24px]">
              {t('accreditation.status.rejected.title')}
            </h2>
            <p className="text-[16px] font-light leading-[1.6] text-neutral-500 sm:text-[18px]">
              {t('accreditation.status.rejected.subtitle')}
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="lg"
          onClick={() => setContactOpen(true)}
          className="shrink-0 rounded-[8px] text-[16px]"
        >
          {t('accreditation.status.rejected.contactUs')}
        </Button>
      </div>

      {/* Rejection file section */}
      <div className="overflow-clip rounded-[16px] border border-[#ececec] bg-[#fcfcfc]">
        {/* Section header */}
        <div className="flex items-center justify-between border-b border-[#ececec] bg-[#f4f4f4] px-5 py-6 text-[16px]">
          <p className="font-bold text-neutral-500">
            {t('accreditation.status.rejected.fileTitle')}
          </p>
          <div className="flex items-center gap-1 text-neutral-500">
            <span className="font-bold text-primary">
              {t('accreditation.status.rejected.reviewDate')}
            </span>
            <span className="font-semibold">04 : 24</span>
            <span className="font-semibold">2026 / 01 / 26</span>
          </div>
        </div>

        {/* Rejection items */}
        <div className="flex flex-col gap-10 px-5 pb-10 pt-10">
          {rejectionReasons.map(({ key, num }, index) => (
            <Fragment key={key}>
              {index > 0 && <hr className="border-[#ececec]" />}
              <div className="flex items-start gap-[17px]">
                <div className="flex h-14 w-[82px] shrink-0 items-center justify-center rounded-[8px] bg-[#ececec] text-[18px] font-medium leading-[1.6] text-neutral-900">
                  {num}
                </div>
                <div className="flex min-w-0 flex-1 flex-col items-start gap-3">
                  <p className="text-[18px] font-medium leading-[1.6] tracking-[-0.6px] text-neutral-900">
                    {t(`accreditation.status.rejected.reasons.${key}.title`)}
                  </p>
                  <p className="text-[16px] leading-[1.6] text-neutral-500">
                    {t(`accreditation.status.rejected.reasons.${key}.description`)}
                  </p>
                  <div className="flex items-center gap-1 rounded-[8px] bg-[rgba(252,234,232,0.5)] p-2">
                    <InfoCircleIcon />
                    <span className="text-[14px] leading-[1.6] text-error-500">
                      {t(`accreditation.status.rejected.reasons.${key}.tag`)}
                    </span>
                  </div>
                </div>
              </div>
            </Fragment>
          ))}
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
              type="button"
              variant="primary"
              size="lg"
              onClick={onEditAndResubmit}
              className="w-full max-w-[293px] rounded-[8px]"
            >
              {t('accreditation.status.rejected.editAndResubmit')}
            </Button>
            <div className="flex items-center gap-1">
              <span className="text-[16px] leading-[1.6] text-neutral-500">
                {t('accreditation.status.rejected.downloadReportSuffix')}
              </span>
              <button
                type="button"
                onClick={handleDownloadReport}
                className="text-[14px] font-bold leading-[1.6] text-neutral-500 underline underline-offset-2 hover:text-primary"
              >
                {t('accreditation.status.rejected.downloadReport')}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Help footer strip */}
      <div className="flex flex-wrap items-center justify-center gap-4 rounded-[16px] border border-[#d1dbfa] bg-[#f3f6fd] px-4 py-5">
        <button
          type="button"
          onClick={() => setContactOpen(true)}
          className="text-[14px] font-medium leading-[1.6] text-neutral-900 underline underline-offset-2 hover:text-primary"
        >
          {t('accreditation.status.rejected.talkToSupport')}
        </button>
        <div className="hidden h-[29px] w-px bg-[#ececec] sm:block" />
        <div className="flex items-center gap-3">
          <p className="text-[14px] font-light leading-[1.6] text-neutral-500">
            {t('accreditation.status.rejected.helpText')}
          </p>
          <MessageMinusIcon />
        </div>
      </div>

      {/* Contact CAB / Support Dialog */}
      <Dialog.Root open={contactOpen} onOpenChange={setContactOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45" />
          <Dialog.Content
            aria-describedby={undefined}
            className="fixed start-1/2 top-1/2 z-50 flex w-[min(520px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-[16px] border border-[#ececec] bg-white p-6 shadow-xl focus:outline-none rtl:translate-x-1/2"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <Dialog.Title className="text-[20px] font-bold text-neutral-900">
                  {t('accreditation.status.rejected.contactUs')}
                </Dialog.Title>
                <p className="mt-1 text-[13.5px] text-neutral-500">
                  {t('accreditation.status.rejected.helpText')}
                </p>
              </div>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label={t('common.close')}
                  className="flex size-8 items-center justify-center rounded-full border border-neutral-200 text-neutral-600 hover:bg-neutral-50"
                >
                  ✕
                </button>
              </Dialog.Close>
            </div>

            <Textarea
              rows={4}
              value={supportMessage}
              onChange={(e) => setSupportMessage(e.target.value)}
              placeholder={t(
                'accreditation.entityData.feedback.placeholder',
                'Write your question or clarification request...',
              )}
            />

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              {onOpenFeedback ? (
                <button
                  type="button"
                  onClick={() => {
                    setContactOpen(false)
                    onOpenFeedback()
                  }}
                  className="text-[13.5px] font-semibold text-primary hover:underline"
                >
                  {t('accreditation.entityData.feedback.pageTitle', 'Open follow-up thread')}
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2.5">
                <Dialog.Close asChild>
                  <Button type="button" variant="outline">
                    {t('common.cancel', 'Cancel')}
                  </Button>
                </Dialog.Close>
                <Button type="button" variant="primary" onClick={handleSendSupportMessage}>
                  {t('common.send', 'Send')}
                </Button>
              </div>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  )
}
