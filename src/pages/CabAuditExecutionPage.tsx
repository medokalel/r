import { LinkedText } from '@/components/ui/LinkedText'
import { Textarea } from '@/components/ui'
import { isoToday } from '@/lib/timeZone'
import { useEffect, useMemo, useRef, useState } from 'react'
import { AgreementGateNotice } from '@/components/cab/auditPlanning/AgreementGateNotice'
import { agreementName, useAgreementGate } from '@/lib/api/auditPlanGate'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { valueLabel } from '@/components/cab/auditPlanning/displayValue'
import { CabLayout } from '@/components/layout/CabLayout'
import { CabHeader } from '@/components/dashboard/cab/CabHeader'
import {
  fetchAuditPlanById,
  saveAuditPlan,
  saveExecution,
  type AuditChecklistSection,
  type AuditExecutionData,
  type AuditPlan,
  type ChecklistItem,
} from '@/lib/api/cabAuditPlanningApi'
import { closeExecution, executionSaved, rememberExecution } from '@/lib/api/auditExecutionApi'
import {
  countFindingsRaised,
  findChecklistItem,
  markConforming,
  applyStepCompletion,
  getStartBlockers,
  isAuditedResultValue,
  isNonconformingResult,
} from '@/lib/api/auditExecutionGates'
import { fetchAuditChecklists, fetchMatchingAuditChecklists } from '@/lib/api/auditChecklistsApi'
import { sectionFromChecklist, sectionIdOf } from '@/lib/auditExecutionChecklists'
import type { AuditChecklist } from '@/lib/auditChecklistTypes'
import {
  AuditStatusBadge,
  BreadcrumbChevron,
  IcascoConnectedStepper,
} from '@/components/cab/auditPlanning/shared'
import { getUserErrorMessage } from '@/lib/errorMessages'
import { toast } from '@/lib/toast'
import { ExecutionPreparationStep } from '@/components/cab/auditPlanning/ExecutionPreparationStep'
import { ExecutionConductStep } from '@/components/cab/auditPlanning/ExecutionConductStep'
import { ExecutionTimeSpentStep } from '@/components/cab/auditPlanning/ExecutionTimeSpentStep'
import {
  ExecutionOpeningStep,
  ExecutionTeamReviewStep,
  ExecutionClosingStep,
  ExecutionReportStep,
} from '@/components/cab/auditPlanning/ExecutionMeetingReportSteps'
import { ROUTES } from '@/lib/routes'
import { StandardChip } from '@/components/ui/StandardChip'
import { useHasModule, useMay } from '@/lib/subscription/store'
import { useLive } from '@/lib/live'
import { hydrateAuditStore } from '@/lib/api/auditStore'
import { ApiError } from '@/lib/api/client'

type ExecutionStep = 1 | 2 | 3 | 4 | 5 | 6 | 7

const EXECUTION_STEPS: Array<{ id: ExecutionStep; labelKey: string; label: string }> = [
  { id: 1, labelKey: 'execution.steps.1', label: 'Preparation' },
  { id: 2, labelKey: 'execution.steps.2', label: 'Opening meeting' },
  { id: 3, labelKey: 'execution.steps.3', label: 'Conduct' },
  { id: 4, labelKey: 'execution.steps.4', label: 'Time spent' },
  { id: 5, labelKey: 'execution.steps.5', label: 'Team review' },
  { id: 6, labelKey: 'execution.steps.6', label: 'Closing meeting' },
  { id: 7, labelKey: 'execution.steps.7', label: 'Report' },
]

function formatDisplayDate(iso: string) {
  try {
    return new Date(iso).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
  } catch {
    return iso
  }
}

const RECHECK_MS = 1000

