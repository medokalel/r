import { useEffect, useState, useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CabLayout } from '@/components/layout/CabLayout'
import { CabHeader } from '@/components/dashboard/cab/CabHeader'
import { createAuditPlan, fetchAuditPlans, type AuditPlan, type AuditPlanningClient } from '@/lib/api/cabAuditPlanningApi'
import { listAuditPlanningClients } from '@/lib/api/auditPlanningClients'
import { planErrorMessage } from '@/lib/api/auditPlanErrors'
import { AgreementGateNotice } from '@/components/cab/auditPlanning/AgreementGateNotice'
import { agreementName, useAgreementGate } from '@/lib/api/auditPlanGate'
import { RecommendedTeamLeaders } from '@/components/cab/auditPlanning/RecommendedTeamLeaders'
import { recommendationIssueText, useTeamRecommendations, type TeamRecommendation } from '@/lib/api/teamRecommendationsApi'
import { useAuditors } from '@/lib/teamSelection/useAuditors'
import { BreadcrumbChevron, IsoDateField, auditStageLabel, auditStatusLabel } from '@/components/cab/auditPlanning/shared'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { SelectField } from '@/components/ui/Select'
import {
  auditDateErrorField,
  todayIsoDate,
  validateAuditDates,
  type AuditDateError,
} from '@/lib/auditPlanDates'
import { ROUTES, cabBuildAuditPlanPath } from '@/lib/routes'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { StandardChip } from '@/components/ui/StandardChip'
import { useHasModule } from '@/lib/subscription/store'

const DATE_ERROR_DEFAULTS: Record<AuditDateError, string> = {
  startRequired: 'Choose the start date.',
  endRequired: 'Choose the end date.',
  startInPast: 'The start date is in the past.',
  endBeforeStart: 'The end date must be on or after the start date.',
}

