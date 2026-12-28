import { useId, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { Textarea } from '@/components/ui'
import type { Approval } from '@/lib/api/memberApi'

/** A step inside the CAB before something goes to the client: who answered and what, and the answer itself for the role that gives it. */
export function ApprovalPanel({ kind, approval, waiting, mayAnswer, alsoBySending, busy, onAnswer, children }: {
  kind: 'days' | 'agreement' | 'team'
  approval: Approval | null
  /** Said instead of who has to answer. */
  waiting?: string
  mayAnswer: boolean
  /** Whoever may answer and send approves by sending. */
  alsoBySending?: boolean
  busy: boolean
  onAnswer: (approved: boolean, note: string) => void
  children?: ReactNode
}) {
  const { t, i18n } = useTranslation()
  const id = useId()
  const [note, setNote] = useState('')
  const [noteMissing, setNoteMissing] = useState(false)
  const state = approval?.status ?? 'WAITING'

  const answer = (approved: boolean) => {
    if (!approved && !note.trim()) return setNoteMissing(true)
    onAnswer(approved, note)
    setNote('')
  }

  return (
    <section className="rounded-[16px] border border-[#ececec] bg-white p-5" aria-labelledby={`${id}-title`} aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={`${id}-title`} className="text-[16px] font-bold text-primary">{t(`memberAccess.approval.${kind}.title`)}</h2>
        <StatusBadge tone={state === 'APPROVED' ? 'success' : state === 'RETURNED' ? 'error' : 'warning'}>{t(`memberAccess.approval.state.${state}`)}</StatusBadge>
      </div>
      <p className="mt-2 text-[13px] text-neutral-600">
        {approval
          ? <>{t(`memberAccess.approval.by.${approval.status}`, { name: approval.name })} · <bdi>{new Date(approval.at).toLocaleString(i18n.language)}</bdi></>
          : (waiting ?? t(`memberAccess.approval.${kind}.waiting`))}
      </p>
      {approval?.note && <p dir="auto" className="mt-2 whitespace-pre-line rounded-[8px] bg-[#f9fafb] px-3 py-2 text-start text-[13px] text-neutral-900">{approval.note}</p>}

      {mayAnswer && state !== 'APPROVED' && (
        <div className="mt-4 space-y-3 border-t border-[#ececec] pt-4">
          <div className="space-y-1.5">
            <label htmlFor={`${id}-note`} className="text-[13px] font-medium text-neutral-800">{t('memberAccess.approval.note')}</label>
            <Textarea id={`${id}-note`} rows={2} maxLength={1000} value={note} aria-invalid={noteMissing} onChange={(e) => { setNote(e.target.value); setNoteMissing(false) }} />
            {noteMissing && <p role="alert" className="text-[12px] text-[#e74c3c]">{t('memberAccess.approval.noteMissing')}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" variant="primary" disabled={busy} onClick={() => answer(true)}>{t(`memberAccess.approval.${kind}.approve`)}</Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => answer(false)} className="border-[#fecaca] text-[#b91c1c] hover:bg-[#fef2f2]">{t('memberAccess.approval.return')}</Button>
            {alsoBySending && <span className="text-[12px] text-neutral-500">{t('memberAccess.approval.bySending')}</span>}
          </div>
        </div>
      )}
      {children}
    </section>
  )
}
