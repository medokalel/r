import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CabLayout } from '@/components/layout/CabLayout'
import { CabHeader } from '@/components/dashboard/cab/CabHeader'
import { Button } from '@/components/ui/Button'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import {
  AppIcon,
  ArrowRightIcon,
  InfoIcon,
  LockIcon,
  ShieldIcon,
  SuccessCircleIcon,
  UsersIcon,
} from '@/components/icons'
import {
  completeTechnicalReview,
  getDecisionById,
  returnForCorrection,
  saveTechnicalReview,
  summarizeReview,
  technicalReviewerOptions,
  type DecisionDetail,
  type ReviewChecklistItem,
  type ReviewItemCategory,
  type ReviewItemStatus,
} from '@/lib/api/cabDecisionsApi'
import { ROUTES, cabDecisionPath } from '@/lib/routes'
import { findSignedInOption, isSignedInEmployee } from '@/lib/signedInEmployee'
import { cn } from '@/lib/utils'

const cardClassName = 'rounded-[16px] border border-[#ececec] bg-white'
const CATEGORY_ORDER: ReviewItemCategory[] = ['evidence', 'findings', 'audit', 'scope', 'recommendation']

function StatusBadge({ label, tone = 'neutral' }: { label: string; tone?: 'amber' | 'green' | 'red' | 'blue' | 'neutral' }) {
  const tones: Record<string, string> = {
    amber: 'bg-[#fff7e6] text-[#d97706]',
    green: 'bg-[#eafaf1] text-[#22c55e]',
    red: 'bg-[#fde8e8] text-[#e74c3c]',
    blue: 'bg-[#e8edfc] text-[#1236a3]',
    neutral: 'bg-[#f3f4f6] text-neutral-600',
  }
  return (
    <span className={cn('inline-flex items-center rounded-[6px] px-3 py-1.5 text-[13px] font-medium leading-none', tones[tone])}>
      {label}
    </span>
  )
}

