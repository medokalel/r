import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { MessageBubble, eventMessage } from '@/components/dashboard/entityData/EntityDataFeedbackStep'
import { getCabApplicationInformationRequired, type CabApplicationInformationRequired } from '@/lib/api/cabApplicationInformationRequiredApi'
import { getFeedbackThread, sendFeedback, type FeedbackEvent, type FeedbackMessage, type FeedbackSide } from '@/lib/api/applicationFeedbackApi'

/** Fields the CAB reviewer ticked as wrong while reviewing; read by FlagToggle. Null outside the review. */
export const FlagContext = createContext<{ flagged: Set<string>; toggle: (key: string) => void } | null>(null)

export function FlagToggle({ fieldKey }: { fieldKey: string }) {
  const { t } = useTranslation()
  const flags = useContext(FlagContext)
  if (!flags) return null
  const on = flags.flagged.has(fieldKey)
  return (
    <label className={`inline-flex cursor-pointer items-center gap-1 text-[11px] ${on ? 'font-semibold text-error-500' : 'text-neutral-500'}`}>
      <input type="checkbox" checked={on} onChange={() => flags.toggle(fieldKey)} />
      {t('applicationFeedback.markWrong', 'Mark as incorrect')}
    </label>
  )
}

/** The feedback thread of an application: opens for the CAB and the client once it is rejected. */
export function ApplicationFeedbackChat({ applicationId, side }: { applicationId: string; side: FeedbackSide }) {
  const { t, i18n } = useTranslation()
  const [messages, setMessages] = useState<FeedbackMessage[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const [closed, setClosed] = useState(false)
  const [events, setEvents] = useState<FeedbackEvent[]>([])
  const [info, setInfo] = useState<CabApplicationInformationRequired | null>(null)
  // the CAB also sees the information requests it sent and what the client answered, in the same thread
  useEffect(() => {
    if (side === 'cab') getCabApplicationInformationRequired(applicationId).then(setInfo, () => undefined)
  }, [applicationId, side])

  const load = useCallback(() => getFeedbackThread(applicationId, side).then((r) => { setMessages(r.messages); setEvents(r.events); setClosed(r.closed) }, () => undefined), [applicationId, side])
  useEffect(() => {
    void load()
    const timer = setInterval(() => void load(), 15000)
    return () => clearInterval(timer)
  }, [load])

  const send = async () => {
    if (!text.trim()) return
    setBusy(true)
    setError(false)
    try {
      await sendFeedback(applicationId, side, text)
      setText('')
      await load()
    } catch (e) {
      if ((e as { status?: number }).status === 409) setClosed(true)
      else setError(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-[16px] border border-[#ececec] bg-white p-5">
      <h3 className="text-[16px] font-semibold text-neutral-900">{t('applicationFeedback.title', 'Feedback chat')}</h3>
      <div className="flex max-h-[560px] flex-col gap-4 overflow-y-auto">
        {messages.length === 0 && <p className="text-[13px] text-neutral-400">{t('applicationFeedback.empty', 'No messages yet.')}</p>}
        {info?.requests.map((r) => (
          <MessageBubble key={`rq-${r.id}`} message={{ id: r.id, author: 'reviewer', name: r.requestedBy.name, role: t('accreditation.entityData.feedback.reviewerRole', 'Certification body'), timestamp: `${r.requestedOnDate} ${r.requestedOnTime}`, text: [r.description, r.reference && `${r.reference}`, r.dueDate && `${t('applicationFeedback.due', 'Due')}: ${r.dueDate}`].filter(Boolean).join('\n') }} />
        ))}
        {info?.responses.map((r) => (
          <MessageBubble key={`rs-${r.id}`} message={{ id: r.id, author: 'applicant', name: r.submittedBy, role: t('accreditation.entityData.feedback.applicantRole', 'Client'), timestamp: `${r.submittedOnDate} ${r.submittedOnTime}`, text: r.text, attachments: r.attachments.map((a) => a.name) }} />
        ))}
        {[...messages.map((m) => ({ at: Date.parse(m.at), m, e: null as FeedbackEvent | null })), ...events.map((e) => ({ at: Date.parse(e.at), m: null as FeedbackMessage | null, e }))]
          .sort((a, b) => a.at - b.at)
          .map(({ m, e }) => e ? (
            <MessageBubble key={`ev-${e.id}`} message={eventMessage(e, t('applicationFeedback.statusChanged', 'Status'), new Date(e.at).toLocaleString(i18n.language))} />
          ) : m && (
          <div key={m.id}>
            <MessageBubble message={{ id: m.id, author: m.fromCab ? 'reviewer' : 'applicant', name: m.by, role: m.fromCab ? t('accreditation.entityData.feedback.reviewerRole', 'Certification body') : t('accreditation.entityData.feedback.applicantRole', 'Client'), timestamp: new Date(m.at).toLocaleString(i18n.language), text: m.text }} />
            {m.fields && m.fields.length > 0 && (
              <p className="mt-1 text-[12px] font-medium text-error-500">
                {t('applicationFeedback.markedFields', '{{count}} fields marked for correction', { count: m.fields.length })}
              </p>
            )}
          </div>
        ))}
      </div>
      {closed && <p role="alert" className="rounded-[8px] bg-[#fafafa] px-3 py-2 text-[13px] text-neutral-600">{t('accreditation.entityData.feedback.closed')}</p>}
      {!closed && <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={3}
        maxLength={5000}
        placeholder={t('applicationFeedback.placeholder', 'Write a message…')}
        className="w-full rounded-[8px] border border-[#e2e2e2] p-3 text-[14px] focus:border-primary focus:outline-none"
      />}
      {error && <p role="alert" className="text-[13px] text-error-500">{t('applicationFeedback.sendError', 'Could not send the message. Try again.')}</p>}
      <div className={closed ? 'hidden' : 'flex justify-end'}>
        <Button type="button" size="sm" disabled={busy || !text.trim()} onClick={() => void send()}>
          {t('applicationFeedback.send', 'Send')}
        </Button>
      </div>
    </section>
  )
}
