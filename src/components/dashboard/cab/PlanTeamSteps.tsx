import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ApprovalPanel } from '@/components/dashboard/cab/ApprovalPanel'
import { Button } from '@/components/ui/Button'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { Textarea } from '@/components/ui'
import type { TeamAssignment, TeamSteps } from '@/lib/api/cabAuditPlanningApi'

const TONES = { WAITING: 'warning', ACCEPTED: 'success', DECLINED: 'error' } as const

/** Before the plan goes to the client: the technical manager confirms the team, then each person on it accepts and declares no conflict of interest. */
export function PlanTeamSteps({ steps, chosen, me, mayApprove, alsoBySending, busy, onTeam, onAssignment }: {
  steps: TeamSteps
  /** The team was chosen and passed the checks; before that there is nothing to confirm. */
  chosen: boolean
  /** The signed-in person's id in the team, if they are a member. */
  me?: string
  mayApprove: boolean
  alsoBySending: boolean
  busy: boolean
  onTeam: (approved: boolean, note: string) => void
  onAssignment: (answer: 'ACCEPTED' | 'DECLINED', reason: string) => void
}) {
  const { t } = useTranslation()
  const mine = steps.assignments.find((a) => a.employeeId === me)
  return (
    <ApprovalPanel kind="team" approval={steps.teamApproval} waiting={chosen ? undefined : t('memberAccess.approval.team.choosing')} mayAnswer={mayApprove && chosen} alsoBySending={alsoBySending} busy={busy} onAnswer={onTeam}>
      {steps.assignments.length > 0 && (
        <div className="mt-4 border-t border-[#ececec] pt-4">
          <h3 className="text-[14px] font-bold text-neutral-900">{t('memberAccess.assignment.title')}</h3>
          <ul className="mt-2 divide-y divide-[#f0f0f0]">
            {steps.assignments.map((a) => (
              <li key={a.employeeId} className="flex flex-wrap items-center justify-between gap-2 py-2 text-[13px]">
                <span className="min-w-0">
                  <bdi className="font-medium text-neutral-900">{a.name}</bdi>
                  {a.reason && <span dir="auto" className="block text-neutral-600">{a.reason}</span>}
                </span>
                <StatusBadge tone={TONES[a.answer]}>{t(`memberAccess.assignment.${a.answer}`)}</StatusBadge>
              </li>
            ))}
          </ul>
        </div>
      )}
      {mine && mine.answer !== 'ACCEPTED' && steps.teamApproval?.status === 'APPROVED' && <MyAnswer mine={mine} busy={busy} onAnswer={onAssignment} />}
    </ApprovalPanel>
  )
}

function MyAnswer({ mine, busy, onAnswer }: { mine: TeamAssignment; busy: boolean; onAnswer: (answer: 'ACCEPTED' | 'DECLINED', reason: string) => void }) {
  const { t } = useTranslation()
  const id = useId()
  const [declared, setDeclared] = useState(false)
  const [reason, setReason] = useState('')
  const [reasonMissing, setReasonMissing] = useState(false)
  return (
    <div className="mt-4 space-y-3 rounded-[12px] border border-[#dbe6ff] bg-[#f8faff] p-4">
      <h3 className="text-[14px] font-bold text-primary">{t(mine.answer === 'DECLINED' ? 'memberAccess.assignment.youDeclined' : 'memberAccess.assignment.yours')}</h3>
      <label className="flex cursor-pointer items-start gap-3 text-[13px] text-neutral-800">
        <input type="checkbox" checked={declared} onChange={(e) => setDeclared(e.target.checked)} className="mt-0.5 size-4 accent-[#1236a3]" />
        <span>{t('memberAccess.assignment.declaration')}</span>
      </label>
      <Button type="button" variant="primary" disabled={busy || !declared} onClick={() => onAnswer('ACCEPTED', '')}>{t('memberAccess.assignment.accept')}</Button>
      {mine.answer === 'WAITING' && (
        <div className="space-y-2 border-t border-[#dbe6ff] pt-3">
          <label htmlFor={id} className="text-[13px] font-medium text-neutral-800">{t('memberAccess.assignment.reason')}</label>
          <Textarea id={id} rows={2} maxLength={1000} value={reason} aria-invalid={reasonMissing} onChange={(e) => { setReason(e.target.value); setReasonMissing(false) }} />
          {reasonMissing && <p role="alert" className="text-[12px] text-[#e74c3c]">{t('memberAccess.assignment.reasonMissing')}</p>}
          <Button type="button" variant="outline" disabled={busy} onClick={() => (reason.trim() ? onAnswer('DECLINED', reason) : setReasonMissing(true))} className="border-[#fecaca] text-[#b91c1c] hover:bg-[#fef2f2]">{t('memberAccess.assignment.decline')}</Button>
        </div>
      )}
    </div>
  )
}
