import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { OBJECTION_REASON_MIN_LENGTH, type ClientObjectionTarget } from '@/lib/api/clientAuditsApi'
import type { AuditPlan } from '@/lib/api/cabAuditPlanningApi'
import { cn } from '@/lib/utils'
import { ScrollLock } from '@/components/ui/ScrollLock'

export type ClientPlanDecisionMode = 'confirm' | 'objection'

interface ClientPlanDecisionDialogProps {
  isOpen: boolean
  mode: ClientPlanDecisionMode
  plan: AuditPlan
  onClose: () => void
  onConfirmPlan: () => void | Promise<void>
  onSubmitObjection: (payload: {
    objectionType: ClientObjectionTarget
    memberName?: string
    reason: string
  }) => void | Promise<void>
}

/**
 * The client's decision on a sent audit plan: approve the plan as scheduled,
 * or submit an objection to either the plan/dates as a whole or a specific team member.
 */
export function ClientPlanDecisionDialog({
  isOpen,
  mode,
  plan,
  onClose,
  onConfirmPlan,
  onSubmitObjection,
}: ClientPlanDecisionDialogProps) {
  const { t } = useTranslation()
  const [objectionType, setObjectionType] = useState<ClientObjectionTarget>('PLAN')
  const [memberName, setMemberName] = useState('')
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, onClose])

  if (!isOpen) return null

  const reasonValid = reason.trim().length >= OBJECTION_REASON_MIN_LENGTH
  const targetValid = objectionType === 'PLAN' || Boolean(memberName)
  const canSubmit =
    mode === 'confirm' ? !submitting : targetValid && reasonValid && !submitting

  const handleSubmit = async () => {
    if (!canSubmit) return
    setSubmitting(true)
    try {
      if (mode === 'confirm') {
        await onConfirmPlan()
      } else {
        await onSubmitObjection({
          objectionType,
          ...(objectionType === 'TEAM_MEMBER' ? { memberName } : {}),
          reason: reason.trim(),
        })
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-900/50 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <ScrollLock />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="client-plan-decision-title"
        className="w-full max-w-[520px] rounded-[16px] bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#eef0f4] pb-4">
          <h3 id="client-plan-decision-title" className="text-[17px] font-bold text-neutral-900">
            {mode === 'confirm'
              ? t('clientAudits.plan.dialog.confirmTitle')
              : t('clientAudits.plan.dialog.objectionTitle')}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.cancel')}
            className="text-[20px] leading-none text-neutral-400 hover:text-neutral-600"
          >
            ×
          </button>
        </div>

        <p className="mt-4 text-[13px] leading-relaxed text-neutral-600">
          {mode === 'confirm'
            ? t('clientAudits.plan.dialog.confirmBody', { plan: plan.planNumber })
            : t('clientAudits.plan.dialog.objectionBody')}
        </p>

        {mode === 'objection' && (
          <>
            <div className="mt-4">
              <p className="mb-2 block text-[13px] font-medium text-neutral-800">
                {t('clientAudits.plan.dialog.objectionTargetLabel')} <span className="text-red-600">*</span>
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" role="radiogroup">
                {(['PLAN', 'TEAM_MEMBER'] as ClientObjectionTarget[]).map((target) => (
                  <button
                    key={target}
                    type="button"
                    role="radio"
                    aria-checked={objectionType === target}
                    onClick={() => setObjectionType(target)}
                    className={cn(
                      'flex items-center justify-center rounded-[10px] border px-3 py-2.5 text-[13px] font-medium transition-colors',
                      objectionType === target
                        ? 'border-primary bg-[#eef2fd] text-primary font-semibold'
                        : 'border-[#e2e2e2] bg-white text-neutral-700 hover:border-[#c7d4f7] hover:bg-[#f8faff]',
                    )}
                  >
                    {t(`clientAudits.plan.dialog.objectionTargets.${target}`)}
                  </button>
                ))}
              </div>
            </div>

            {objectionType === 'TEAM_MEMBER' && (
              <div className="mt-4">
                <p className="mb-1.5 block text-[13px] font-medium text-neutral-800">
                  {t('clientAudits.plan.dialog.memberLabel')} <span className="text-red-600">*</span>
                </p>
                <ul className="flex max-h-[180px] flex-col gap-2 overflow-y-auto">
                  {plan.teamMembers.map((member) => (
                    <li key={member.id}>
                      <label
                        className={cn(
                          'flex cursor-pointer items-center gap-3 rounded-[8px] border px-3 py-2.5 text-[13px]',
                          memberName === member.name
                            ? 'border-primary bg-[#eef2fd]'
                            : 'border-[#e2e2e2] bg-white hover:border-[#c7d4f7]'
                        )}
                      >
                        <input
                          type="radio"
                          name="objection-member"
                          value={member.name}
                          checked={memberName === member.name}
                          onChange={() => setMemberName(member.name)}
                          className="accent-primary"
                        />
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#e8edfc] text-[11px] font-semibold text-primary">
                          {member.initials}
                        </span>
                        <span className="min-w-0">
                          <span dir="auto" className="block truncate text-start font-medium text-neutral-900">
                            {member.name}
                          </span>
                          <span className="block text-[12px] text-neutral-500">
                            {t(`clientAudits.plan.roles.${member.role}`, member.role)}
                          </span>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-4">
              <label
                htmlFor="objection-reason"
                className="mb-1 block text-[13px] font-medium text-neutral-800"
              >
                {t('clientAudits.plan.dialog.reasonLabel')} <span className="text-red-600">*</span>
              </label>
              <textarea
                id="objection-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={3}
                placeholder={
                  objectionType === 'PLAN'
                    ? t('clientAudits.plan.dialog.planReasonPlaceholder')
                    : t('clientAudits.plan.dialog.reasonPlaceholder')
                }
                className="w-full rounded-[8px] border border-[#e2e2e2] bg-white p-3 text-[13px] text-neutral-900 focus:border-primary focus:outline-none"
              />
              {reason.trim().length > 0 && !reasonValid && (
                <p className="mt-1 text-[12px] text-red-600">
                  {t('clientAudits.plan.dialog.reasonTooShort', {
                    count: OBJECTION_REASON_MIN_LENGTH,
                  })}
                </p>
              )}
            </div>
          </>
        )}

        <div className="mt-5 flex justify-end gap-2.5 border-t border-[#eef0f4] pt-4">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-[8px] border border-[#e2e2e2] bg-white px-4 text-[13px] font-medium text-neutral-700 hover:bg-neutral-50"
          >
            {t('common.cancel', 'Cancel')}
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!canSubmit}
            className={cn(
              'h-10 rounded-[8px] px-5 text-[13px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50',
              mode === 'confirm'
                ? 'bg-primary hover:bg-[#0f2d8a] disabled:hover:bg-primary'
                : 'bg-[#b91c1c] hover:bg-[#991b1b] disabled:hover:bg-[#b91c1c]'
            )}
          >
            {mode === 'confirm'
              ? t('clientAudits.plan.dialog.confirmSubmit')
              : t('clientAudits.plan.dialog.objectionSubmit')}
          </button>
        </div>
      </div>
    </div>
  )
}
