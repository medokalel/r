import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { valueLabel } from '@/components/cab/auditPlanning/displayValue'
import type {
  AuditExecutionData,
  ChecklistItem,
  ChecklistResultValue,
} from '@/lib/api/cabAuditPlanningApi'
import {
  getStepBlockers,
  isAuditedResultValue,
  isNonconformingResult,
  lacksEvidence,
} from '@/lib/api/auditExecutionGates'
import {
  ExecutionGateFooter,
  IcascoFileDropzone,
} from '@/components/cab/auditPlanning/shared'
import { RESULT_LABEL_KEYS } from '@/components/cab/auditPlanning/ExecutionMeetingReportSteps'
import { UploadErrorBanner, UploadingStatus } from '@/components/ui/UploadFeedback'
import { useUploadRejectionMessage, useUploadState } from '@/hooks/useUploadState'
import { uploadOnboardingAsset } from '@/lib/api/uploadsApi'
import { getUserErrorMessage } from '@/lib/errorMessages'
import { fileUploadLimits, fileUploadRejection } from '@/lib/fileUpload'
import { resolvePublicAssetUrl } from '@/lib/publicAssetUrl'
import { cn } from '@/lib/utils'

const PHOTO_LIMITS = fileUploadLimits('.png,.jpg,.jpeg,.webp', 10, ['image/png', 'image/jpeg', 'image/webp'])

const RESULT_OPTIONS: ChecklistResultValue[] = [
  'Conforming',
  'Observation',
  'OFI',
  'Minor NC',
  'Major NC',
  'Not audited',
  'N/A',
]

export function isNonconforming(result: ChecklistResultValue) {
  return isNonconformingResult(result)
}

export function isAuditedResult(result: ChecklistResultValue) {
  return isAuditedResultValue(result)
}

interface ExecutionConductStepProps {
  execution: AuditExecutionData
  totalItems: number
  auditedItems: number
  nonconformingItems: number
  onUpdateItem: (sectionId: string, itemId: string, patch: Partial<ChecklistItem>) => void
  onMarkAllConforming: (sectionId: string) => void
  /** Opens the Add finding form bound to this audit and checklist item. */
  onRaiseFinding: (sectionId: string, itemId: string) => void
  onComplete: () => void
}

