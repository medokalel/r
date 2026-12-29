import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Checkbox } from '@/components/ui/Checkbox'
import { SelectField } from '@/components/ui/Select'
import type { AuditExecutionData, AuditPlan, TimeSpentEntry } from '@/lib/api/cabAuditPlanningApi'
import { Textarea } from '@/components/ui'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { getStepBlockers, hasDifferenceReason, timeDifference, timeEntryProblem } from '@/lib/api/auditExecutionGates'
import {
  ExecutionGateFooter,
  IsoDateField,
  formatIcascoDate,
} from '@/components/cab/auditPlanning/shared'
import { cn } from '@/lib/utils'

interface ExecutionTimeSpentStepProps {
  plan: AuditPlan
  execution: AuditExecutionData
  /** Days recorded so far: the hours of every entry over an eight-hour audit day. */
  daysSpent: number
  onChangeTime: (timeSpent: TimeSpentEntry[]) => void
  onDifferenceReason: (reason: string) => void
  onComplete: () => void
}

/**
 * Time spent, as its own step. It used to sit at the bottom of Conduct, where it was easy to leave
 * behind, and the closing meeting was the first screen to ask for it. The totals come first here:
 * recorded against planned, and per auditor, before the entries themselves.
 */
export function ExecutionTimeSpentStep({
  plan,
  execution,
  daysSpent,
  onChangeTime,
  onDifferenceReason,
  onComplete,
}: ExecutionTimeSpentStepProps) {
  const { t } = useTranslation()
  const blockers = getStepBlockers(execution, 4, plan.reviewedDurationDays)

  const [timeAuditor, setTimeAuditor] = useState(plan.leadAuditor)
  const [timeDate, setTimeDate] = useState(plan.proposedStartDate)
  const [timeHours, setTimeHours] = useState(8)
  const [timeActivity, setTimeActivity] = useState(() => t('execution.time.activityPlaceholder'))
  const [timeRemote, setTimeRemote] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [removing, setRemoving] = useState<TimeSpentEntry | null>(null)
  const [tried, setTried] = useState(false)

  const entry: TimeSpentEntry = { id: editingId ?? '', auditor: timeAuditor, date: timeDate, hours: timeHours, activity: timeActivity, remote: timeRemote }
  const problem = timeEntryProblem(execution.timeSpent, entry, plan.reviewedDurationDays)

  const startEditing = (row: TimeSpentEntry) => {
    setEditingId(row.id)
    setTimeAuditor(row.auditor)
    setTimeDate(row.date)
    setTimeHours(row.hours)
    setTimeActivity(row.activity)
    setTimeRemote(row.remote)
    setTried(false)
  }
  const stopEditing = () => {
    setEditingId(null)
    setTried(false)
  }
  const saveEntry = () => {
    setTried(true)
    if (problem) return
    onChangeTime(
      editingId
        ? execution.timeSpent.map((row) => (row.id === editingId ? entry : row))
        : [...execution.timeSpent, { ...entry, id: `ts-${Date.now()}` }],
    )
    stopEditing()
  }

  /** Hours per auditor, in the order the team is listed, plus anyone who recorded time but is not on it. */
  const perAuditor = useMemo(() => {
    const hours = new Map<string, number>()
    for (const entry of execution.timeSpent) {
      hours.set(entry.auditor, (hours.get(entry.auditor) ?? 0) + entry.hours)
    }
    for (const name of plan.auditTeam) if (!hours.has(name)) hours.set(name, 0)
    return [...hours.entries()].map(([name, total]) => ({
      name,
      hours: total,
      days: Number((total / 8).toFixed(2)),
    }))
  }, [execution.timeSpent, plan.auditTeam])

  const planned = plan.reviewedDurationDays
  const remaining = Number((planned - daysSpent).toFixed(2))
  const differs = timeDifference(execution, planned) !== 0
  // Below the plan the team may still be adding days, so the box only turns red once over it (or the reason is too short).
  const reasonMissing = differs && !hasDifferenceReason(execution) && (remaining < 0 || Boolean(execution.timeDifferenceReason))

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-[20px] font-bold text-neutral-900">{t('execution.steps.4')}</h2>
        <p className="mt-0.5 text-[13px] text-neutral-500">{t('execution.stepHints.timeSpent')}</p>
      </div>

      {/* Totals: recorded against planned, and per auditor */}
      <section className="space-y-4 rounded-[12px] border border-[#ececec] bg-white p-5 shadow-none">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-[10px] border border-[#ececec] bg-[#f9fafc] p-4">
            <p className="text-[12px] font-medium text-neutral-500">{t('execution.time.recordedLabel')}</p>
            <p className="mt-1 text-[24px] font-bold leading-none text-neutral-900">
              {daysSpent} <span className="text-[13px] font-medium text-neutral-500">{t('execution.time.daysUnit')}</span>
            </p>
            <p className="mt-1 text-[12px] text-neutral-500">
              {t('execution.time.hoursTotal', { hours: execution.timeSpent.reduce((sum, e) => sum + e.hours, 0) })}
            </p>
          </div>
          <div className="rounded-[10px] border border-[#ececec] bg-[#f9fafc] p-4">
            <p className="text-[12px] font-medium text-neutral-500">{t('execution.time.plannedLabel')}</p>
            <p className="mt-1 text-[24px] font-bold leading-none text-[#1236a3]">
              {planned} <span className="text-[13px] font-medium text-neutral-500">{t('execution.time.daysUnit')}</span>
            </p>
            <p className="mt-1 text-[12px] text-neutral-500">{t('execution.time.reviewedDuration')}</p>
          </div>
          <div
            className={cn(
              'rounded-[10px] border p-4',
              remaining < 0 ? 'border-[#fecaca] bg-[#fef2f2]' : 'border-[#ececec] bg-[#f9fafc]',
            )}
          >
            <p className="text-[12px] font-medium text-neutral-500">{t('execution.time.remainingLabel')}</p>
            <p
              className={cn(
                'mt-1 text-[24px] font-bold leading-none',
                remaining < 0 ? 'text-[#b91c1c]' : 'text-[#15803d]',
              )}
            >
              {remaining} <span className="text-[13px] font-medium text-neutral-500">{t('execution.time.daysUnit')}</span>
            </p>
            <p className="mt-1 text-[12px] text-neutral-500">
              {remaining < 0 ? t('execution.time.overHint') : t('execution.time.remainingHint')}
            </p>
          </div>
        </div>

        {differs && (
          <div className={cn('rounded-[10px] border p-4', reasonMissing ? 'border-[#fecaca] bg-[#fef2f2]' : 'border-[#ececec] bg-[#f9fafc]')}>
            <label htmlFor="time-difference-reason" className="text-[13px] font-semibold text-neutral-900">
              {t('execution.time.differenceLabel')} <span className="text-[#dc2626]">*</span>
            </label>
            <p id="time-difference-hint" className="mt-0.5 text-[12px] text-neutral-500">
              {t('execution.time.differenceHint', { recorded: daysSpent, planned })}
            </p>
            <Textarea
              id="time-difference-reason"
              rows={2}
              maxLength={500}
              className={cn('mt-2 min-h-[72px]', reasonMissing && 'border-[#dc2626] focus:border-[#dc2626]')}
              aria-required
              aria-invalid={reasonMissing}
              aria-describedby="time-difference-hint"
              placeholder={t('execution.time.differencePlaceholder')}
              value={execution.timeDifferenceReason ?? ''}
              onChange={(e) => onDifferenceReason(e.target.value)}
            />
            {reasonMissing && (
              <p role="alert" className="mt-1 text-[12px] font-medium text-[#b91c1c]">{t('execution.time.differenceRequired')}</p>
            )}
          </div>
        )}

        <div>
          <p className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-neutral-400">
            {t('execution.time.perAuditor')}
          </p>
          <div className="flex flex-wrap gap-2">
            {perAuditor.map((row) => (
              <span
                key={row.name}
                className={cn(
                  'inline-flex items-center gap-2 rounded-[6px] px-2.5 py-1 text-[12px]',
                  row.hours > 0 ? 'bg-[#e8edfc] text-[#1236a3]' : 'bg-[#f1f5f9] text-[#475569]',
                )}
              >
                <span className="font-medium">{row.name}</span>
                <span className="font-bold">{row.days}</span>
                <span className="text-[11px] opacity-70">{t('execution.time.daysUnit')}</span>
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Entries */}
      <section className="space-y-4 rounded-[12px] border border-[#ececec] bg-white p-5 shadow-none">
        <div>
          <h3 className="text-[15px] font-bold text-neutral-900">{t('execution.time.title')}</h3>
          <p className="mt-0.5 text-[12px] text-neutral-500">{t('execution.time.description')}</p>
        </div>

        {execution.timeSpent.length === 0 ? (
          <div className="rounded-[8px] border border-dashed border-[#e2e2e2] bg-[#f9fafc] py-4 text-center text-[13px] text-neutral-400">
            {t('execution.time.notStarted')}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-[8px] border border-[#ececec]">
            <table className="w-full border-collapse text-start text-[14px]">
              <thead>
                <tr className="bg-[#1236a3] text-white">
                  <th className="px-4 py-3.5 text-start text-[13px] font-medium">{t('execution.time.auditor')}</th>
                  <th className="px-4 py-3.5 text-start text-[13px] font-medium">{t('execution.time.date')}</th>
                  <th className="px-4 py-3.5 text-start text-[13px] font-medium">{t('execution.time.hoursLabel')}</th>
                  <th className="px-4 py-3.5 text-start text-[13px] font-medium">{t('execution.time.activity')}</th>
                  <th className="px-4 py-3.5 text-start text-[13px] font-medium">{t('execution.time.mode')}</th>
                  <th className="px-4 py-3.5 text-end text-[13px] font-medium">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0f0f0]">
                {execution.timeSpent.map((entry, idx) => (
                  <tr
                    key={entry.id}
                    className={cn(
                      'transition-colors hover:bg-[#e8edfc]/40',
                      idx % 2 === 1 ? 'bg-[#f9fafc]' : 'bg-white',
                    )}
                  >
                    <td className="px-4 py-3.5 text-start text-[14px] font-medium text-neutral-900">
                      {entry.auditor}
                    </td>
                    <td className="px-4 py-3.5 text-start text-[13px] text-neutral-600" dir="ltr">
                      {formatIcascoDate(entry.date)}
                    </td>
                    <td className="px-4 py-3.5 text-start text-[13px] font-semibold text-primary">
                      {entry.hours} h
                    </td>
                    <td className="px-4 py-3.5 text-start text-[14px] text-neutral-800">
                      {entry.activity}
                    </td>
                    <td className="px-4 py-3.5 text-start">
                      <span
                        className={cn(
                          'inline-flex items-center justify-center rounded-[4px] px-2.5 py-0.5 text-[12px] font-medium',
                          entry.remote
                            ? 'bg-[#e8edfc] text-primary'
                            : 'bg-[#ecfdf5] text-[#16a34a]',
                        )}
                      >
                        {t(entry.remote ? 'execution.time.remote' : 'execution.time.onSite')}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-end text-[13px] font-semibold">
                      <button type="button" onClick={() => startEditing(entry)} className="text-primary hover:underline disabled:opacity-40">
                        {t('common.edit')}
                      </button>
                      <button type="button" onClick={() => setRemoving(entry)} className="ms-4 text-[#b91c1c] hover:underline disabled:opacity-40">
                        {t('common.delete')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault()
            saveEntry()
          }}
          className="grid grid-cols-1 gap-3 border-t border-[#f0f0f0] pt-4 sm:grid-cols-12 sm:items-end"
        >
          <div className="sm:col-span-3">
            <label className="mb-1 block text-[12px] font-medium text-neutral-700">{t('execution.time.auditor')}</label>
            <SelectField
              value={timeAuditor}
              onChange={setTimeAuditor}
              options={plan.auditTeam}
              className="h-10"
            />
          </div>

          <div className="sm:col-span-3">
            <label className="mb-1 block text-[12px] font-medium text-neutral-700">{t('execution.time.date')}</label>
            <IsoDateField value={timeDate} onChange={setTimeDate} className="[&_button]:h-10" />
          </div>

          <div className="sm:col-span-1">
            <label className="mb-1 block text-[12px] font-medium text-neutral-700">{t('execution.time.hoursLabel')}</label>
            <input
              type="number"
              step="0.5"
              min="0.5"
              max="8"
              aria-invalid={tried && Boolean(problem)}
              aria-describedby="time-entry-problem"
              value={timeHours}
              onChange={(e) => setTimeHours(parseFloat(e.target.value) || 0)}
              className="h-10 w-full rounded-[8px] border border-[#e2e2e2] px-2.5 text-[13px]"
            />
          </div>

          <div className="sm:col-span-3">
            <label className="mb-1 block text-[12px] font-medium text-neutral-700">{t('execution.time.activity')}</label>
            <input
              type="text"
              value={timeActivity}
              onChange={(e) => setTimeActivity(e.target.value)}
              className="h-10 w-full rounded-[8px] border border-[#e2e2e2] px-3 text-[13px]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
            <label className="flex cursor-pointer items-center gap-2 text-[12px] font-medium text-neutral-700">
              <Checkbox checked={timeRemote} onChange={() => setTimeRemote((prev) => !prev)} />
              <span>{t('execution.time.remoteLabel')}</span>
            </label>
            <button
              type="submit"
              className="h-10 whitespace-nowrap rounded-[8px] bg-[#1236a3] px-3.5 text-[13px] font-semibold text-white hover:bg-[#0e2a80]"
            >
              {t(editingId ? 'common.save' : 'execution.time.add')}
            </button>
            {editingId && (
              <button type="button" onClick={stopEditing} className="h-10 rounded-[8px] border border-[#e2e2e2] bg-white px-3.5 text-[13px] font-semibold text-neutral-700 hover:bg-neutral-50">
                {t('common.cancel')}
              </button>
            )}
          </div>
          <p id="time-entry-problem" role={tried && problem ? 'alert' : undefined} className={cn('text-[12px] sm:col-span-12', tried && problem ? 'font-medium text-[#b91c1c]' : 'text-neutral-500')}>
            {tried && problem ? t(`execution.time.problem.${problem}`, { name: timeAuditor, planned, hours: planned * 8 }) : t('execution.time.limits', { planned, hours: planned * 8 })}
          </p>
        </form>
        <ConfirmDialog
          open={Boolean(removing)}
          destructive
          title={t('execution.time.deleteTitle')}
          description={removing ? `${removing.auditor} · ${formatIcascoDate(removing.date)} · ${removing.hours} h` : ''}
          confirmLabel={t('common.delete')}
          onConfirm={() => {
            onChangeTime(execution.timeSpent.filter((row) => row.id !== removing?.id))
            if (removing?.id === editingId) stopEditing()
            setRemoving(null)
          }}
          onClose={() => setRemoving(null)}
        />
      </section>

      <ExecutionGateFooter
        blockers={blockers}
        completeLabel={t('execution.complete', { step: t('execution.steps.4') })}
        onComplete={onComplete}
      />
    </div>
  )
}