export function CabAuditExecutionPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { planId } = useParams<{ planId: string }>()
  const may = useMay()
  const mayWork = may('AUDIT_EXECUTION')
  const mayComplete = may('completeAudit') // the last three steps are the lead auditor's

  const [plan, setPlan] = useState<AuditPlan | null>(null)
  const [execution, setExecution] = useState<AuditExecutionData | null>(null)
  const executionRef = useRef<AuditExecutionData | null>(null)
  const mainRef = useRef<HTMLElement | null>(null)
  const [openBlocked, setOpenBlocked] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const hasChecklists = useHasModule()('AUDIT_PLANNING_CHECKLISTS')
  const [libraryChecklists, setLibraryChecklists] = useState<AuditChecklist[]>([])
  const [ownChecklists, setOwnChecklists] = useState<AuditChecklist[]>([])

  useEffect(() => {
    async function load() {
      setIsLoading(true)
      const data = await fetchAuditPlanById(planId || 'AUD-0310')
      if (data) {
        // Resume at the first stage that is not completed (the last one when all are).
        const done = data.execution.completedSteps
        const resume = ([1, 2, 3, 4, 5, 6, 7] as const).find((s) => !done.includes(s)) ?? 7
        const next = data.execution.started ? { ...data.execution, activeStep: resume } : data.execution
        rememberExecution(data.id, data.execution)
        setPlan(data)
        setExecution(next)
        executionRef.current = next
      }
      setIsLoading(false)
    }
    load()
  }, [planId])

  // What the rest of the team saves shows at once. Everything done here is saved as it is made, so the server has it all
  // once the saves are through; the page then keeps only the step it is on.
  useLive(async () => {
    if (!plan) return
    for (;;) {
      await executionSaved()
      const before = executionRef.current
      await hydrateAuditStore(true)
      const data = await fetchAuditPlanById(plan.id, true)
      if (!data || !before) return
      if (executionRef.current === before) {
        const next = { ...data.execution, activeStep: before.activeStep }
        rememberExecution(data.id, next)
        executionRef.current = next
        setPlan(data)
        setExecution(next)
        return
      }
      await new Promise((resolve) => window.setTimeout(resolve, RECHECK_MS)) // still working here: look again
    }
  })

  // A report step that was completed while the server refused to close the execution (before the meetings were
  // sent with it) is retried once when the page opens; a closed execution answers with nothing to do.
  const closeTried = useRef<string | null>(null)
  useEffect(() => {
    if (!mayComplete || !plan || !execution?.completedSteps.includes(7) || closeTried.current === plan.id) return
    closeTried.current = plan.id
    closeExecution(plan.id, execution).catch((error) => toast.error(getUserErrorMessage(error, t)))
  }, [plan, execution, t, mayComplete])

  // The plan keeps the agreement as it was when the plan was made: until the audit starts the live one counts.
  const agreementGate = useAgreementGate(plan?.applicationId)
  useEffect(() => {
    if (!agreementGate || !execution || execution.preparation.agreementActive === agreementGate.ready || (execution.started && !agreementGate.ready)) return
    setExecution({ ...execution, preparation: { ...execution.preparation, agreementActive: agreementGate.ready, agreementId: agreementName(agreementGate) || execution.preparation.agreementId } })
  }, [agreementGate, execution])

  useEffect(() => {
    if (!hasChecklists) return
    let active = true
    fetchAuditChecklists()
      .then(({ library, mine }) => {
        if (!active) return
        setLibraryChecklists(library)
        setOwnChecklists(mine.filter((c) => c.status === 'ACTIVE'))
      })
      .catch(() => {
        if (!active) return
        setLibraryChecklists([])
        setOwnChecklists([])
      })
    return () => {
      active = false
    }
  }, [hasChecklists])

  const showToast = (message: string, variant: 'success' | 'warning' = 'success') => {
    if (variant === 'warning') {
      toast.error(message)
    } else {
      toast.success(message)
    }
  }

  const persistExecution = async (
    nextExecution: AuditExecutionData,
    statusOverride?: AuditPlan['status'],
  ) => {
    if (!plan) return
    const previous = executionRef.current ?? execution
    executionRef.current = nextExecution
    setExecution(nextExecution)
    if (!mayWork) return // only looking: the step on screen changes, nothing is saved
    try {
      // The page state is stored in the plan's execution workspace: the plan update has no field for it
      // and is refused once the client has approved the plan.
      await saveExecution(plan.id, nextExecution)
      const reportClosed = nextExecution.completedSteps.includes(7) && !(previous?.completedSteps ?? []).includes(7)
      if (reportClosed) await closeExecution(plan.id, nextExecution)
    } catch (error) {
      toast.error(getUserErrorMessage(error, t))
      // Refused by a rule (time spent): it is not on the server, so it does not stay on the page either.
      if (error instanceof ApiError && error.status === 422 && executionRef.current === nextExecution) {
        executionRef.current = previous
        setExecution(previous)
      }
      return
    }
    if (statusOverride && statusOverride !== plan.status) {
      try {
        const updated = await saveAuditPlan({ id: plan.id, planNumber: plan.planNumber, status: statusOverride })
        setPlan((prev) => (prev ? { ...prev, status: updated.status } : updated))
      } catch {
        toast.error(
          t('execution.statusNotSaved', 'The work was saved, but the plan status could not be updated.'),
        )
      }
    }
  }

  const { totalItems, auditedItems, nonconformingItems } = useMemo(() => {
    if (!execution) {
      return { totalItems: 0, auditedItems: 0, nonconformingItems: 0 }
    }
    let total = 0
    let audited = 0
    let nc = 0
    for (const sec of execution.checklists) {
      for (const item of sec.items) {
        total += 1
        if (isAuditedResultValue(item.result)) audited += 1
        if (isNonconformingResult(item.result)) nc += 1
      }
    }
    return { totalItems: total, auditedItems: audited, nonconformingItems: nc }
  }, [execution])

  const daysSpent = useMemo(() => {
    if (!execution) return 0
    const totalHours = execution.timeSpent.reduce((sum, e) => sum + e.hours, 0)
    return Number((totalHours / 8).toFixed(2))
  }, [execution])

  const blockerMessage = (blocker: { code: string; count?: number }) =>
    t(`execution.blockers.${blocker.code}`, { count: blocker.count ?? 0 })

  const completeStep = (step: ExecutionStep, nextStep?: ExecutionStep) => {
    const current = executionRef.current || execution
    if (!current) return
    const result = applyStepCompletion(current, step, nextStep, plan?.reviewedDurationDays)
    if (!result.ok || !result.next) {
      showToast(blockerMessage(result.blockers[0]), 'warning')
      return
    }
    void persistExecution(result.next, 'In progress')
    mainRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
    window.scrollTo({ top: 0, behavior: 'smooth' })
    showToast(
      step === 7
        ? t('execution.reportStep.handoffReadyToast')
        : t('execution.stepCompleted', { step: t(`execution.steps.${step}`) }),
    )
  }

  /** Reopening a stage is only possible once no later stage is completed. */
  const reopenStage = (step: ExecutionStep) => {
    const current = executionRef.current || execution
    if (!current) return
    if (current.completedSteps.some((s) => s > step)) {
      setOpenBlocked(true)
      return
    }
    setOpenBlocked(false)
    void persistExecution({
      ...current,
      completedSteps: current.completedSteps.filter((s) => s !== step) as AuditExecutionData['completedSteps'],
      activeStep: step,
    })
  }

  const startBlockers = execution ? getStartBlockers(execution) : []
  // the agreement has its own notice, which says who signs next
  const listedBlockers = startBlockers.filter((blocker) => blocker.code !== 'agreementMissing' || !agreementGate || agreementGate.ready)

  const isEarly = Boolean(plan && isoToday() < plan.proposedStartDate)
  const needsEarlyReason = isEarly && (execution?.earlyStartReason ?? '').trim().length < 3

  /** The checklists for the plan's standards at its stage: the CAB's default, else the library one. */
  const loadMatchedSections = async (current: AuditPlan): Promise<AuditChecklistSection[]> => {
    const found = await Promise.all(
      current.standards.map((standard) => fetchMatchingAuditChecklists(standard, current.stage)),
    )
    const sections: AuditChecklistSection[] = []
    for (const checklist of found.flat()) {
      const section = sectionFromChecklist(checklist, checklistTag(checklist), current.leadAuditor)
      if (!sections.some((s) => s.id === section.id)) sections.push(section)
    }
    return sections
  }

  const checklistTag = (checklist: AuditChecklist) =>
    checklist.source === 'cab'
      ? t('execution.preparation.oursBadge', 'Our checklists')
      : checklist.reviewStatus === 'draft'
        ? 'iCASCO library, draft'
        : 'iCASCO library, approved'

  const handleStart = async () => {
    if (!execution || !plan || startBlockers.length > 0 || needsEarlyReason) return
    try {
      const matched = hasChecklists ? await loadMatchedSections(plan) : []
      await persistExecution(
        { ...execution, started: true, checklists: matched.length ? matched : execution.checklists },
        'In progress',
      )
      showToast(t('execution.start.started', 'Audit execution started.'))
    } catch (error) {
      toast.error(getUserErrorMessage(error, t))
    }
  }

  const handleAddChecklist = (sourceRef: string) => {
    if (!execution || !plan) return
    const checklist = [...libraryChecklists, ...ownChecklists].find((c) => sectionIdOf(c) === sourceRef)
    if (!checklist) return
    if (execution.checklists.some((c) => c.id === sourceRef)) {
      showToast(t('execution.preparation.checklistExists', 'This checklist is already assigned.'), 'warning')
      return
    }
    void persistExecution({
      ...execution,
      checklists: [...execution.checklists, sectionFromChecklist(checklist, checklistTag(checklist), '')],
    })
    showToast(t('execution.preparation.checklistAdded', { name: checklist.name }))
  }

  const handleUpdateChecklistItem = (
    sectionId: string,
    itemId: string,
    patch: Partial<ChecklistItem>,
  ) => {
    // The latest state, not this render's: a photo upload finishes after more typing.
    const current = executionRef.current || execution
    if (!current) return
    const nextChecklists = current.checklists.map((sec) =>
      sec.id === sectionId
        ? { ...sec, items: sec.items.map((item) => (item.id === itemId ? { ...item, ...patch } : item)) }
        : sec,
    )
    void persistExecution({ ...current, checklists: nextChecklists })
  }

  const handleMarkAllConforming = (sectionId: string) => {
    const current = executionRef.current || execution
    if (!current) return
    const note = t('execution.results.conforming')
    const nextChecklists = current.checklists.map((sec) =>
      sec.id === sectionId ? { ...sec, items: sec.items.map((item) => markConforming(item, note)) } : sec,
    )
    void persistExecution({ ...current, checklists: nextChecklists })
    showToast(t('execution.conduct.markedAllConforming'))
  }

  const handleRaiseFinding = (_sectionId: string, itemId: string) => {
    if (!execution || !plan) return
    const found = findChecklistItem(execution, itemId)
    if (!found) return
    const params = new URLSearchParams({
      planId: plan.planNumber,
      itemId,
      clauseRef: found.item.clauseRef,
      result: found.item.result,
      returnTo: `/cab/audit-planning/${plan.planNumber}/execution`,
    })
    navigate(`${ROUTES.cabAddFinding}?${params.toString()}`)
  }

  if (isLoading || !plan || !execution) {
    return (
      <CabLayout sidebarVariant="auditPlanning">
        <div className="flex flex-1 items-center justify-center p-12 text-neutral-400">
          {t('common.loading', 'Loading audit execution...')}
        </div>
      </CabLayout>
    )
  }

  const activeStep = execution.activeStep
  // A completed stage is read-only until it is opened; once the report step is done the execution is closed.
  const executionClosed = execution.completedSteps.includes(7)
  const stageLocked = activeStep < 7 && execution.completedSteps.includes(activeStep)
  const laterCompleted = execution.completedSteps.some((s) => s > activeStep)

  return (
    <CabLayout sidebarVariant="auditPlanning">
      <CabHeader
        title={t('execution.title', 'Audit execution')}
        subtitle={`${plan.planNumber} · ${plan.clientName} · ${valueLabel(t, plan.stage)}`}
        notificationCount={6}
      />

      <main ref={mainRef} className="flex flex-1 flex-col gap-5 overflow-auto p-6">
        {/* iCASCO Breadcrumb */}
        <nav className="flex min-w-0 flex-wrap items-center gap-2 text-[13px]" aria-label={t('common.breadcrumb', 'Breadcrumb')}>
          <Link to={ROUTES.workspace} className="font-light text-neutral-400 hover:text-primary">
            {t('execution.breadcrumb.applicationHub', 'Application Hub')}
          </Link>
          <BreadcrumbChevron />
          <Link to={ROUTES.cabAuditPlanning} className="font-light text-neutral-400 hover:text-primary">
            {t('execution.breadcrumb.auditPlanning', 'Audit planning')}
          </Link>
          <BreadcrumbChevron />
          <Link
            to={`/cab/audit-planning/build/${plan.planNumber}`}
            className="font-light text-neutral-400 hover:text-primary"
            dir="ltr"
          >
            {plan.planNumber}
          </Link>
          <BreadcrumbChevron />
          <span className="font-medium text-neutral-700">{t('execution.title', 'Audit execution')}</span>
        </nav>

        {/* Top Audit Overview Card */}
        <section className="space-y-4 rounded-[16px] border border-[#ececec] bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-[18px] font-bold text-neutral-900">
                {plan.planNumber} · {plan.clientName}
              </h1>
              <p className="mt-0.5 text-[13px] text-neutral-500">{plan.standardName}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {plan.standards.map((std) => (
                  <StandardChip key={std} name={std} />
                ))}
              </div>
            </div>
            <AuditStatusBadge status={plan.status} />
          </div>

          <div className="grid grid-cols-1 gap-4 border-t border-[#f0f0f0] pt-4 text-[13px] sm:grid-cols-3">
            <div>
              <span className="block text-[12px] text-neutral-400">{t('execution.plan.auditType', 'Audit type')}</span>
              <span className="mt-0.5 block font-semibold text-neutral-900">{valueLabel(t, plan.stage)}</span>
            </div>
            <div>
              <span className="block text-[12px] text-neutral-400">{t('execution.plan.dates', 'Dates')}</span>
              <span className="mt-0.5 block font-semibold text-neutral-900">
                <bdi dir="ltr">{formatDisplayDate(plan.proposedStartDate)} · {formatDisplayDate(plan.proposedEndDate)}</bdi>
              </span>
            </div>
            <div>
              <span className="block text-[12px] text-neutral-400">{t('execution.plan.site', 'Site')}</span>
              <span className="mt-0.5 block font-semibold text-neutral-900">{plan.siteName}</span>
            </div>
            <div>
              <span className="block text-[12px] text-neutral-400">{t('execution.plan.leadAuditor', 'Lead auditor')}</span>
              <span className="mt-0.5 block font-semibold text-neutral-900">{plan.leadAuditor}</span>
            </div>
            <div>
              <span className="block text-[12px] text-neutral-400">{t('execution.plan.auditTeam', 'Audit team')}</span>
              <span className="mt-0.5 block font-semibold text-neutral-900">{plan.auditTeam.join(', ')}</span>
            </div>
            <div>
              <span className="block text-[12px] text-neutral-400">{t('execution.plan.remoteActivities', 'Remote activities')}</span>
              <span className="mt-0.5 block font-semibold text-neutral-900">
                {plan.remoteActivities?.enabled
                  ? t('execution.plan.yes', 'Yes')
                  : t('execution.plan.no', 'No')}
              </span>
            </div>
            {plan.remoteActivities?.notes && (
              <div>
                <span className="block text-[12px] text-neutral-400">{t('cab.buildAuditPlan.remote.notes')}</span>
                <span className="mt-0.5 block font-semibold text-neutral-900">
                  <LinkedText text={plan.remoteActivities.notes} />
                </span>
              </div>
            )}
          </div>

          {execution.started && execution.earlyStartReason && (
            <p className="border-t border-[#f0f0f0] pt-4 text-[13px] text-neutral-700">
              <span className="font-semibold">{t('execution.start.earlyRecorded')}</span> <bdi>{execution.earlyStartReason}</bdi>
            </p>
          )}

          {execution.started && (
            <div className="grid grid-cols-1 gap-5 border-t border-[#f0f0f0] pt-4 sm:grid-cols-2">
              <div>
                <div className="mb-1.5 flex items-center justify-between text-[12px]">
                  <span className="text-neutral-500">{t('execution.plan.itemsAudited', 'Checklist items audited')}</span>
                  <span className="font-semibold text-neutral-800">{auditedItems}/{totalItems}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-100">
                  <div className="h-full rounded-full bg-[#1236a3] transition-all" style={{ width: `${totalItems ? (auditedItems / totalItems) * 100 : 0}%` }} />
                </div>
              </div>
              <div>
                <div className="mb-1.5 flex items-center justify-between text-[12px]">
                  <span className="text-neutral-500">{t('execution.plan.daysSpentPlanned', 'Audit days spent and planned')}</span>
                  <span className="font-semibold text-neutral-800">{daysSpent} / {plan.reviewedDurationDays}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-100">
                  <div className="h-full rounded-full bg-[#16a34a] transition-all" style={{ width: `${Math.min(100, plan.reviewedDurationDays ? (daysSpent / plan.reviewedDurationDays) * 100 : 0)}%` }} />
                </div>
              </div>
            </div>
          )}
        </section>

        {!execution.started ? (
          /* Start screen: shown before the execution is started */
          <section className="space-y-4 rounded-[16px] border border-[#ececec] bg-white p-5">
            <div>
              <h2 className="text-[18px] font-bold text-neutral-900">
                {t('execution.start.title', 'Start the audit execution')}
              </h2>
              <p className="mt-0.5 text-[13px] text-neutral-500">
                {t(
                  'execution.start.description',
                  'The workspace guides the team through six steps, from preparation to the report.',
                )}
              </p>
            </div>

            <ul className="list-disc space-y-1 ps-5 text-[13px] text-neutral-700">
              <li>{t('execution.start.point1', "Checklists are generated from the plan's standards and audit stage.")}</li>
              <li>{t('execution.start.point2', 'Completing the opening meeting starts the audit and opens its report.')}</li>
            </ul>

            <AgreementGateNotice gate={agreementGate} />

            {listedBlockers.length > 0 && (
              <div className="rounded-[12px] border border-[#fde68a] bg-[#fffbeb] p-4 text-[13px]" data-testid="start-gate">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="font-bold text-[#92400e]">{t('execution.start.gateTitle', 'Before you start')}</p>
                  <Link
                    to={`/cab/audit-planning/build/${plan.planNumber}`}
                    className="font-semibold text-[#1236a3] hover:underline"
                  >
                    {t('execution.start.openPlan', 'Open plan')}
                  </Link>
                </div>
                <ul className="mt-1 list-disc space-y-0.5 ps-5 text-[12px] text-[#b45309]">
                  {listedBlockers.map((blocker) => (
                    <li key={blocker.code}>{blockerMessage(blocker)}</li>
                  ))}
                </ul>
              </div>
            )}

            {isEarly && startBlockers.length === 0 && (
              <div>
                <label htmlFor="early-start-reason" className="text-[13px] font-semibold text-neutral-900">
                  {t('execution.start.earlyLabel', { date: formatDisplayDate(plan.proposedStartDate) })}
                </label>
                <Textarea
                  id="early-start-reason"
                  rows={2}
                  maxLength={500}
                  aria-required
                  className="mt-2 min-h-[72px]"
                  value={execution.earlyStartReason ?? ''}
                  onChange={(e) => setExecution({ ...execution, earlyStartReason: e.target.value })}
                />
              </div>
            )}

            <div>
              <button
                type="button"
                data-testid="start-execution"
                disabled={!mayWork || startBlockers.length > 0 || needsEarlyReason || plan.status === 'Completed'}
                onClick={() => void handleStart()}
                className="h-10 rounded-[8px] bg-[#1236a3] px-5 text-[13px] font-semibold text-white transition hover:bg-[#0e2a80] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {t('execution.start.button', 'Start execution')}
              </button>
            </div>
          </section>
        ) : (
          <>
            {/* iCASCO Connected 6-Step Horizontal Stepper */}
            <IcascoConnectedStepper
              steps={EXECUTION_STEPS.map((s) => ({
                id: s.id,
                label: t(s.labelKey, s.label),
                completed: execution.completedSteps.includes(s.id),
              }))}
              activeStep={activeStep}
              onSelectStep={(step) => {
                setOpenBlocked(false)
                void persistExecution({ ...execution, activeStep: step })
              }}
            />

            {stageLocked && (
              <div
                className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#bfdbfe] bg-[#eff6ff] px-4 py-3 text-[13px] text-[#1e40af]"
                data-testid="stage-locked"
              >
                <span>
                  {executionClosed
                    ? t('execution.stageClosed')
                    : t('execution.stageLocked', { step: t(`execution.steps.${activeStep}`) })}
                </span>
                {!executionClosed && mayWork && (activeStep < 5 || mayComplete) && (
                  <button
                    type="button"
                    data-testid="open-stage"
                    onClick={() => reopenStage(activeStep as ExecutionStep)}
                    className="h-9 rounded-[8px] bg-[#1236a3] px-4 text-[13px] font-semibold text-white transition hover:bg-[#0e2a80]"
                  >
                    {t('execution.openStage')}
                  </button>
                )}
                {openBlocked && laterCompleted && (
                  <p role="alert" className="w-full text-[13px] font-semibold text-[#dc2626]" data-testid="open-stage-error">
                    {t('execution.openLaterFirst')}
                  </p>
                )}
              </div>
            )}

            {mayWork && !mayComplete && activeStep >= 5 && (
              <p role="note" className="rounded-[12px] border border-[#fde68a] bg-[#fffbeb] px-4 py-3 text-[13px] font-medium text-[#92400e]">{t('memberAccess.who.completeAudit')}</p>
            )}
            <fieldset disabled={stageLocked || !mayWork || (activeStep >= 5 && !mayComplete)} className="m-0 block min-w-0 border-0 p-0">
            {activeStep === 1 && (
              <ExecutionPreparationStep
                plan={plan}
                execution={execution}
                libraryChecklists={libraryChecklists}
                ownChecklists={ownChecklists}
                onUpdateExecution={(next) => void persistExecution(next)}
                onAddChecklist={handleAddChecklist}
                onComplete={() => completeStep(1, 2)}
              />
            )}

            {activeStep === 2 && (
              <ExecutionOpeningStep
                plan={plan}
                execution={execution}
                onUpdateExecution={(next) => void persistExecution(next)}
                onComplete={() => completeStep(2, 3)}
              />
            )}

            {activeStep === 3 && (
              <ExecutionConductStep
                execution={execution}
                totalItems={totalItems}
                auditedItems={auditedItems}
                nonconformingItems={nonconformingItems}
                onUpdateItem={handleUpdateChecklistItem}
                onMarkAllConforming={handleMarkAllConforming}
                onRaiseFinding={handleRaiseFinding}
                onComplete={() => completeStep(3, 4)}
              />
            )}

            {activeStep === 4 && (
              <ExecutionTimeSpentStep
                plan={plan}
                execution={execution}
                daysSpent={daysSpent}
                onChangeTime={(timeSpent) => void persistExecution({ ...(executionRef.current ?? execution), timeSpent })}
                onDifferenceReason={(timeDifferenceReason) => void persistExecution({ ...execution, timeDifferenceReason })}
                onComplete={() => completeStep(4, 5)}
              />
            )}

            {activeStep === 5 && (
              <ExecutionTeamReviewStep
                plan={plan}
                execution={execution}
                nonconformingItems={nonconformingItems}
                onUpdateExecution={(next) => void persistExecution(next)}
                onComplete={() => completeStep(5, 6)}
              />
            )}

            {activeStep === 6 && (
              <ExecutionClosingStep
                plan={plan}
                execution={execution}
                nonconformingItems={nonconformingItems}
                daysSpent={daysSpent}
                onUpdateExecution={(next) => void persistExecution(next)}
                onComplete={() => completeStep(6, 7)}
              />
            )}

            {activeStep === 7 && (
              <ExecutionReportStep
                execution={execution}
                planNumber={plan.planNumber}
                reportStatus={plan.stageReport?.status}
                endsInDecision={plan.stage === 'Stage 2' || plan.stage === 'Special Audit'}
                leadsToStage2={plan.stage === 'Stage 1'}
                totalItems={totalItems}
                auditedItems={auditedItems}
                findingsCount={countFindingsRaised(execution)}
                daysSpent={daysSpent}
                onUpdateExecution={(next) => void persistExecution(next)}
                onComplete={() => completeStep(7)}
              />
            )}
            </fieldset>
          </>
        )}
      </main>
    </CabLayout>
  )
}