export function CabDecisionReviewPage() {
  const { decisionId } = useParams<{ decisionId: string }>()
  const navigate = useNavigate()
  const { t } = useTranslation()

  const [detail, setDetail] = useState<DecisionDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [items, setItems] = useState<ReviewChecklistItem[]>([])
  const [reviewerId, setReviewerId] = useState('')
  const [saving, setSaving] = useState<'save' | 'complete' | 'return' | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const d = await getDecisionById(decisionId || '')
      setDetail(d)
      if (d) {
        setItems(d.technicalReview.items)
        const options = technicalReviewerOptions(d)
        const selfOption = findSignedInOption(options.filter((m) => m.independentFromAudit))
        const chosen = options.find((m) => m.id === d.technicalReview.reviewerId) ?? selfOption
        setReviewerId(chosen?.id ?? '')
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load.')
    } finally {
      setLoading(false)
    }
  }, [decisionId])

  useEffect(() => {
    void load()
  }, [load])

  const summary = useMemo(() => summarizeReview(items), [items])
  const reviewers = detail ? technicalReviewerOptions(detail) : []
  const reviewer = reviewers.find((r) => r.id === reviewerId) ?? null
  const completed = Boolean(detail?.technicalReviewCompleted)
  const reviewerOk = Boolean(reviewer?.independentFromAudit)
  const reviewerIsCurrentUser = Boolean(
    reviewer && isSignedInEmployee({ personId: reviewer.id, personName: reviewer.name }),
  )
  const canComplete = !completed && reviewerOk && reviewerIsCurrentUser && summary.total > 0 && summary.ok === summary.total
  const canReturn = !completed && reviewerOk && reviewerIsCurrentUser && summary.needsCorrection > 0 && summary.missingComments === 0
  const progress = summary.total ? Math.round(((summary.total - summary.pending) / summary.total) * 100) : 0

  const categoryLabel = (c: ReviewItemCategory) =>
    ({
      evidence: t('cab.decisionReview.cat.evidence', 'Evidence documents'),
      findings: t('cab.decisionReview.cat.findings', 'Findings (nonconformities)'),
      audit: t('cab.decisionReview.cat.audit', 'Audit conduct'),
      scope: t('cab.decisionReview.cat.scope', 'Scope'),
      recommendation: t('cab.decisionReview.cat.recommendation', 'Audit team recommendation'),
    })[c]

  const itemKey = (id: string) => id.replace(':', '_')

  const itemTitle = (item: ReviewChecklistItem) => {
    if (item.category === 'findings' && item.id.startsWith('nc:')) {
      const findingId = item.id.slice(3)
      const req = t(`cab.decisionDetails.mockFindings.${findingId}.requirement`, { defaultValue: '' })
      if (req) return `${findingId} — ${req}`
    }
    if (item.category === 'evidence' && item.id.startsWith('ev:')) {
      const evId = item.id.slice(3)
      const evTitle = t(`cab.decisionDetails.mockEvidence.${evId}`, { defaultValue: '' })
      if (evTitle) return evTitle
    }
    return t(`cab.decisionReview.items.${itemKey(item.id)}.title`, item.title)
  }

  const itemRefLabel = (item: ReviewChecklistItem) => {
    if (!item.refLabel) return undefined
    const parts = item.refLabel.split(' · ')
    if (item.category === 'evidence' && parts.length === 2) {
      const docTypeMap: Record<string, string> = {
        'Audit report': 'audit_report',
        'Technical review': 'technical_review',
        'Audit findings': 'audit_findings',
        'Client submission': 'client_submission',
        Other: 'other',
      }
      const key = docTypeMap[parts[0]]
      return `${key ? t(`cab.decisionDetails.docTypes.${key}`, parts[0]) : parts[0]} · ${parts[1]}`
    }
    if (item.category === 'findings' && parts.length === 2) {
      return `${t(`cab.decisionDetails.severities.${parts[0]}`, parts[0])} · ${t(`cab.decisionDetails.findingStatuses.${parts[1]}`, parts[1])}`
    }
    return item.refLabel
  }

  const itemGuidance = (item: ReviewChecklistItem) => {
    if (item.category === 'evidence') return t('cab.decisionReview.itemGuidance.evidence', item.guidance)
    if (item.category === 'findings') {
      const major = item.refLabel?.startsWith('Major') || item.refLabel?.startsWith('Critical')
      return t(major ? 'cab.decisionReview.itemGuidance.findingMajor' : 'cab.decisionReview.itemGuidance.findingMinor', item.guidance)
    }
    return t(`cab.decisionReview.items.${itemKey(item.id)}.guidance`, item.guidance)
  }

  const setItem = (id: string, patch: Partial<ReviewChecklistItem>) => {
    if (completed) return
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)))
    setError('')
  }

  const markAllOk = () => {
    if (completed) return
    setItems((prev) => prev.map((i) => (i.status === 'pending' ? { ...i, status: 'ok' } : i)))
  }

  const showToast = (m: string) => {
    setToast(m)
    window.setTimeout(() => setToast(null), 3200)
  }

  const run = async (kind: 'save' | 'complete' | 'return') => {
    if (!detail) return
    setSaving(kind)
    setError('')
    try {
      if (kind === 'save') {
        const d = await saveTechnicalReview(detail.id, reviewerId, items)
        setDetail(d)
        showToast(t('cab.decisionReview.saved', 'Review progress saved.'))
      } else if (kind === 'return') {
        const d = await returnForCorrection(detail.id, reviewerId, items)
        setDetail(d)
        showToast(t('cab.decisionReview.returned', 'File returned to the audit team for correction.'))
      } else {
        await completeTechnicalReview(detail.id, reviewerId, items)
        navigate(cabDecisionPath(detail.id))
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed.')
    } finally {
      setSaving(null)
    }
  }

  if (loading) {
    return (
      <CabLayout sidebarVariant="decisions">
        <CabHeader title={t('cab.decisionDetails.header', 'Decisions')} />
        <div className="flex flex-1 flex-col gap-4 overflow-auto p-6 lg:p-8">
          <div className={cn(cardClassName, 'min-h-[360px] p-5')}>
            <div className="skeleton h-5 w-44" />
            <div className="mt-5 space-y-3">
              <div className="skeleton h-4 w-full" />
              <div className="skeleton h-4 w-3/4" />
            </div>
          </div>
        </div>
      </CabLayout>
    )
  }

  if (!detail) {
    return (
      <CabLayout sidebarVariant="decisions">
        <CabHeader title={t('cab.decisionDetails.header', 'Decisions')} />
        <div className="flex flex-1 items-center justify-center p-6">
          <div className={cn(cardClassName, 'mx-auto max-w-md p-8 text-center')}>
            <h2 className="text-[15px] font-bold text-neutral-900">{t('cab.decisionDetails.notFound.title', 'Decision not available')}</h2>
            <p className="mt-2 text-[13px] text-neutral-500">{error}</p>
            <div className="mt-5 flex justify-center">
              <Button variant="outline" size="sm" onClick={() => navigate(ROUTES.cabDecisions)}>
                {t('cab.decisionDetails.notFound.back', 'Back to decision queue')}
              </Button>
            </div>
          </div>
        </div>
      </CabLayout>
    )
  }

  return (
    <CabLayout sidebarVariant="decisions">
      <CabHeader title={detail.decisionId} subtitle={t('cab.decisionDetails.header', 'Decisions')} />

      <div className="flex flex-1 flex-col gap-4 overflow-auto p-4 sm:p-6 lg:p-8">
        {/* Breadcrumb & header */}
        <div className="flex flex-col gap-3">
          <nav className="flex items-center gap-2 text-[13px] font-medium text-neutral-500">
            <button type="button" onClick={() => navigate(ROUTES.cabDecisions)} className="hover:text-primary transition-colors">
              {t('cab.decisionDetails.header', 'Decisions')}
            </button>
            <span>/</span>
            <button type="button" onClick={() => navigate(cabDecisionPath(detail.id))} className="hover:text-primary transition-colors">
              {detail.decisionId}
            </button>
            <span>/</span>
            <span className="font-semibold text-neutral-800">{t('cab.decisionReview.title', 'Technical review')}</span>
          </nav>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-[8px] bg-[#e8edfc] text-[#1236a3]">
                <AppIcon icon={ShieldIcon} size={22} />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-[20px] font-bold leading-tight text-neutral-900">{t('cab.decisionReview.title', 'Technical review')}</h1>
                  {completed ? (
                    <StatusBadge label={t('cab.decisionReview.statusCompleted', 'Completed')} tone="green" />
                  ) : detail.technicalReview.returnedForCorrection ? (
                    <StatusBadge label={t('cab.decisionReview.statusReturned', 'Returned for correction')} tone="red" />
                  ) : (
                    <StatusBadge label={t('cab.decisionReview.statusInProgress', 'In progress')} tone="amber" />
                  )}
                </div>
                <p className="mt-1 text-[13px] text-neutral-500">
                  {detail.decisionId} · {detail.clientName} · {detail.scheme}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate(cabDecisionPath(detail.id))}
              className="flex h-11 items-center gap-2 rounded-[8px] border border-[#e2e2e2] bg-white px-4 text-[14px] font-medium text-neutral-700 hover:bg-neutral-50 transition-colors"
            >
              <AppIcon icon={ArrowRightIcon} size={14} className="rotate-180 rtl:rotate-0" />
              <span>{t('cab.decisionReview.backToDecision', 'Decision file')}</span>
            </button>
          </div>
        </div>

        {/* Stepper: review -> decision */}
        <div className={cn(cardClassName, 'flex flex-wrap items-center gap-3 px-5 py-3 text-[13px] font-medium')}>
          <span className="flex items-center gap-2 text-[#1236a3]">
            <span className="flex size-6 items-center justify-center rounded-full bg-[#1236a3] text-[12px] text-white">1</span>
            {t('cab.decisionReview.step1', 'Technical review checklist')}
          </span>
          <span className="h-px w-8 bg-[#e2e2e2]" />
          <span className={cn('flex items-center gap-2', completed ? 'text-[#1236a3]' : 'text-neutral-400')}>
            <span className={cn('flex size-6 items-center justify-center rounded-full text-[12px]', completed ? 'bg-[#1236a3] text-white' : 'bg-[#f3f4f6] text-neutral-500')}>2</span>
            {t('cab.decisionReview.step2', 'Certification decision')}
          </span>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-[8px] border border-[#fbc5c5] bg-[#fef2f2] px-4 py-3 text-[13px] font-medium text-[#b91c1c]">
            <AppIcon icon={InfoIcon} size={16} className="mt-0.5 shrink-0" />
            <span className="min-w-0">{error}</span>
          </div>
        )}

        {completed && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#d1fae5] bg-[#f0fdf6] px-4 py-3 text-[13px] text-[#166534]">
            <span className="flex items-center gap-2">
              <AppIcon icon={LockIcon} size={16} />
              {t('cab.decisionReview.completedInfo', 'Technical review completed by')} {detail.technicalReview.completedBy} · {detail.technicalReview.completedAt}
            </span>
            <button type="button" onClick={() => navigate(cabDecisionPath(detail.id))} className="font-semibold text-[#1236a3] hover:underline">
              {t('cab.decisionReview.goToDecision', 'Go to decision')} →
            </button>
          </div>
        )}

        <div className="grid min-w-0 grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          {/* Checklist */}
          <div className="flex min-w-0 flex-col gap-5">
            <div className="flex items-start gap-2 rounded-[8px] bg-[#eef2ff] px-4 py-3 text-[13px] leading-relaxed text-[#3730a3]">
              <AppIcon icon={InfoIcon} size={16} className="mt-0.5 shrink-0" />
              <p>
                {t(
                  'cab.decisionReview.manualInfo',
                  'Nothing on this page is verified automatically. The reviewer must mark each item as Satisfactory or Needs correction. Items that need correction require a comment and send the file back to the audit team.',
                )}
              </p>
            </div>

            {CATEGORY_ORDER.map((cat) => {
              const list = items.filter((i) => i.category === cat)
              if (list.length === 0) return null
              return (
                <section key={cat} className={cn(cardClassName, 'overflow-hidden')}>
                  <div className="flex items-center justify-between gap-2 border-b border-[#ececec] px-5 py-4">
                    <h2 className="text-[16px] font-bold text-neutral-900">{categoryLabel(cat)}</h2>
                    <span className="text-[12px] font-medium text-neutral-500">
                      {list.filter((i) => i.status === 'ok').length}/{list.length}
                    </span>
                  </div>
                  <ul className="divide-y divide-[#ececec]">
                    {list.map((item) => (
                      <li key={item.id} className="px-5 py-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <p className="text-[14px] font-semibold text-neutral-900">{itemTitle(item)}</p>
                            {item.refLabel && <p className="mt-0.5 text-[12px] text-neutral-500">{itemRefLabel(item)}</p>}
                            <p className="mt-1 text-[13px] leading-relaxed text-neutral-600">{itemGuidance(item)}</p>
                            {item.id === 'sc:scope' && detail.proposedScope && <blockquote className="mt-2 rounded-[8px] border-s-4 border-primary/40 bg-[#f7f9ff] px-3 py-2 text-[13px] leading-relaxed text-neutral-700">{detail.proposedScope}</blockquote>}
                            {item.id === 'rc:consistent' && detail.recommendationText && <blockquote className="mt-2 rounded-[8px] border-s-4 border-primary/40 bg-[#f7f9ff] px-3 py-2 text-[13px] leading-relaxed text-neutral-700">{detail.recommendationText}</blockquote>}
                          </div>
                          <div className="flex shrink-0 gap-2">
                            {(['ok', 'needs_correction'] as ReviewItemStatus[]).map((s) => {
                              const active = item.status === s
                              return (
                                <button
                                  key={s}
                                  type="button"
                                  disabled={completed}
                                  onClick={() => setItem(item.id, { status: active ? 'pending' : s })}
                                  className={cn(
                                    'flex h-9 items-center gap-1.5 rounded-[8px] border px-3 text-[13px] font-medium transition-colors disabled:cursor-not-allowed',
                                    active && s === 'ok' && 'border-[#22c55e] bg-[#eafaf1] text-[#16a34a]',
                                    active && s === 'needs_correction' && 'border-[#e74c3c] bg-[#fde8e8] text-[#e74c3c]',
                                    !active && 'border-[#e2e2e2] bg-white text-neutral-600 hover:bg-neutral-50',
                                  )}
                                >
                                  {s === 'ok' ? <AppIcon icon={SuccessCircleIcon} size={14} /> : <span className="text-[12px] font-bold">✕</span>}
                                  {s === 'ok' ? t('cab.decisionReview.ok', 'Satisfactory') : t('cab.decisionReview.needsCorrection', 'Needs correction')}
                                </button>
                              )
                            })}
                          </div>
                        </div>
                        {(item.status === 'needs_correction' || item.comment) && (
                          <textarea
                            value={item.comment}
                            rows={2}
                            disabled={completed}
                            onChange={(e) => setItem(item.id, { comment: e.target.value })}
                            placeholder={t('cab.decisionReview.commentPlaceholder', 'Describe what must be corrected…')}
                            className={cn(
                              'mt-3 w-full resize-y rounded-[8px] border bg-white px-3 py-2.5 text-[14px] leading-relaxed text-neutral-900 outline-none placeholder:text-neutral-400 focus:border-primary',
                              item.status === 'needs_correction' && !item.comment.trim() ? 'border-[#e74c3c]' : 'border-[#e2e2e2]',
                            )}
                          />
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              )
            })}
          </div>

          {/* Sidebar */}
          <aside className="flex min-w-0 flex-col gap-5 xl:sticky xl:top-0">
            <section className={cardClassName}>
              <div className="flex items-center gap-2 border-b border-[#ececec] px-5 py-4">
                <AppIcon icon={UsersIcon} size={18} className="text-primary" />
                <h2 className="text-[16px] font-bold text-neutral-900">{t('cab.decisionReview.reviewer', 'Technical reviewer')}</h2>
              </div>
              <div className="px-5 py-4">
                <SearchableSelect
                  value={reviewerId}
                  disabled={completed}
                  onChange={setReviewerId}
                  placeholder={t('cab.decisionReview.selectReviewer', 'Select reviewer…')}
                  searchPlaceholder={t('common.search')}
                  options={reviewers.map((r) => ({
                    value: r.id,
                    label: `${r.name}${r.independentFromAudit ? '' : ` (${t('cab.decisionDetails.notIndependentMaker', 'audit team')})`}`,
                  }))}
                />
                {reviewers.length === 0 && !completed && (
                  <p className="mt-2 rounded-[8px] bg-[#fff7e6] px-3 py-2 text-[12px] leading-relaxed text-[#92400e]" role="status">
                    {t('cab.decisionReview.noReviewer', 'No Technical Manager is registered. Add an active employee with the Technical Manager role in the Competence register.')}
                  </p>
                )}
                {reviewer && (
                  <p className={cn('mt-2 text-[12px] font-medium', reviewerOk ? 'text-[#16a34a]' : 'text-[#d97706]')}>
                    {reviewerOk
                      ? `✓ ${t('cab.decisionDetails.independentMaker', 'Independent from audit')}`
                      : `✕ ${t('cab.decisionReview.reviewerNotIndependent', 'Part of the audit team — cannot review this file')}`}
                  </p>
                )}
                {!completed && reviewer && !reviewerIsCurrentUser && (
                  <p className="mt-2 rounded-[8px] border border-[#fde68a] bg-[#fffbeb] px-3 py-2 text-[12px] font-medium leading-relaxed text-[#92400e]">
                    {t('cab.decisionReview.assignedToOtherNotice', {
                      name: reviewer.name,
                      defaultValue:
                        'Assigned to {{name}}. Save progress to assign them — only {{name}} can sign in to complete or return this technical review.',
                    })}
                  </p>
                )}
              </div>
            </section>

            <section className={cn(cardClassName, 'overflow-hidden')}>
              <div className="border-b border-[#ececec] px-5 py-4">
                <h2 className="text-[16px] font-bold text-neutral-900">{t('cab.decisionReview.progress', 'Review progress')}</h2>
              </div>
              <div className="space-y-3 px-5 py-4">
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#f3f4f6]">
                  <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${progress}%` }} />
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-[8px] bg-[#eafaf1] px-2 py-2">
                    <p className="text-[18px] font-bold text-[#16a34a]">{summary.ok}</p>
                    <p className="text-[11px] font-medium text-[#16a34a]">{t('cab.decisionReview.ok', 'Satisfactory')}</p>
                  </div>
                  <div className="rounded-[8px] bg-[#fde8e8] px-2 py-2">
                    <p className="text-[18px] font-bold text-[#e74c3c]">{summary.needsCorrection}</p>
                    <p className="text-[11px] font-medium text-[#e74c3c]">{t('cab.decisionReview.needsCorrection', 'Needs correction')}</p>
                  </div>
                  <div className="rounded-[8px] bg-[#f3f4f6] px-2 py-2">
                    <p className="text-[18px] font-bold text-neutral-700">{summary.pending}</p>
                    <p className="text-[11px] font-medium text-neutral-500">{t('cab.decisionReview.pending', 'Not reviewed')}</p>
                  </div>
                </div>

                {!completed && (
                  <div className="flex flex-col gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => void run('complete')}
                      disabled={!canComplete || saving !== null}
                      className="flex min-h-11 items-center justify-center gap-2 rounded-[8px] bg-primary px-5 py-2 text-center text-[14px] font-medium leading-tight text-white hover:bg-primary/90 transition-colors disabled:opacity-50"
                    >
                      <AppIcon icon={SuccessCircleIcon} size={16} className="shrink-0" />
                      {saving === 'complete' ? t('cab.decisionReview.completing', 'Completing…') : t('cab.decisionReview.complete', 'Complete review & continue to decision')}
                    </button>
                    <button
                      type="button"
                      onClick={() => void run('return')}
                      disabled={!canReturn || saving !== null}
                      className="flex min-h-11 items-center justify-center rounded-[8px] border border-[#fbc5c5] bg-white px-4 py-2 text-center text-[14px] font-medium leading-tight text-[#e74c3c] hover:bg-[#fff7f7] transition-colors disabled:opacity-50"
                    >
                      {saving === 'return' ? t('cab.decisionReview.returning', 'Returning…') : t('cab.decisionReview.return', 'Return for correction')}
                    </button>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={markAllOk}
                        disabled={summary.pending === 0 || !reviewerIsCurrentUser}
                        className="flex min-h-10 flex-1 items-center justify-center rounded-[8px] border border-[#e2e2e2] bg-white px-3 py-2 text-center text-[13px] font-medium leading-tight text-neutral-700 hover:bg-neutral-50 transition-colors disabled:opacity-50"
                      >
                        {t('cab.decisionReview.markRemaining', 'Mark remaining OK')}
                      </button>
                      <button
                        type="button"
                        onClick={() => void run('save')}
                        disabled={saving !== null}
                        className="flex min-h-10 flex-1 items-center justify-center rounded-[8px] border border-[#e2e2e2] bg-white px-3 py-2 text-center text-[13px] font-medium leading-tight text-neutral-700 hover:bg-neutral-50 transition-colors disabled:opacity-50"
                      >
                        {saving === 'save' ? t('cab.decisionDetails.saving', 'Saving…') : t('cab.decisionReview.save', 'Save progress')}
                      </button>
                    </div>
                    <p className="text-[12px] leading-relaxed text-neutral-500">
                      {t('cab.decisionReview.rules', 'Completing requires every item marked Satisfactory and an independent reviewer. Returning requires a comment on each item that needs correction.')}
                    </p>
                  </div>
                )}
              </div>
            </section>
          </aside>
        </div>
      </div>

      {toast && (
        <div className="fixed bottom-6 start-1/2 z-50 -translate-x-1/2 rounded-[8px] bg-neutral-900 px-4 py-3 text-[13px] font-medium text-white shadow-lg rtl:translate-x-1/2">
          {toast}
        </div>
      )}
    </CabLayout>
  )
}
