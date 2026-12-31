import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMay } from '@/lib/subscription/store'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { CabLayout } from '@/components/layout/CabLayout'
import { CabHeader } from '@/components/dashboard/cab/CabHeader'
import { CabTourStep } from '@/components/dashboard/cab/CabDashboardTourStep'
import { useNonconformityResponseTourSteps } from '@/config/nonconformityResponseTourSteps'
import { NonconformityStatusBadge } from '@/components/dashboard/cab/NonconformityStatusBadge'
import { NcRuleError, NC_EVIDENCE_MAX_BYTES, todayIso } from '@/lib/api/nonconformityRegister'
import { EvidenceUploadField } from '@/components/dashboard/cab/EvidenceUploadField'
import { Button } from '@/components/ui/Button'
import { SelectField } from '@/components/ui/Select'
import { Textarea } from '@/components/ui/TextField'
import { DatePicker, formatDisplayDate } from '@/components/ui/DatePicker'
import { FormLabel } from '@/components/ui/FormField'
import { ErrorState } from '@/components/ui/ErrorState'
import {
  AppIcon,
  ArrowRightIcon,
  ExternalLinkIcon,
  HistoryIcon,
  InfoIcon,
  LinkIcon,
  MoreIcon,
  RefreshIcon,
  SuccessCircleIcon,
} from '@/components/icons'
import {
  EFFECTIVENESS_RESULTS,
  EVIDENCE_ACCEPT,
  RESPONSE_TABS,
  RESPONSE_TEXT_LIMIT,
  closeAfterVerification,
  getNonconformityResponse,
  isResponseComplete,
  requestRevision,
  saveResponseDraft,
  saveResponseEvidence,
  submitResponse,
  type EffectivenessResult,
  type EvidenceFile,
  type NonconformityResponse,
  type ResponseDraftInput,
  type ResponseTab,
} from '@/lib/api/cabNonconformityResponseApi'
import type { NonconformityStatus } from '@/lib/api/cabNonconformitiesApi'
import { ROUTES } from '@/lib/routes'
import { toast } from '@/lib/toast'
import { keepMine } from '@/lib/keepMine'
import { useLive } from '@/lib/live'
import { hydrateAuditStore } from '@/lib/api/auditStore'
import { cn } from '@/lib/utils'

const cardClassName = 'rounded-[16px] border border-[#ececec] bg-white'

function Chevron() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      className="shrink-0 text-neutral-400 rtl-flip"
      aria-hidden
    >
      <path d="M9 18L15 12L9 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function RailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1.5">
      <span className="text-[13px] text-neutral-500">{label}</span>
      <span className="text-end text-[13px] font-medium text-neutral-900">{value || '—'}</span>
    </div>
  )
}

/** Textarea + live counter, shared by the three narrative fields and the reviewer comment. */
function CountedTextarea({
  id,
  label,
  required,
  value,
  placeholder,
  disabled,
  error,
  onChange,
}: {
  id: string
  label: string
  required?: boolean
  value: string
  placeholder?: string
  disabled?: boolean
  error?: string
  onChange: (value: string) => void
}) {
  return (
    <div className="space-y-2">
      <FormLabel htmlFor={id} required={required}>
        {label}
      </FormLabel>
      <div className="relative">
        <Textarea
          id={id}
          value={value}
          placeholder={placeholder}
          disabled={disabled}
          maxLength={RESPONSE_TEXT_LIMIT}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={Boolean(error)}
          className={cn('min-h-[92px] pb-8', error && 'border-error-500 focus:border-error-500 focus:ring-error-500')}
        />
        <span className="pointer-events-none absolute bottom-2.5 end-3 text-[12px] text-neutral-400" dir="ltr">
          {value.length}/{RESPONSE_TEXT_LIMIT}
        </span>
      </div>
      {error && <p className="text-small-light text-error-500">{error}</p>}
    </div>
  )
}

/** The fields the page edits, as the server has them. */
const draftOf = (data: NonconformityResponse): ResponseDraftInput => ({
  correction: data.correction,
  rootCause: data.rootCause,
  correctiveAction: data.correctiveAction,
  responsiblePerson: data.responsiblePerson,
  targetDate: data.targetDate,
  effectivenessReviewDate: data.effectivenessReviewDate,
  effectivenessResult: data.effectivenessResult,
  reviewerComments: data.reviewerComments,
})