export function ExecutionConductStep({
  execution,
  totalItems,
  auditedItems,
  nonconformingItems,
  onUpdateItem,
  onMarkAllConforming,
  onRaiseFinding,
  onComplete,
}: ExecutionConductStepProps) {
  const { t } = useTranslation()
  const blockers = getStepBlockers(execution, 3)
  const photoUpload = useUploadState()
  const rejectionMessage = useUploadRejectionMessage()

  const uploadPhoto = (sectionId: string, itemId: string, file: File) => {
    photoUpload.dismissError(itemId)
    const rejection = fileUploadRejection(file, PHOTO_LIMITS)
    if (rejection) {
      photoUpload.setError(itemId, rejectionMessage(rejection, file, PHOTO_LIMITS))
      return
    }
    void photoUpload.run(itemId, async () => {
      try {
        const { filePath } = await uploadOnboardingAsset(file)
        onUpdateItem(sectionId, itemId, { photoName: file.name, photoPath: filePath })
      } catch (error) {
        photoUpload.setError(itemId, getUserErrorMessage(error, t))
      }
    })
  }
  const [activeChecklistId, setActiveChecklistId] = useState(
    execution.checklists[0]?.id || 'chk-stage1-readiness',
  )
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<'all' | 'unaudited' | 'nonconforming'>('all')
  const [expandedGuidance, setExpandedGuidance] = useState<Record<string, boolean>>({ 's1-1': true })

  const activeSection = useMemo(
    () => execution.checklists.find((c) => c.id === activeChecklistId) || execution.checklists[0] || null,
    [execution.checklists, activeChecklistId],
  )

  const openCount = activeSection
    ? activeSection.items.filter((i) => !isAuditedResult(i.result) || lacksEvidence(i)).length
    : 0

  const filteredItems = useMemo(() => {
    if (!activeSection) return []
    const q = search.trim().toLowerCase()
    return activeSection.items.filter((item) => {
      if (filter === 'unaudited' && isAuditedResult(item.result)) return false
      if (filter === 'nonconforming' && !isNonconforming(item.result)) return false
      if (!q) return true
      return (
        item.clauseRef.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      )
    })
  }, [activeSection, search, filter])

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-[20px] font-bold text-neutral-900">{t('execution.steps.3')}</h2>
        <p className="mt-0.5 text-[13px] text-neutral-500">{t('execution.stepHints.conduct')}</p>
      </div>

      {/* Progress Card */}
      <section className="space-y-2.5 rounded-[12px] border border-[#ececec] bg-white p-5 shadow-none">
        <h3 className="text-[15px] font-bold text-neutral-900">{t('execution.conduct.progressTitle')}</h3>
        <div className="flex items-center justify-between text-[13px]">
          <span className="text-neutral-600">
            {t('execution.conduct.answered', { answered: auditedItems, total: totalItems })}
          </span>
          <span className="font-semibold text-neutral-700">
            {t('execution.conduct.ncCount', { count: nonconformingItems })}
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-100">
          <div
            className="h-full rounded-full bg-[#1236a3] transition-all"
            style={{ width: `${totalItems ? (auditedItems / totalItems) * 100 : 0}%` }}
          />
        </div>
      </section>

      {/* Live Checklists Card */}
      <section className="space-y-4 rounded-[12px] border border-[#ececec] bg-white p-5 shadow-none">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-[15px] font-bold text-neutral-900">{t('execution.conduct.checklistsTitle')}</h3>
            <p className="mt-0.5 text-[12px] text-neutral-500">{t('execution.conduct.checklistsDescription')}</p>
          </div>
          <span className="rounded-[6px] border border-[#bbf7d0] bg-[#f0fdf4] px-3 py-1 text-[11px] font-semibold text-[#15803d]">
            {t('execution.conduct.libraryBadge')}
          </span>
        </div>

        {/* Checklist Section Tabs */}
        <div className="flex gap-2 overflow-x-auto border-b border-[#ececec] pb-2">
          {execution.checklists.map((sec) => {
            const secAudited = sec.items.filter((i) => isAuditedResult(i.result)).length
            const isActive = activeSection?.id === sec.id
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveChecklistId(sec.id)}
                className={cn(
                  'shrink-0 rounded-[8px] border px-3.5 py-2 text-[12px] font-semibold transition',
                  isActive
                    ? 'border-[#dce4f5] bg-[#f8faff] text-[#1236a3]'
                    : 'border-transparent text-neutral-500 hover:bg-neutral-50 hover:text-neutral-900',
                )}
              >
                {valueLabel(t, sec.title)} ({secAudited}/{sec.items.length})
              </button>
            )
          })}
        </div>

        {activeSection && (
          <>
            <p className="text-[12px] text-neutral-500">
              {t('execution.conduct.assignedTo', { name: activeSection.assignedAuditor })}
            </p>

            {/* Search & Filter Pills */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('execution.conduct.search')}
                  className="h-10 w-60 rounded-[8px] border border-[#e2e2e2] bg-white px-3 text-[13px] text-neutral-800 focus:border-[#1236a3] focus:outline-none"
                />

                {[
                  { key: 'all', label: t('execution.conduct.filters.all') },
                  { key: 'unaudited', label: t('execution.conduct.filters.open') },
                  { key: 'nonconforming', label: t('execution.conduct.filters.nonconforming') },
                ].map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setFilter(f.key as typeof filter)}
                    className={cn(
                      'h-10 rounded-[8px] border px-3.5 text-[13px] font-medium transition',
                      filter === f.key
                        ? 'border-[#1236a3] bg-[#eef2ff] font-semibold text-[#1236a3]'
                        : 'border-[#e2e2e2] bg-white text-neutral-700 hover:bg-neutral-50',
                    )}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => onMarkAllConforming(activeSection.id)}
                disabled={openCount === 0}
                className="inline-flex h-10 items-center gap-1.5 rounded-[8px] bg-[#16a34a] px-4 text-[13px] font-semibold text-white transition hover:bg-[#15803d] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {t('execution.conduct.markAllConforming', { count: openCount })}
              </button>
            </div>

            {/* Checklist Items */}
            <div className="space-y-4 pt-2">
              {filteredItems.map((item) => {
                const showGuidance = Boolean(expandedGuidance[item.id])
                return (
                  <div
                    key={item.id}
                    className="space-y-4 rounded-[10px] border border-[#e2e8f5] bg-white p-5"
                  >
                    <div>
                      <span className="inline-block rounded-[4px] bg-[#eef2ff] px-2.5 py-0.5 text-[11px] font-bold text-[#1236a3]">
                        {valueLabel(t, item.clauseRef)}
                      </span>
                      <h4 className="mt-1.5 text-[15px] font-bold text-neutral-900">
                        {valueLabel(t, item.title)}
                        {item.mandatory && <span className="ms-1 text-error-500">*</span>}
                      </h4>
                      <p className="mt-1 text-[13px] text-neutral-600">{valueLabel(t, item.description)}</p>
                    </div>

                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedGuidance((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                        }
                        className="text-[12px] font-semibold text-[#1236a3] hover:underline"
                      >
                        {t(showGuidance ? 'execution.conduct.hideGuidance' : 'execution.conduct.showGuidance')}
                      </button>

                      {showGuidance && (
                        <div className="mt-2 space-y-2 rounded-[8px] border border-[#e8edfc] bg-[#f8faff] p-3.5 text-[12px]">
                          <p className="text-neutral-700">
                            <strong className="text-neutral-900">{t('execution.conduct.guidance')}:</strong>{' '}
                            {valueLabel(t, item.whatToLookFor)}
                          </p>
                          <div>
                            <p className="font-semibold text-neutral-900">{t('execution.conduct.evidencePrompts')}</p>
                            <ul className="mt-1 list-disc space-y-0.5 ps-5 text-neutral-600">
                              {item.evidenceToAskFor.map((ev) => (
                                <li key={ev}>{valueLabel(t, ev)}</li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      )}
                    </div>

                    <div>
                      <span className="mb-1.5 block text-[12px] font-semibold text-neutral-700">
                        {t('execution.conduct.result')}
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {RESULT_OPTIONS.map((resOpt) => {
                          const selected = item.result === resOpt
                          return (
                            <button
                              key={resOpt}
                              type="button"
                              onClick={() => onUpdateItem(activeSection.id, item.id, { result: resOpt })}
                              className={cn(
                                'rounded-[8px] border px-3 py-1.5 text-[12px] font-semibold transition',
                                selected
                                  ? resOpt === 'Conforming'
                                    ? 'border-[#16a34a] bg-[#dcfce7] text-[#15803d]'
                                    : isNonconforming(resOpt)
                                      ? 'border-[#dc2626] bg-[#fee2e2] text-[#b91c1c]'
                                      : 'border-[#1236a3] bg-[#eef2ff] text-[#1236a3]'
                                  : 'border-[#e2e2e2] bg-white text-neutral-700 hover:bg-neutral-50',
                              )}
                            >
                              {t(`execution.results.${RESULT_LABEL_KEYS[resOpt]}`)}
                            </button>
                          )
                        })}
                      </div>
                      {lacksEvidence(item) && (
                        <p className="mt-2 text-[12px] font-medium text-[#b45309]">{t('execution.conduct.evidenceRequired')}</p>
                      )}
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label className="mb-1 block text-[12px] font-medium text-neutral-700">
                          {t('execution.conduct.notes')}
                        </label>
                        <textarea
                          value={item.evidenceNotes}
                          onChange={(e) =>
                            onUpdateItem(activeSection.id, item.id, { evidenceNotes: e.target.value })
                          }
                          placeholder={t('execution.conduct.notesPlaceholder')}
                          rows={2}
                          className="w-full rounded-[8px] border border-[#e2e2e2] bg-white p-2.5 text-[13px] text-neutral-900 placeholder:text-neutral-400 focus:border-[#1236a3] focus:outline-none"
                        />
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-[12px] font-medium text-neutral-700">
                            {t('execution.conduct.documentsSampled')}
                          </label>
                          <input
                            type="text"
                            value={item.documentsSampled}
                            onChange={(e) =>
                              onUpdateItem(activeSection.id, item.id, {
                                documentsSampled: e.target.value,
                              })
                            }
                            placeholder={t('execution.conduct.listPlaceholder')}
                            className="h-10 w-full rounded-[8px] border border-[#e2e2e2] bg-white px-3 text-[13px] text-neutral-900 placeholder:text-neutral-400 focus:border-[#1236a3] focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-[12px] font-medium text-neutral-700">
                            {t('execution.conduct.interviewees')}
                          </label>
                          <input
                            type="text"
                            value={item.peopleInterviewed}
                            onChange={(e) =>
                              onUpdateItem(activeSection.id, item.id, {
                                peopleInterviewed: e.target.value,
                              })
                            }
                            placeholder={t('execution.conduct.listPlaceholder')}
                            className="h-10 w-full rounded-[8px] border border-[#e2e2e2] bg-white px-3 text-[13px] text-neutral-900 placeholder:text-neutral-400 focus:border-[#1236a3] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="pt-1">
                        <label className="mb-1.5 block text-[12px] font-medium text-neutral-700">
                          {t('execution.conduct.addPhoto')}
                        </label>
                        <IcascoFileDropzone
                          compact
                          fileName={item.photoName}
                          onSelectFile={(file) => uploadPhoto(activeSection.id, item.id, file)}
                          onClear={() =>
                            onUpdateItem(activeSection.id, item.id, { photoName: undefined, photoPath: undefined })
                          }
                          hint={t('execution.dropzone.hintPhoto')}
                        />
                        {photoUpload.isUploading(item.id) && <UploadingStatus />}
                        <UploadErrorBanner
                          message={photoUpload.errors[item.id]}
                          onDismiss={() => photoUpload.dismissError(item.id)}
                          className="mt-2"
                        />
                        {item.photoPath ? (
                          <a
                            href={resolvePublicAssetUrl(item.photoPath)}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={t('execution.conduct.viewPhoto')}
                            className="mt-2 inline-block"
                          >
                            <img
                              src={resolvePublicAssetUrl(item.photoPath)}
                              alt={item.photoName ?? ''}
                              loading="lazy"
                              className="max-h-32 rounded-[8px] border border-[#ececec]"
                            />
                          </a>
                        ) : (
                          item.photoName && (
                            <p className="mt-2 text-[12px] font-medium text-[#b45309]">{t('execution.conduct.photoNotStored')}</p>
                          )
                        )}
                      </div>

                      {/* Raise finding: bound to this audit and checklist item */}
                      {isNonconforming(item.result) && (
                        <div className="border-t border-[#f0f0f0] pt-3">
                          {item.findingCode ? (
                            <span className="inline-flex items-center gap-1 rounded-[6px] border border-[#fecaca] bg-[#fef2f2] px-2.5 py-1 text-[12px] font-semibold text-[#b91c1c]">
                              {t('execution.conduct.finding', { code: item.findingCode })}
                            </span>
                          ) : (
                            <button
                              type="button"
                              data-testid="raise-finding"
                              onClick={() => onRaiseFinding(activeSection.id, item.id)}
                              className="h-9 rounded-[8px] border border-[#fecaca] bg-white px-4 text-[12px] font-semibold text-[#b91c1c] transition hover:bg-[#fef2f2]"
                            >
                              {t('execution.conduct.raiseFinding', 'Raise finding')}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}

              {filteredItems.length === 0 && (
                <div className="rounded-[10px] border border-dashed border-[#e2e2e2] py-8 text-center text-[13px] text-neutral-500">
                  {t('execution.conduct.noMatch')}
                </div>
              )}
            </div>
          </>
        )}
      </section>

      {/* To complete this step */}
      <ExecutionGateFooter
        blockers={blockers}
        completeLabel={t('execution.complete', { step: t('execution.steps.3') })}
        onComplete={onComplete}
      />
    </div>
  )
}