export function CabNewAuditPlanPage() {
  const { t } = useTranslation()
  const optionLabel = (opt: { type: string; label: string; stage: string; applicationNumber: string; standards: string[] }) => {
    if (opt.type === 'special') {
      // one per certificate: name which one
      return `${t('cab.auditPlanning.create.specialOption', 'None: special audit (reason required)')} · ${opt.applicationNumber}${opt.standards.length ? ` (${opt.standards.join(', ')})` : ''}`
    }
    return opt.label
      .replace(opt.stage, auditStageLabel(t, opt.stage))
      .replace(/\((\d+(?:\.\d+)?) days\)/, (_match, days: string) =>
        `(${t('cab.auditPlanning.create.optionDays', '{{days}} days', { days })})`,
      )
  }
  const navigate = useNavigate()

  const [selectedClientCode, setSelectedClientCode] = useState('')
  const [selectedOptionId, setSelectedOptionId] = useState('')
  const [specialReason, setSpecialReason] = useState('')
  const [today] = useState(() => todayIsoDate())
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [leadAuditorId, setLeadAuditorId] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [clients, setClients] = useState<AuditPlanningClient[] | null>(null)
  const auditors = useAuditors()
  const leadAuditors = useMemo(() => auditors.filter((a) => a.role === 'Lead Auditor'), [auditors])

  useEffect(() => {
    let active = true
    listAuditPlanningClients()
      .then((list) => active && setClients(list))
      .catch(() => {
        if (!active) return
        setClients([])
        toast.error(t('cab.auditPlanning.create.loadError', 'The clients could not be loaded. Try again.'))
      })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loaded once when the page opens
  }, [])

  const selectedClient = useMemo(
    () => clients?.find((c) => c.code === selectedClientCode) || null,
    [clients, selectedClientCode],
  )

  const selectedOption = useMemo(
    () => selectedClient?.options.find((o) => o.id === selectedOptionId) || null,
    [selectedClient, selectedOptionId],
  )

  const isSpecialAudit = selectedOption?.type === 'special'
  const [lastNonSpecialOptionId, setLastNonSpecialOptionId] = useState('')
  const [plans, setPlans] = useState<AuditPlan[]>([])

  // The artifact shows a notice when an existing plan already covers the chosen client + stage.
  useEffect(() => {
    let cancelled = false
    if (selectedClient && selectedOption && !isSpecialAudit) {
      fetchAuditPlans()
        .then((list) => !cancelled && setPlans(list))
        .catch(() => {})
    }
    return () => {
      cancelled = true
    }
  }, [selectedClient, selectedOption, isSpecialAudit])
  const existingPlan =
    selectedClient && selectedOption && !isSpecialAudit
      ? plans.find(
          (plan) =>
            plan.organizationId === selectedClient.organizationId &&
            plan.applicationNumber === selectedOption.applicationNumber &&
            plan.stage === selectedOption.stage,
        )
      : undefined

  const ownOptions = selectedClient?.options.filter((o) => o.type !== 'special' && (!selectedOption || o.applicationId === selectedOption.applicationId))
  const dueStageOption = ownOptions?.find((o) => o.due) || ownOptions?.[0] || null
  const toggleSpecialMode = () => {
    if (!selectedClient) return
    if (isSpecialAudit) {
      const target =
        selectedClient.options.find((o) => o.id === lastNonSpecialOptionId && o.type !== 'special') ||
        dueStageOption
      if (target) setSelectedOptionId(target.id)
    } else {
      // the special audit of the certificate (application) that is selected now
      const special =
        selectedClient.options.find((o) => o.type === 'special' && o.applicationId === selectedOption?.applicationId) ||
        selectedClient.options.find((o) => o.type === 'special')
      if (special) {
        setLastNonSpecialOptionId(selectedOptionId)
        setSelectedOptionId(special.id)
      }
    }
  }

  const dateError = validateAuditDates(startDate, endDate, today)
  const dateErrorMessage = dateError
    ? t(`cab.auditPlanning.create.errors.${dateError}`, DATE_ERROR_DEFAULTS[dateError])
    : null
  const startError = dateError && auditDateErrorField(dateError) === 'start' ? dateErrorMessage : null
  const endError = dateError && auditDateErrorField(dateError) === 'end' ? dateErrorMessage : null
  const recommends = useHasModule()('AUDIT_PLANNING_RECOMMENDATIONS')
  const leaders = useTeamRecommendations(
    recommends ? selectedOption?.applicationId : null,
    dateError ? undefined : startDate,
    dateError ? undefined : endDate,
  )
  const chosenLeader = leaders?.find((item) => item.employeeProfileId === leadAuditorId)
  const leaderIssue = (item: TeamRecommendation) => `${item.fullName}: ${recommendationIssueText(t, item.issues[0])}`
  // No plan without a lead auditor who is free on its dates; the service refuses it too.
  const nobodyFree = Boolean(leaders?.length && leaders.every((item) => !item.eligible))
  const leadBlocked = nobodyFree || chosenLeader?.eligible === false
  /** What is still missing, or wrong, before the plan can be created; empty when everything is ready. */
  const notPaid = selectedOption?.paid === false
  const agreement = useAgreementGate(selectedOption?.applicationId)
  const notSigned = agreement?.ready === false
  const pendingReason =
    (notPaid ? t('memberAccess.blocked.NOT_PAID') : null) ??
    (notSigned ? t(`cab.auditPlanning.gate.${agreement?.step}`) : null) ??
    dateErrorMessage ??
    (isSpecialAudit && !specialReason.trim()
      ? t('cab.auditPlanning.create.specialReasonMissing', 'Write the reason for the special audit.')
      : nobodyFree
        ? [
            t('cab.auditPlanning.create.noLeadFree', 'No lead auditor is available, so the plan cannot be created.'),
            ...(leaders!.length === 1 ? [leaderIssue(leaders![0])] : []),
          ].join(' ')
        : chosenLeader?.eligible === false
        ? leaderIssue(chosenLeader)
        : !leadAuditorId
          ? leadAuditors.length
            ? t('cab.auditPlanning.create.chooseLead', 'Choose the lead auditor.')
            : t('cab.auditPlanning.create.noLead', 'No lead auditor in the personnel register')
          : '')
  const canSubmit = Boolean(
    selectedClient &&
      selectedOption &&
      !notPaid &&
      !notSigned &&
      !dateError &&
      leadAuditorId &&
      !leadBlocked &&
      (!isSpecialAudit || specialReason.trim().length > 0),
  )

  const handleConfirmCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSubmit || !selectedClient || !selectedOption) return

    setIsSubmitting(true)
    try {
      const created = await createAuditPlan({
        organizationId: selectedClient.organizationId,
        applicationId: selectedOption.applicationId,
        stage: selectedOption.stage,
        startDate,
        endDate,
        leadAuditorId,
        ...(isSpecialAudit ? { specialAuditReason: specialReason.trim() } : {}),
        reviewedDurationDays: selectedOption.reviewedDurationDays,
        site: {
          applicationBranchId: selectedOption.branchId,
          siteName: selectedOption.siteName,
          siteAddress: selectedOption.siteAddress,
          siteCode: selectedOption.siteCode,
        },
        agreement: { id: agreement ? agreementName(agreement) : '', active: Boolean(agreement?.ready) },
        auditObjectives: isSpecialAudit
          ? t('cab.auditPlanning.create.generated.specialObjectives', 'Special audit: {{reason}}', { reason: specialReason.trim() })
          : t('cab.auditPlanning.create.generated.objectives', 'Evaluate conformity and implementation for {{stage}} ({{standard}}).', { stage: auditStageLabel(t, selectedOption.stage), standard: selectedOption.standardName }),
        // the application's own scope; the generated text only for an application without one
        scopeSummary: selectedOption.scope || t('cab.auditPlanning.create.generated.scope', 'Integrated Management System and operational processes at {{site}}.', { site: [selectedOption.siteName, selectedOption.siteAddress].filter(Boolean).join(', ') }),
      })

      navigate(`/cab/audit-planning/build/${created.planNumber}`)
      toast.success(
        t('cab.auditPlanning.create.created', 'Audit plan {{number}} created.', {
          number: created.planNumber,
        }),
      )
    } catch (error) {
      toast.error(planErrorMessage(error, t))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <CabLayout sidebarVariant="auditPlanning">
      <CabHeader
        title={t('cab.auditPlanning.title', 'Audit Planning')}
        subtitle={t('cab.auditPlanning.subtitle', 'Plan and manage audits across clients and sites.')}
        notificationCount={4}
      />

      <main className="flex flex-1 flex-col gap-5 overflow-auto p-6">
        <nav className="flex min-w-0 flex-wrap items-center gap-2 text-[13px]" aria-label="breadcrumb">
          <Link to={ROUTES.workspace} className="font-light text-neutral-400 hover:text-primary">
            {t('cab.workspace.appHub', 'Application Hub')}
          </Link>
          <BreadcrumbChevron />
          <Link to={ROUTES.cabAuditPlanning} className="font-light text-neutral-400 hover:text-primary">
            {t('cab.sidebar.auditSchedule', 'Audit schedule')}
          </Link>
          <BreadcrumbChevron />
          <span className="font-medium text-neutral-700">
            {t('cab.auditPlanning.newAuditPlan', 'New audit plan')}
          </span>
        </nav>

        <div>
          <h1 className="text-[28px] font-bold leading-tight text-neutral-900">
            {t('cab.auditPlanning.newAuditPlan', 'New audit plan')}
          </h1>
          <p className="mt-1 text-[14px] text-neutral-500">
            {t('cab.auditPlanning.create.intro', 'Start from an application or the next due event of a certification cycle. What earlier stages know is filled in: check it and confirm.')}
          </p>
        </div>

        <form onSubmit={handleConfirmCreate} className="space-y-5">
          {/* Card 1: Where this audit comes from */}
          <section className="space-y-4 rounded-[16px] border border-[#ececec] bg-white p-5">
            <h2 className="text-[15px] font-bold text-neutral-900">
              {t('cab.auditPlanning.create.sourceTitle', 'Where this audit comes from')}
            </h2>
            <p role="note" className="rounded-[8px] border border-[#d6e0fb] bg-[#f3f6fd] px-4 py-3 text-[13px] text-neutral-700">
              {t('cab.auditPlanning.gate.auditOrder')}
              {dueStageOption?.due && (
                <strong className="font-semibold text-primary"> {t('cab.auditPlanning.gate.dueNow', { stage: auditStageLabel(t, dueStageOption.stage) })}</strong>
              )}
            </p>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <label className="block text-[14px] font-medium text-neutral-800">
                  {t('cab.auditSchedule.client', 'Client')} <span className="text-error-500">*</span>
                </label>
                <SearchableSelect
                  value={selectedClientCode}
                  placeholder={
                    clients === null
                      ? t('common.loading', 'Loading...')
                      : clients.length
                        ? t('cab.auditPlanning.create.selectClient', 'Select a client')
                        : t('cab.auditPlanning.create.noClients', 'No client has an accepted quotation yet')
                  }
                  onChange={(code) => {
                    setSelectedClientCode(code)
                    const client = clients?.find((c) => c.code === code)
                    setSelectedOptionId((client?.options.find((o) => o.due) ?? client?.options[0])?.id || '')
                  }}
                  options={(clients ?? []).map((c) => ({
                    value: c.code,
                    label: `${c.name} (${c.code})`,
                  }))}
                  searchPlaceholder={t('common.search')}
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-[14px] font-medium text-neutral-800">
                  {t('cab.auditPlanning.create.applicationOrEvent', 'Application or cycle event')} <span className="text-error-500">*</span>
                </label>
                <SearchableSelect
                  value={selectedOptionId}
                  placeholder={t('cab.auditPlanning.create.selectEvent', 'Choose the application or cycle event')}
                  onChange={setSelectedOptionId}
                  disabled={!selectedClient}
                  options={(selectedClient?.options || []).map((opt) => ({
                    value: opt.id,
                    label: optionLabel(opt),
                    disabled: opt.waits,
                  }))}
                  searchPlaceholder={t('common.search')}
                />
              </div>
            </div>
          </section>

          {/* Card 2: Details & Special audit / Application pre-filled details */}
          {selectedClient && selectedOption && (
            <section className="space-y-5 rounded-[16px] border border-[#ececec] bg-white p-5">
              <div>
                <h2 className="text-[15px] font-bold text-neutral-900">{t('cab.auditPlanning.create.takenTitle', 'Taken from earlier stages')}</h2>
                <p className="mt-0.5 text-[12px] text-neutral-500">
                  {t('cab.auditPlanning.create.takenDescription', 'These values come from the application, quotation, technical feasibility and certification cycle. Check them and confirm.')}
                </p>
              </div>

              {existingPlan && !isSpecialAudit && (
                <div className="rounded-[8px] border border-[#fde68a] bg-[#fffbeb] px-4 py-3">
                  <p className="text-[13px] font-bold text-neutral-900">
                    {t('cab.auditPlanning.create.existingCovers', '{{number}} already covers {{stage}} ({{status}})', { number: existingPlan.planNumber, stage: auditStageLabel(t, existingPlan.stage), status: auditStatusLabel(t, existingPlan.status) })}
                  </p>
                  <p className="mt-0.5 text-[12px] text-neutral-600">
                    {t('cab.auditPlanning.create.existingHint', 'Open that plan instead of creating a second one for the same stage.')}
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate(cabBuildAuditPlanPath(existingPlan.planNumber))}
                    className="mt-1 text-[13px] font-semibold text-[#1236a3] underline-offset-4 hover:underline"
                  >
                    {t('cab.auditPlanning.create.openPlan', 'Open plan')}
                  </button>
                </div>
              )}

              <AgreementGateNotice gate={agreement} />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400">{t('cab.auditSchedule.client', 'Client')}</p>
                  <p className="mt-0.5 text-[14px] font-bold text-neutral-900">{selectedClient.name}</p>
                  {selectedOption.type === 'application' && (
                    <p className="mt-0.5 text-[11px] text-neutral-400">
                      {t('cab.auditPlanning.create.fromApplication', 'From application {{number}}', { number: selectedOption.applicationNumber })}
                    </p>
                  )}
                </div>

                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400">{t('cab.auditSchedule.standard', 'Standard')}</p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {selectedOption.standards.map((std) => (
                      <StandardChip key={std} name={std} />
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400">{t('cab.auditSchedule.auditStage', 'Audit stage')}</p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2">
                    <span className="text-[14px] font-bold text-neutral-900">{auditStageLabel(t, selectedOption.stage)}</span>
                    <button
                      type="button"
                      onClick={toggleSpecialMode}
                      className="text-[12px] font-semibold text-[#1236a3] underline-offset-4 hover:underline"
                    >
                      {isSpecialAudit && dueStageOption
                        ? t('cab.auditPlanning.create.useDueStage', 'Use the due stage ({{stage}})', { stage: auditStageLabel(t, dueStageOption.stage) })
                        : t('cab.auditPlanning.create.planSpecial', 'Plan a special audit instead')}
                    </button>
                  </div>
                  <p className="mt-0.5 text-[11px] text-neutral-400">
                    {isSpecialAudit
                      ? t('cab.auditPlanning.create.specialChosen', 'Special audit chosen by you')
                      : selectedOption.type === 'application'
                        ? t('cab.auditPlanning.create.fromApplication', 'From application {{number}}', { number: selectedOption.applicationNumber })
                        : ''}
                  </p>
                </div>

                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400">{t('cab.auditPlanning.fields.site', 'Site')}</p>
                  <p className="mt-0.5 text-[14px] font-bold text-neutral-900">
                    {selectedOption.siteCode} · {selectedOption.siteName}
                  </p>
                  {selectedOption.siteAddress && (
                    <p className="mt-0.5 text-[11px] text-neutral-500">{selectedOption.siteAddress}</p>
                  )}
                  {selectedOption.type === 'application' && (
                    <p className="mt-0.5 text-[11px] text-neutral-400">
                      {t('cab.auditPlanning.create.siteDeclared', '1 site(s) declared in the application')}
                    </p>
                  )}
                </div>

                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400">
                    {t('cab.auditPlanning.create.proposedTeam', 'Proposed team')}
                  </p>
                  <p className="mt-0.5 text-[13px] text-neutral-500">
                    {t('cab.auditPlanning.create.proposedTeamHint', 'Chosen and confirmed on the build page.')}
                  </p>
                </div>
              </div>

              {isSpecialAudit && (
                <div className="space-y-1.5 border-t border-[#f0f0f0] pt-4">
                  <label className="block text-[14px] font-medium text-neutral-800">
                    {t('cab.auditPlanning.create.specialReason', 'Reason for the special audit')} <span className="text-error-500">*</span>
                  </label>
                  <textarea
                    value={specialReason}
                    onChange={(e) => setSpecialReason(e.target.value)}
                    placeholder={t('cab.auditPlanning.create.specialReasonPlaceholder', 'For example: short-notice audit after a complaint')}
                    rows={2}
                    maxLength={500}
                    className="w-full rounded-[8px] border border-[#e2e2e2] bg-white p-3.5 text-[14px] text-neutral-900 placeholder:text-neutral-400 focus:border-[#1236a3] focus:outline-none focus:ring-1 focus:ring-[#1236a3]"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="block text-[14px] font-medium text-neutral-800">
                    {t('cab.auditSchedule.startDate', 'Start date')} <span className="text-error-500">*</span>
                  </label>
                  <IsoDateField value={startDate} onChange={setStartDate} />
                  {startError && (
                    <p role="alert" className="text-small-light text-error-500">
                      {startError}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[14px] font-medium text-neutral-800">
                    {t('cab.auditSchedule.endDate', 'End date')} <span className="text-error-500">*</span>
                  </label>
                  <IsoDateField value={endDate} onChange={setEndDate} />
                  {endError && (
                    <p role="alert" className="text-small-light text-error-500">
                      {endError}
                    </p>
                  )}
                </div>
              </div>

              <div className="max-w-md space-y-1.5">
                <label className="block text-[14px] font-medium text-neutral-800">
                  {t('cab.auditSchedule.leadAuditor', 'Lead auditor')} <span className="text-error-500">*</span>
                </label>
                <SelectField
                  value={leadAuditorId}
                  placeholder={
                    auditors.length && !leadAuditors.length
                      ? t('cab.auditPlanning.create.noLead', 'No lead auditor in the personnel register')
                      : t('cab.auditPlanning.create.selectLead', 'Select the lead auditor')
                  }
                  onChange={setLeadAuditorId}
                  options={leadAuditors.map((a) => ({ value: a.id, label: a.name }))}
                  className="h-11"
                />
              </div>

              {recommends && selectedOption.applicationId && (
                <RecommendedTeamLeaders
                  items={leaders}
                  dated={!dateError}
                  selectedId={leadAuditorId}
                  onUse={setLeadAuditorId}
                />
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#f0f0f0] pt-4">
                <span role="status" className={cn('text-[12px] font-medium', pendingReason ? 'text-[#b45309]' : 'text-[#15803d]')}>
                  {pendingReason || t('cab.auditPlanning.create.ready', 'All pre-checks ready. Proceed to build the full plan.')}
                </span>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => navigate(ROUTES.cabAuditPlanning)}
                    className="h-11 rounded-[8px] border border-[#e2e2e2] bg-white px-5 text-[14px] font-medium text-neutral-700 hover:bg-neutral-50"
                  >
                    {t('common.cancel', 'Cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={!canSubmit || isSubmitting}
                    className={cn(
                      'h-11 rounded-[8px] px-5 text-[14px] font-semibold text-white transition-all',
                      canSubmit
                        ? 'bg-[#1236a3] hover:bg-[#0e2a80]'
                        : 'cursor-not-allowed bg-[#1236a3]/50',
                    )}
                  >
                    {isSubmitting ? t('cab.auditPlanning.create.creating', 'Creating...') : t('cab.auditPlanning.create.confirm', 'Confirm and create plan')}
                  </button>
                </div>
              </div>
            </section>
          )}
        </form>
      </main>
    </CabLayout>
  )
}