export function CabNonconformityResponsePage() {
  const { ncId } = useParams<{ ncId: string }>()
  const navigate = useNavigate()
  const { t } = useTranslation()
  const tourSteps = useNonconformityResponseTourSteps()

  const [response, setResponse] = useState<NonconformityResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)

  const [tab, setTab] = useState<ResponseTab>('corrective_action')
  const [detailsOpen, setDetailsOpen] = useState(true)
  const [menuOpen, setMenuOpen] = useState(false)

  const [draft, setDraft] = useState<ResponseDraftInput | null>(null)
  const [evidence, setEvidence] = useState<EvidenceFile[]>([])
  const [status, setStatus] = useState<NonconformityStatus>('open')
  const [lastSaved, setLastSaved] = useState<{ at: string; by: string } | null>(null)

  const [pendingAction, setPendingAction] = useState<string | null>(null)
  const [showErrors, setShowErrors] = useState(false)
  const [notice, setNotice] = useState<string[]>([])

  const objectUrlsRef = useRef<string[]>([])

  useEffect(() => {
    if (!ncId) return
    let cancelled = false

    getNonconformityResponse(ncId)
      .then((data) => {
        if (cancelled) return
        if (!data) {
          setLoadFailed(true)
          return
        }
        setLoadFailed(false)
        setResponse(data)
        setEvidence(data.evidence)
        setStatus(data.nonconformity.status)
        setLastSaved(
          data.lastSavedAt && data.lastSavedBy ? { at: data.lastSavedAt, by: data.lastSavedBy } : null,
        )
        setDraft(draftOf(data))
      })
      .catch((error) => {
        console.error('Failed to load nonconformity response:', error)
        if (!cancelled) setLoadFailed(true)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [ncId])

  // What the client or a colleague saves shows at once; what is being typed here stays.
  useLive(async () => {
    if (!ncId || !response || pendingAction) return
    await hydrateAuditStore(true)
    const data = await getNonconformityResponse(ncId)
    if (!data) return
    setResponse(data)
    setEvidence(data.evidence)
    setStatus(data.nonconformity.status)
    setLastSaved(data.lastSavedAt && data.lastSavedBy ? { at: data.lastSavedAt, by: data.lastSavedBy } : null)
    setDraft((mine) => mine && keepMine(draftOf(response), mine, draftOf(data)))
  })

  // Revoke preview URLs created for locally-added evidence on unmount.
  useEffect(
    () => () => {
      objectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url))
      objectUrlsRef.current = []
    },
    [],
  )

  const patch = useCallback((changes: Partial<ResponseDraftInput>) => {
    setDraft((previous) => (previous ? { ...previous, ...changes } : previous))
  }, [])

  const complete = useMemo(
    () => (draft ? isResponseComplete(draft, evidence) : false),
    [draft, evidence],
  )

  const mayHandle = useMay()('closeNonconformity')
  const readOnly = status === 'closed' || !mayHandle
  // Once the client has written them, or they were sent, the answers are verified here, not changed.
  const responseLocked = readOnly || status === 'submitted' || Boolean(response?.clientResponded)
  const busy = pendingAction !== null

  const fieldError = (value: string) =>
    showErrors && !value.trim() ? t('cab.nonconformityResponse.errors.required') : undefined

  const runAction = async (
    key: string,
    action: () => Promise<{ savedAt: string; savedBy: string; status: NonconformityStatus }>,
  ) => {
    setPendingAction(key)
    try {
      const result = await action()
      setLastSaved({ at: result.savedAt, by: result.savedBy })
      setStatus(result.status)
      setNotice([])
    } catch (error) {
      console.error(`Nonconformity response action "${key}" failed:`, error)
      setNotice(noticeCodes(error))
    } finally {
      setPendingAction(null)
    }
  }

  const noticeCodes = (error: unknown): string[] =>
    error instanceof NcRuleError ? error.blockers : error instanceof Error && error.message === 'NC_STORAGE_FULL' ? ['storageFull'] : ['failed']

  const handleSaveDraft = () => {
    if (!ncId || !draft) return
    void runAction('save', () => saveResponseDraft(ncId, draft))
  }

  const handleSubmit = () => {
    if (!ncId || !draft) return
    if (!complete) {
      setShowErrors(true)
      toast.error(t(evidence.length ? 'cab.nonconformityResponse.errors.required' : 'cab.nonconformityResponse.errors.evidenceRequired'))
      return
    }
    setShowErrors(false)
    void runAction('submit', () => submitResponse(ncId, draft))
  }

  const handleRequestRevision = () => {
    if (!ncId || !draft) return
    void runAction('revision', () => requestRevision(ncId, draft.reviewerComments))
  }

  const handleClose = () => {
    if (!ncId || !draft) return
    void runAction('close', () => closeAfterVerification(ncId, draft.reviewerComments, draft.effectivenessResult))
  }

  const readAsDataUrl = (file: File) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(file)
    })

  // Evidence is kept with the nonconformity so it survives a reload. A file the browser cannot keep is refused out loud.
  const persistEvidence = async (next: EvidenceFile[]) => {
    if (!ncId) return
    try {
      await saveResponseEvidence(ncId, next)
      setEvidence(next)
      setNotice([])
    } catch (error) {
      console.error('Failed to save evidence:', error)
      setNotice(noticeCodes(error))
    }
  }

  const handleAddEvidence = async (files: File[]) => {
    const accepted = files.filter((file) => file.size <= NC_EVIDENCE_MAX_BYTES)
    if (accepted.length < files.length) setNotice(['evidenceTooLarge'])
    if (accepted.length === 0) return
    try {
      const next = [...evidence]
      for (const file of accepted) {
        const existing = next.filter((item) => item.name === file.name).length
        next.push({
          id: `ev-${Date.now()}-${next.length}`,
          name: file.name,
          version: existing + 1,
          uploadedAt: formatDisplayDate(new Date()),
          sizeLabel: `${Math.max(1, Math.round(file.size / 1024))} KB`,
          url: await readAsDataUrl(file),
        })
      }
      await persistEvidence(next)
      if (accepted.length < files.length) setNotice(['evidenceTooLarge'])
    } catch (error) {
      console.error('Failed to read evidence:', error)
      setNotice(['failed'])
    }
  }

  const handleDeleteEvidence = (id: string) => {
    void persistEvidence(evidence.filter((item) => item.id !== id))
  }

  const statusLabel = (value: NonconformityStatus) => t(`cab.nonconformities.status.${value}`)

  // Local dates both ways: toISOString() would shift the day in time zones ahead of UTC.
  const parseDate = (value: string) => (value ? new Date(`${value}T00:00:00`) : undefined)
  const toIso = (date: Date) => todayIso(date)

  if (loading) {
    return (
      <CabLayout>
        <CabHeader title={t('cab.nonconformityResponse.title')} notificationCount={3} />
        <main className="flex flex-1 items-center justify-center p-6">
          <p className="text-[15px] text-neutral-500">{t('common.loading')}</p>
        </main>
      </CabLayout>
    )
  }

  if (loadFailed || !response || !draft) {
    return (
      <CabLayout>
        <CabHeader title={t('cab.nonconformityResponse.title')} notificationCount={3} />
        <main className="flex flex-1 items-center justify-center p-6">
          <ErrorState
            title={t('cab.nonconformityResponse.notFound')}
            description={t('cab.nonconformityResponse.notFoundHint')}
            retryLabel={t('cab.nonconformityResponse.backToRegister')}
            onRetry={() => navigate(ROUTES.cabNonconformities)}
          />
        </main>
      </CabLayout>
    )
  }

  const { nonconformity } = response

  return (
    <CabLayout tourId="cab-nonconformity-response" tourSteps={tourSteps}>
      <CabHeader title={t('cab.nonconformityResponse.title')} notificationCount={3} />

      <main className="flex flex-1 overflow-auto">
        <div className="grid min-w-0 flex-1 grid-cols-1 items-start gap-5 p-6 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="flex min-w-0 flex-col gap-5">
            <nav className="flex min-w-0 flex-wrap items-center gap-2 text-[13px]" aria-label={t('common.breadcrumb', 'Breadcrumb')}>
              <Link to={ROUTES.cabNonconformities} className="font-light text-neutral-400 hover:text-primary">
                {t('cab.nonconformities.title')}
              </Link>
              <Chevron />
              <Link to={ROUTES.cabNonconformities} className="font-light text-neutral-400 hover:text-primary">
                {nonconformity.ncId}
              </Link>
              <Chevron />
              <span className="font-medium text-neutral-700">{t('cab.nonconformityResponse.title')}</span>
            </nav>

            {/* Page header */}
            <CabTourStep steps={tourSteps} stepId="nc-response-header">
              <div className="flex flex-col items-start justify-between gap-4 lg:flex-row lg:items-start">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-3">
                    <h1 className="text-[28px] font-bold leading-tight text-neutral-900" dir="ltr">
                      {nonconformity.ncId}
                    </h1>
                    <NonconformityStatusBadge status={status} label={statusLabel(status)} />
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] text-neutral-600">
                    <span className="font-medium text-neutral-900">{nonconformity.clientName}</span>
                    <span className="text-neutral-200">|</span>
                    <span>
                      {t('cab.nonconformities.table.client')}:{' '}
                      <Link
                        to={`/cab/clients/${nonconformity.clientId}`}
                        className="text-primary hover:underline"
                        dir="ltr"
                      >
                        {nonconformity.clientId}
                      </Link>
                    </span>
                    <span className="text-neutral-200">|</span>
                    <span>{nonconformity.country}</span>
                    <span className="text-neutral-200">|</span>
                    <span dir="ltr">
                      {t('cab.nonconformityResponse.fields.application')}: {response.applicationId}
                    </span>
                  </div>
                </div>

                <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto">
                  <Button
                    variant="outline"
                    icon={<AppIcon icon={ExternalLinkIcon} size={18} />}
                    iconPosition="end"
                    onClick={() => navigate(ROUTES.cabApplicationRegister)}
                    className="h-11 flex-1 text-[14px] sm:flex-none"
                  >
                    {t('cab.nonconformityResponse.viewApplication')}
                  </Button>
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() => setMenuOpen((open) => !open)}
                      onBlur={() => window.setTimeout(() => setMenuOpen(false), 120)}
                      aria-expanded={menuOpen}
                      aria-label={t('cab.nonconformityResponse.moreActions')}
                      className="flex size-11 items-center justify-center rounded-[var(--radius-sm)] border border-blue-500 bg-white text-blue-500 transition-colors hover:bg-blue-50"
                    >
                      <AppIcon icon={MoreIcon} size={20} />
                    </button>
                    {menuOpen && (
                      <div className="absolute end-0 top-[calc(100%+4px)] z-10 min-w-[200px] overflow-hidden rounded-[10px] border border-[#ececec] bg-white py-1 shadow-lg">
                        <button
                          type="button"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => {
                            setMenuOpen(false)
                            navigate(ROUTES.cabAuditReporting)
                          }}
                          className="flex w-full items-center gap-2 px-3 py-2 text-start text-[13px] text-neutral-700 transition-colors hover:bg-[#f9fafc]"
                        >
                          <AppIcon icon={LinkIcon} size={16} className="text-neutral-400" />
                          {t('cab.nonconformityResponse.viewFinding')}
                        </button>
                        <button
                          type="button"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => {
                            setMenuOpen(false)
                            setTab('activity')
                          }}
                          className="flex w-full items-center gap-2 px-3 py-2 text-start text-[13px] text-neutral-700 transition-colors hover:bg-[#f9fafc]"
                        >
                          <AppIcon icon={HistoryIcon} size={16} className="text-neutral-400" />
                          {t('cab.nonconformityResponse.tabs.activity')}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </CabTourStep>

            {/* Tabs */}
            <CabTourStep steps={tourSteps} stepId="nc-response-tabs">
              <div
                className="flex gap-1.5 overflow-x-auto border-b border-[#ececec]"
                role="tablist"
                aria-label={t('cab.nonconformityResponse.tabsLabel')}
              >
                {RESPONSE_TABS.map((tabId) => (
                  <button
                    key={tabId}
                    type="button"
                    role="tab"
                    aria-selected={tab === tabId}
                    onClick={() => setTab(tabId)}
                    className={cn(
                      'whitespace-nowrap border-b-2 px-4 py-2.5 text-[14px] font-medium transition-colors',
                      tab === tabId
                        ? 'border-primary text-primary'
                        : 'border-transparent text-neutral-600 hover:text-neutral-900',
                    )}
                  >
                    {t(`cab.nonconformityResponse.tabs.${tabId}`)}
                  </button>
                ))}
              </div>
            </CabTourStep>

            {notice.length > 0 && (
              <div role="alert" className="rounded-[10px] border border-red-200 bg-red-50 p-3 text-[13px] text-red-700">
                <p className="font-medium">{t('cab.nonconformities.workflow.blockedTitle', { defaultValue: 'This action was not completed' })}</p>
                <ul className="mt-1 list-disc ps-5">
                  {notice.map((code) => (
                    <li key={code}>{t(`cab.nonconformities.workflow.blocked.${code}`, { defaultValue: code })}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* ---------- Tab content ---------- */}
            <div className="grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)]">
                {tab === 'corrective_action' && (
                  <>
                    {/* Response form */}
                    <CabTourStep steps={tourSteps} stepId="nc-response-form">
                      <section className={cn(cardClassName, 'min-w-0 space-y-5 p-5')}>
                        {/* Read-only original finding */}
                        <div className="flex flex-col gap-3 rounded-[10px] bg-[#f9fafc] p-4 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0">
                            <p className="text-[14px] font-medium text-neutral-900">
                              {t('cab.nonconformityResponse.fields.originalFinding')}
                            </p>
                            <p className="mt-1.5 text-[13px] leading-relaxed text-neutral-600">
                              {response.originalFinding}
                            </p>
                          </div>
                          <div className="shrink-0 border-[#ececec] sm:border-s sm:ps-4">
                            <p className="text-[12px] text-neutral-500">
                              {t('cab.nonconformities.fields.raisedDate')}
                            </p>
                            <p className="mt-0.5 text-[14px] font-medium text-neutral-900">
                              {response.findingRaisedDate}
                            </p>
                          </div>
                        </div>

                        <CountedTextarea
                          id="nc-correction"
                          label={t('cab.nonconformityResponse.fields.correction')}
                          required
                          value={draft.correction}
                          disabled={responseLocked || busy}
                          error={fieldError(draft.correction)}
                          placeholder={t('cab.nonconformityResponse.placeholders.correction')}
                          onChange={(value) => patch({ correction: value })}
                        />

                        <CountedTextarea
                          id="nc-root-cause"
                          label={t('cab.nonconformityResponse.fields.rootCause')}
                          required
                          value={draft.rootCause}
                          disabled={responseLocked || busy}
                          error={fieldError(draft.rootCause)}
                          placeholder={t('cab.nonconformityResponse.placeholders.rootCause')}
                          onChange={(value) => patch({ rootCause: value })}
                        />

                        <CountedTextarea
                          id="nc-corrective-action"
                          label={t('cab.nonconformityResponse.fields.correctiveAction')}
                          required
                          value={draft.correctiveAction}
                          disabled={responseLocked || busy}
                          error={fieldError(draft.correctiveAction)}
                          placeholder={t('cab.nonconformityResponse.placeholders.correctiveAction')}
                          onChange={(value) => patch({ correctiveAction: value })}
                        />

                        <EvidenceUploadField
                          label={t('cab.nonconformityResponse.fields.evidence')}
                          required
                          files={evidence}
                          accept={EVIDENCE_ACCEPT}
                          maxSizeBytes={Number.MAX_SAFE_INTEGER}
                          hint={t('cab.nonconformities.workflow.evidenceHint', { defaultValue: 'PDF, DOCX, JPG, PNG (max 700 KB each)' })}
                          disabled={responseLocked || busy}
                          error={
                            showErrors && evidence.length === 0
                              ? t('cab.nonconformityResponse.errors.evidenceRequired')
                              : undefined
                          }
                          onSelectFiles={handleAddEvidence}
                          onDeleteFile={handleDeleteEvidence}
                        />
                      </section>
                    </CabTourStep>

                    {/* More details */}
                    <CabTourStep steps={tourSteps} stepId="nc-response-more-details">
                      <section className={cn(cardClassName, 'min-w-0 self-start p-5')}>
                        <button
                          type="button"
                          onClick={() => setDetailsOpen((open) => !open)}
                          aria-expanded={detailsOpen}
                          className="flex w-full items-center gap-2 text-start"
                        >
                          <AppIcon
                            icon={ArrowRightIcon}
                            size={18}
                            className={cn(
                              'shrink-0 text-neutral-500 transition-transform rtl-flip',
                              detailsOpen ? '-rotate-90' : 'rotate-90',
                            )}
                          />
                          <span className="text-[18px] font-medium text-neutral-900">
                            {t('cab.nonconformityResponse.moreDetails')}
                          </span>
                        </button>

                        {detailsOpen && (
                          <div className="mt-5 space-y-5">
                            <SelectField
                              id="nc-responsible"
                              label={t('cab.nonconformityResponse.fields.responsiblePerson')}
                              required
                              value={draft.responsiblePerson}
                              disabled={responseLocked || busy}
                              options={response.responsibleOptions}
                              placeholder={t('cab.nonconformityResponse.placeholders.responsiblePerson')}
                              onChange={(value) => patch({ responsiblePerson: value })}
                            />

                            <div className="space-y-2">
                              <FormLabel required>{t('cab.nonconformityResponse.fields.targetDate')}</FormLabel>
                              <DatePicker
                                value={parseDate(draft.targetDate)}
                                disabled={responseLocked || busy}
                                onChange={(date) => patch({ targetDate: toIso(date) })}
                                placeholder={t('cab.nonconformityResponse.placeholders.date')}
                              />
                              {showErrors && !draft.targetDate && (
                                <p className="text-small-light text-error-500">
                                  {t('cab.nonconformityResponse.errors.required')}
                                </p>
                              )}
                            </div>

                            <div className="space-y-2">
                              <FormLabel>{t('cab.nonconformities.table.status')}</FormLabel>
                              <div>
                                <NonconformityStatusBadge status={status} label={statusLabel(status)} />
                              </div>
                            </div>

                            <div className="space-y-5 border-t border-[#ececec] pt-5">
                              <p className="text-[18px] font-medium text-neutral-900">
                                {t('cab.nonconformityResponse.effectivenessReview')}
                              </p>

                              <div className="space-y-2">
                                <FormLabel>
                                  {t('cab.nonconformityResponse.fields.effectivenessReviewDate')}
                                </FormLabel>
                                <DatePicker
                                  value={parseDate(draft.effectivenessReviewDate)}
                                  disabled={readOnly || busy}
                                  onChange={(date) => patch({ effectivenessReviewDate: toIso(date) })}
                                  placeholder={t('cab.nonconformityResponse.placeholders.date')}
                                />
                              </div>

                              <SelectField
                                id="nc-effectiveness"
                                label={t('cab.nonconformityResponse.fields.effectivenessResult')}
                                value={draft.effectivenessResult}
                                disabled={readOnly || busy}
                                options={EFFECTIVENESS_RESULTS.map((result) => ({
                                  value: result,
                                  label: t(`cab.nonconformityResponse.effectiveness.${result}`),
                                }))}
                                onChange={(value) =>
                                  patch({ effectivenessResult: value as EffectivenessResult })
                                }
                              />

                              <CountedTextarea
                                id="nc-comments"
                                label={t('cab.nonconformities.workflow.commentsLabel', { defaultValue: 'Comments (required to close)' })}
                                value={draft.reviewerComments}
                                disabled={readOnly || busy}
                                placeholder={t('cab.nonconformities.workflow.commentsPlaceholder', { defaultValue: 'Add the verification comments. Required to close, not to save a draft.' })}
                                onChange={(value) => patch({ reviewerComments: value })}
                              />
                            </div>
                          </div>
                        )}
                      </section>
                    </CabTourStep>
                  </>
                )}

                {tab === 'activity' && (
                  <section className={cn(cardClassName, 'min-w-0 p-5 lg:col-span-2')}>
                    {response.activity.length === 0 ? (
                      <p className="py-8 text-center text-[14px] text-neutral-400">
                        {t('cab.nonconformityResponse.noActivity')}
                      </p>
                    ) : (
                      <ul className="space-y-4">
                        {response.activity.map((entry) => (
                          <li key={entry.id} className="flex items-start gap-3">
                            <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-[#e8edfc] text-primary">
                              <AppIcon icon={HistoryIcon} size={16} />
                            </span>
                            <div className="min-w-0">
                              <p className="text-[14px] font-medium text-neutral-900">
                                {entry.code
                                  ? t(`cab.nonconformities.workflow.event.${entry.code}`, { defaultValue: entry.text, ref: entry.ref ?? '' })
                                  : entry.text}
                              </p>
                              <p className="mt-0.5 text-[12px] text-neutral-500">
                                {entry.by}
                                <span className="mx-2 text-neutral-200">|</span>
                                {entry.at}
                              </p>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                )}

                {tab === 'related' && (
                  <section className={cn(cardClassName, 'min-w-0 p-5 lg:col-span-2')}>
                    <ul className="space-y-2">
                      {response.related.map((record) => (
                        <li
                          key={record.id}
                          className="flex items-center justify-between gap-3 rounded-[10px] border border-[#ececec] px-4 py-3"
                        >
                          <div className="min-w-0">
                            <p className="text-[12px] text-neutral-500">
                              {record.id === 'rel-1'
                                ? t('cab.nonconformities.workflow.findingTitle', { defaultValue: record.label })
                                : t('cab.nonconformities.workflow.auditTitle', { defaultValue: record.label })}
                            </p>
                            <p className="mt-0.5 text-[14px] font-medium text-primary" dir="ltr">
                              {record.reference}
                            </p>
                          </div>
                          <AppIcon icon={LinkIcon} size={18} className="shrink-0 text-neutral-400" />
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {tab === 'attachments' && (
                  <section className={cn(cardClassName, 'min-w-0 p-5 lg:col-span-2')}>
                    <EvidenceUploadField
                      label={t('cab.nonconformityResponse.fields.evidence')}
                      files={evidence}
                      accept={EVIDENCE_ACCEPT}
                      maxSizeBytes={Number.MAX_SAFE_INTEGER}
                      hint={t('cab.nonconformities.workflow.evidenceHint', { defaultValue: 'PDF, DOCX, JPG, PNG (max 700 KB each)' })}
                      disabled={responseLocked || busy}
                      onSelectFiles={handleAddEvidence}
                      onDeleteFile={handleDeleteEvidence}
                    />
                  </section>
                )}
            </div>

          </div>

          {/* ---------- Right rail ---------- */}
          <aside className="flex min-w-0 flex-col gap-5 xl:sticky xl:top-0">
            {/* Status summary */}
            <section className={cn(cardClassName, 'p-5')}>
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-[16px] font-medium text-neutral-900">
                  {t('cab.nonconformityResponse.statusCard')}
                </h2>
                <NonconformityStatusBadge status={status} label={statusLabel(status)} />
              </div>

              <div className="mt-4">
                <p className="text-[16px] font-bold text-neutral-900" dir="ltr">
                  {nonconformity.ncId}
                </p>
                <p className="mt-0.5 text-[14px] font-medium text-neutral-900">
                  {nonconformity.clientName}
                </p>
                <p className="mt-2 text-[13px] text-neutral-500">
                  {t('cab.nonconformities.table.client')}:{' '}
                  <span dir="ltr">{nonconformity.clientId}</span>
                </p>
                <p className="text-[13px] text-neutral-500">
                  {t('cab.nonconformityResponse.fields.application')}:{' '}
                  <span dir="ltr">{response.applicationId}</span>
                </p>
                <p className="text-[13px] text-neutral-500">{nonconformity.country}</p>
              </div>

              <div className="mt-4 border-t border-[#ececec] pt-3">
                <RailRow
                  label={t('cab.nonconformities.fields.raisedDate')}
                  value={response.findingRaisedDate}
                />
                <RailRow
                  label={t('cab.nonconformityResponse.fields.targetClosureDate')}
                  value={response.targetClosureDate}
                />
                <RailRow
                  label={t('cab.nonconformityResponse.fields.daysOpen')}
                  value={String(response.daysOpen)}
                />
              </div>
            </section>

            <CabTourStep steps={tourSteps} stepId="nc-response-actions">
              <div className="flex flex-col gap-5">
                {/* Your response */}
                <section className={cn(cardClassName, 'p-5')}>
                  <h2 className="text-[16px] font-medium text-neutral-900">
                    {t('cab.nonconformityResponse.yourResponse')}
                  </h2>

                  <div className="mt-3">
                    <RailRow
                      label={t('cab.nonconformityResponse.lastSaved')}
                      value={lastSaved?.at ?? t('cab.nonconformityResponse.neverSaved')}
                    />
                    {lastSaved && (
                      <RailRow label={t('cab.nonconformityResponse.savedBy')} value={lastSaved.by} />
                    )}
                  </div>

                  <div className="mt-4 flex flex-col gap-3">
                    <Button
                      variant="primary"
                      icon={
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
                          <path
                            d="M5 4h10.2L20 8.8V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 1-2Z M8 4v5h7 M8 20v-5h8v5"
                            stroke="currentColor"
                            strokeWidth="1.7"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      }
                      disabled={responseLocked || busy}
                      onClick={handleSaveDraft}
                      className="h-11 w-full text-[14px]"
                    >
                      {pendingAction === 'save'
                        ? t('common.loading')
                        : t('cab.nonconformityResponse.saveDraft')}
                    </Button>

                    <Button
                      variant="outline"
                      icon={
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
                          <path
                            d="M21 3 10.5 13.5M21 3l-6.8 18-3.7-7.5L3 9.8 21 3Z"
                            stroke="currentColor"
                            strokeWidth="1.7"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      }
                      disabled={responseLocked || busy}
                      onClick={handleSubmit}
                      className="h-11 w-full text-[14px]"
                    >
                      {pendingAction === 'submit'
                        ? t('common.loading')
                        : t('cab.nonconformityResponse.submitResponse')}
                    </Button>
                  </div>
                </section>

                {/* Reviewer action */}
                <section className={cn(cardClassName, 'p-5')}>
                  <h2 className="text-[16px] font-medium text-neutral-900">
                    {t('cab.nonconformityResponse.reviewerAction')}
                  </h2>

                  <div className="mt-3 flex items-start gap-2.5 rounded-[10px] bg-[#f4f6fb] p-3">
                    <AppIcon icon={InfoIcon} size={18} className="mt-0.5 shrink-0 text-neutral-500" />
                    <p className="text-[13px] leading-relaxed text-neutral-600">
                      {t('cab.nonconformityResponse.reviewerHint')}
                    </p>
                  </div>

                  <div className="mt-4 flex flex-col gap-3">
                    <Button
                      variant="outline"
                      icon={<AppIcon icon={RefreshIcon} size={18} />}
                      disabled={readOnly || busy || status !== 'submitted'}
                      onClick={handleRequestRevision}
                      className="h-11 w-full text-[14px]"
                    >
                      {pendingAction === 'revision'
                        ? t('common.loading')
                        : t('cab.nonconformityResponse.requestRevision')}
                    </Button>

                    <Button
                      variant="primary"
                      icon={<AppIcon icon={SuccessCircleIcon} size={18} />}
                      disabled={readOnly || busy || status !== 'submitted'}
                      onClick={handleClose}
                      className="h-11 w-full text-[14px]"
                    >
                      {pendingAction === 'close'
                        ? t('common.loading')
                        : t('cab.nonconformityResponse.closeAfterVerification')}
                    </Button>
                  </div>
                </section>
              </div>
            </CabTourStep>
          </aside>
        </div>
      </main>
    </CabLayout>
  )
}