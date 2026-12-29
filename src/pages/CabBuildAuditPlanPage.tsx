import { useState, useEffect, useMemo, type Dispatch, type SetStateAction } from 'react'
import { Link, useParams, useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CabLayout } from '@/components/layout/CabLayout'
import { CabHeader } from '@/components/dashboard/cab/CabHeader'
import { CabTourStep } from '@/components/dashboard/cab/CabDashboardTourStep'
import { useBuildAuditPlanTourSteps } from '@/config/buildAuditPlanTourSteps'
import { AppIcon, CalendarIcon, MoreIcon } from '@/components/icons'
import { AuditTravelCostsPanel } from '@/components/dashboard/cab/travelPolicy/AuditTravelCostsPanel'
import {
  answerAssignment,
  answerPlanTeam,
  fetchAuditPlanById,
  getTeamSteps,
  saveAuditPlan,
  type TeamSteps,
  type AuditPlan,
  type AgendaActivity,
  type AuditStageType,
} from '@/lib/api/cabAuditPlanningApi'
import { createPlanEvent } from '@/lib/api/auditPlanLifecycleApi'
import { evaluateAgreementGate } from '@/lib/api/auditPlanGate'
import { planErrorMessage } from '@/lib/api/auditPlanErrors'
import { agendaClash, agendaTemplate, slotsOverlap } from '@/lib/auditAgendaTemplates'
import { travelNotesFromEstimate } from '@/lib/travelNotes'
import { useAuditors } from '@/lib/teamSelection/useAuditors'
import {
  confirmPlanTeam,
  decideTeamException,
  fetchPlanTeam,
  listTeamEvents,
  requestTeamException,
  TeamSelectionError,
  validateTeamSelection,
  type TeamEvent,
  type TeamValidationResult,
} from '@/lib/api/teamSelectionApi'
import type { PlanAssignment } from '@/lib/teamSelection/personnel'
import { assignmentToTeamMember } from '@/lib/teamSelection/teamMember'
import {
  AuditStatusBadge,
  BreadcrumbChevron,
  CheckmarkSvg,
  IcascoConnectedStepper,
  auditDateLocale,
  isolateDate,
  auditStageLabel,
  formatIcascoDate,
} from '@/components/cab/auditPlanning/shared'
import type { WizardStepItem } from '@/components/cab/auditPlanning/shared'
import { SelectField } from '@/components/ui/Select'
import { Toggle } from '@/components/ui/Toggle'
import { toast } from '@/lib/toast'
import { BuildPlanTeamStep } from '@/components/cab/auditPlanning/BuildPlanTeamStep'
import { BuildPlanReviewStep } from '@/components/cab/auditPlanning/BuildPlanReviewStep'
import {
  AgendaActivityModal,
  RescheduleAuditPlanModal,
} from '@/components/cab/auditPlanning/AuditPlanModals'
import { ROUTES, cabAuditExecutionPath } from '@/lib/routes'
import { zoneLabel } from '@/lib/timeZone'
import { cn } from '@/lib/utils'
import { CanRead } from '@/components/auth/InPlan'
import { PlanTeamSteps } from '@/components/dashboard/cab/PlanTeamSteps'
import { useCabAccess, useMay } from '@/lib/subscription/store'
import { keepMine } from '@/lib/keepMine'
import { useLive } from '@/lib/live'

type BuildStep = 1 | 2 | 3 | 4

function formatShortRange(start: string, end: string, locale = 'en-GB') {
  try {
    const fmt = (d: Date) => isolateDate(d.toLocaleDateString(locale, { day: '2-digit', month: 'short' }), locale)
    return `${fmt(new Date(start))} → ${fmt(new Date(end))}`
  } catch {
    return `${start} → ${end}`
  }
}

/** Everything the page edits, as the server has it. */
const formOf = (data: AuditPlan, members: PlanAssignment[]) => ({
  team: members,
  auditTrailNote: data.auditTrailNote || '',
  agenda: data.agendaActivities || [],
  siteCode: data.siteAllocation?.siteCode || data.siteCode,
  siteName: data.siteAllocation?.siteName || data.siteName,
  siteAddress: data.siteAllocation?.siteAddress || data.siteAddress,
  onSitePersonnel: data.siteAllocation?.onSitePersonnel?.length ? data.siteAllocation.onSitePersonnel : members.filter((m) => m.role !== 'OBSERVER').map((m) => m.name),
  remoteEnabled: data.remoteActivities?.enabled ?? false,
  remotePlatform: data.remoteActivities?.platform || 'Microsoft Teams',
  remoteNotes: data.remoteActivities?.notes || '',
  travelNotes: data.travelNotes?.details || '',
  auditStage: data.stage,
  proposedStartDate: data.proposedStartDate,
  proposedEndDate: data.proposedEndDate,
  auditObjectives: data.auditObjectives,
  scopeSummary: data.scopeSummary,
  availabilityConfirmed: data.teamDeclarations?.availabilityConfirmed ?? false,
  noConflictsDeclared: data.teamDeclarations?.noConflictsDeclared ?? false,
})

/** Order-independent signature of a team, used to tell whether it changed. */
function teamSignature(members: PlanAssignment[]): string {
  return members
    .map((member) => `${member.personId ?? member.name}:${member.role}`)
    .sort()
    .join('|')
}

/** Everyone who has the plan open sees what a colleague saved. */
function PlanWatcher({ planId, version, onSteps, onChanged }: { planId: string; version: string; onSteps: (steps: TeamSteps) => void; onChanged: () => Promise<void> }) {
  useLive(async () => {
    const steps = await getTeamSteps(planId)
    onSteps(steps)
    if (steps.updatedAt !== version) await onChanged()
  })
  return null
}

export function CabBuildAuditPlanPage() {
  const { t, i18n } = useTranslation()
  const may = useMay()
  const { access } = useCabAccess()
  const { planId } = useParams<{ planId: string }>()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const tourSteps = useBuildAuditPlanTourSteps()
  const auditors = useAuditors()

  const [plan, setPlan] = useState<AuditPlan | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [activeStep, setActiveStep] = useState<BuildStep>(
    searchParams.get('tab') === 'agenda' ? 2 : 1,
  )

  // Step 1: Team
  const [team, setTeam] = useState<PlanAssignment[]>([])
  const [savedTeam, setSavedTeam] = useState<PlanAssignment[]>([])
  const [savedConfirmed, setSavedConfirmed] = useState(false)
  const [confirmation, setConfirmation] = useState<{ by: string; at: string } | null>(null)
  const [validation, setValidation] = useState<{ key: string; result: TeamValidationResult | null } | null>(null)
  const [validationTick, setValidationTick] = useState(0)
  const [teamEvents, setTeamEvents] = useState<TeamEvent[]>([])
  const [auditTrailNote, setAuditTrailNote] = useState('')

  // Step 2: Agenda
  const [agenda, setAgenda] = useState<AgendaActivity[]>([])
  const [isActivityModalOpen, setIsActivityModalOpen] = useState(false)
  const [editingActivity, setEditingActivity] = useState<AgendaActivity | null>(null)
  const [actTitle, setActTitle] = useState('')
  const [actDate, setActDate] = useState('2026-12-05')
  const [actStartTime, setActStartTime] = useState('09:00')
  const [actEndTime, setActEndTime] = useState('10:00')
  const [actAuditor, setActAuditor] = useState('Omar Hassan')
  const [actDuration, setActDuration] = useState(1.0)

  // Step 3: Site & logistics
  const [siteCode, setSiteCode] = useState('SITE-1101')
  const [siteName, setSiteName] = useState('ISSC Head Office')
  const [siteAddress, setSiteAddress] = useState('')
  const [onSitePersonnel, setOnSitePersonnel] = useState<string[]>([])
  const [remoteEnabled, setRemoteEnabled] = useState(false)
  const [remotePlatform, setRemotePlatform] = useState('Microsoft Teams')
  const [remoteNotes, setRemoteNotes] = useState('')
  const [travelNotes, setTravelNotes] = useState('')
  const [isEditingSite, setIsEditingSite] = useState(false)
  const [isEditingRemote, setIsEditingRemote] = useState(false)
  const [isEditingTravel, setIsEditingTravel] = useState(false)

  // Step 4: Review & send
  const [auditStage, setAuditStage] = useState<AuditStageType>('Stage 1')
  const [proposedStartDate, setProposedStartDate] = useState('2026-12-05')
  const [proposedEndDate, setProposedEndDate] = useState('2026-12-07')
  const [auditObjectives, setAuditObjectives] = useState('')
  const [scopeSummary, setScopeSummary] = useState('')
  const [availabilityConfirmed, setAvailabilityConfirmed] = useState(false)
  const [noConflictsDeclared, setNoConflictsDeclared] = useState(false)

  const [isChangeModalOpen, setIsChangeModalOpen] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  // Read again after every save: a change of the team or the dates asks for the answers again.
  const [teamSteps, setTeamSteps] = useState<TeamSteps | null>(null)
  useEffect(() => {
    if (!plan) return
    let active = true
    getTeamSteps(plan.id).then((steps) => active && setTeamSteps(steps)).catch(() => undefined) // the server checks them again when the plan is sent
    return () => {
      active = false
    }
  }, [plan])
  const answerStep = async (action: () => Promise<TeamSteps>) => {
    setIsSaving(true)
    try {
      setTeamSteps(await action())
    } catch (error) {
      toast.error(planErrorMessage(error, t))
    } finally {
      setIsSaving(false)
    }
  }

  /** `quiet`: a colleague changed the plan while it is open here; the page stays where it is and keeps what is being edited. */
  const load = async (quiet = false) => {
      try {
        const data = await fetchAuditPlanById(planId || '', quiet)
        if (data) {
          const planTeam = await fetchPlanTeam(data.id, may('changeAuditTeam'))
        setPlan(data)
          const next = formOf(data, planTeam.members)
          const was = quiet && plan ? formOf(plan, savedTeam) : null
          const fill = <K extends keyof typeof next>(key: K, set: Dispatch<SetStateAction<(typeof next)[K]>>) =>
            set((mine) => (was ? keepMine(was[key], mine, next[key]) : next[key]))
          fill('team', setTeam)
        setSavedTeam(planTeam.members)
        setSavedConfirmed(planTeam.confirmed || (data.teamConfirmed ?? data.status !== 'Draft'))
        setConfirmation(planTeam.confirmedBy && planTeam.confirmedAt ? { by: planTeam.confirmedBy, at: planTeam.confirmedAt } : null)
        setTeamEvents(planTeam.events)
          fill('auditTrailNote', setAuditTrailNote)
          fill('agenda', setAgenda)
          fill('siteCode', setSiteCode)
          fill('siteName', setSiteName)
          fill('siteAddress', setSiteAddress)
          fill('onSitePersonnel', setOnSitePersonnel)
          fill('remoteEnabled', setRemoteEnabled)
          fill('remotePlatform', setRemotePlatform)
          fill('remoteNotes', setRemoteNotes)
          fill('travelNotes', setTravelNotes)
          fill('auditStage', setAuditStage)
          fill('proposedStartDate', setProposedStartDate)
          fill('proposedEndDate', setProposedEndDate)
          fill('auditObjectives', setAuditObjectives)
          fill('scopeSummary', setScopeSummary)
          fill('availabilityConfirmed', setAvailabilityConfirmed)
          fill('noConflictsDeclared', setNoConflictsDeclared)
          if (!quiet) {
            setActDate(data.proposedStartDate)
            setActAuditor(planTeam.members.find((m) => m.role === 'TEAM_LEADER')?.name ?? data.leadAuditor)
          }
        // Open the step the plan is actually on, instead of always starting at the team step.
          if (quiet) setValidationTick((tick) => tick + 1)
          else if (searchParams.get('tab') !== 'agenda') {
            const sent = Boolean(data.execution?.preparation?.planSentToClient)
            const teamDone = Boolean(planTeam.confirmed || (data.teamConfirmed ?? data.status !== 'Draft'))
            const agendaDone = (data.agendaActivities?.length ?? 0) > 0
            const siteDone = Boolean(
              (data.siteAllocation?.siteCode || data.siteCode || '').trim() &&
                (data.siteAllocation?.siteAddress || data.siteAddress || '').trim(),
            )
            setActiveStep(sent ? 4 : !teamDone ? 1 : !agendaDone ? 2 : !siteDone ? 3 : 4)
          }
        }
      } catch (error) {
        if (!quiet) toast.error(planErrorMessage(error, t))
      } finally {
        if (!quiet) setIsLoading(false)
      }
  }
  useEffect(() => {
    async function open() {
      setIsLoading(true)
      await load()
    }
    open()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planId])

  const teamMembers = useMemo(() => team.map(assignmentToTeamMember), [team])
  const leadAuditor = team.find((member) => member.role === 'TEAM_LEADER')?.name ?? ''

  const validationPlanId = plan?.id
  const validationKey = `${validationPlanId}|${teamSignature(team)}|${proposedStartDate}|${proposedEndDate}|${validationTick}`
  useEffect(() => {
    if (!validationPlanId) return
    let cancelled = false
    validateTeamSelection(validationPlanId, team, { startDate: proposedStartDate, endDate: proposedEndDate })
      .then((result) => {
        if (!cancelled) setValidation({ key: validationKey, result })
      })
      .catch(() => {
        if (!cancelled) setValidation({ key: validationKey, result: null })
      })
    return () => {
      cancelled = true
    }
  }, [validationKey, validationPlanId, team, proposedStartDate, proposedEndDate])
  const isValidating = validation?.key !== validationKey
  const teamCheck = validation?.result ?? null

  const showToast = (message: string, variant: 'success' | 'warning' = 'success') => {
    if (variant === 'warning') {
      toast.error(message)
    } else {
      toast.success(message)
    }
  }

  const updateTimesAndDuration = (start: string, end: string) => {
    setActStartTime(start)
    setActEndTime(end)
    const [sh, sm] = start.split(':').map(Number)
    const [eh, em] = end.split(':').map(Number)
    if (!Number.isNaN(sh) && !Number.isNaN(eh)) {
      const diff = (eh * 60 + (em || 0) - (sh * 60 + (sm || 0))) / 60
      if (diff > 0) setActDuration(Number(diff.toFixed(1)))
    }
  }

  const totalEffort = agenda.reduce((acc, cur) => acc + (cur.durationHours || 0), 0)

  /** Saves the plan; shows the service's message and returns false when the save is refused. */
  const persistPlan = async (overrides?: Partial<AuditPlan>): Promise<boolean> => {
    if (!plan) return false
    setIsSaving(true)
    try {
      const allTeamNames = teamMembers.filter((m) => m.role !== 'Observer').map((m) => m.name)
      const form: Partial<AuditPlan> = {
        stage: auditStage,
        proposedStartDate,
        proposedEndDate,
        auditTrailNote,
        auditObjectives,
        scopeSummary,
        totalEffortHours: totalEffort,
        siteCode,
        siteName,
        siteAddress,
        siteAllocation: {
          siteCode,
          siteName,
          onSitePersonnel: onSitePersonnel.length
            ? onSitePersonnel
            : allTeamNames.length
              ? allTeamNames
              : [leadAuditor],
          siteAddress,
        },
        remoteActivities: {
          enabled: remoteEnabled,
          activities: plan.remoteActivities?.activities || ['Document review'],
          platform: remotePlatform,
          notes: remoteNotes,
        },
        travelNotes: { details: travelNotes },
        teamDeclarations: { availabilityConfirmed, noConflictsDeclared },
        agendaActivities: agenda,
      }
      // Only what was changed here is sent, so what a colleague saved in the meantime stays.
      const changed = Object.fromEntries(Object.entries(form).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(plan[key as keyof AuditPlan])))
      const updated = await saveAuditPlan({ id: plan.id, planNumber: plan.planNumber, ...changed, ...overrides })
      setPlan(updated)
      return true
    } catch (error) {
      toast.error(planErrorMessage(error, t))
      return false
    } finally {
      setIsSaving(false)
    }
  }

  // Observers only watch, so they take no activity.
  const teamSize = Math.max(1, team.filter((member) => member.role !== 'OBSERVER').length)
  const draftActivity: AgendaActivity = {
    id: editingActivity?.id ?? '',
    date: actDate,
    startTime: actStartTime,
    endTime: actEndTime,
    activity: actTitle,
    auditors: [actAuditor],
    durationHours: actDuration,
  }
  // A whole-team activity at the same time goes on without the auditor who takes this one.
  const otherActivities = agenda
    .filter((a) => a.id !== draftActivity.id)
    .map((a) => (a.auditors.length > 1 && slotsOverlap(a, draftActivity) ? { ...a, auditors: a.auditors.filter((name) => name !== actAuditor) } : a))
  const timeError = (() => {
    if (actEndTime <= actStartTime) return t('cab.buildAuditPlan.clash.order')
    const clash = agendaClash(draftActivity, otherActivities, teamSize)
    if (!clash) return ''
    const reason = clash.reason === 'auditor' ? 'auditor' : teamSize === 1 ? 'one' : 'team'
    return t(`cab.buildAuditPlan.clash.${reason}`, {
      members: teamSize,
      name: actAuditor,
      activity: clash.other.activity,
      time: `${clash.other.startTime} – ${clash.other.endTime}`,
      interpolation: { escapeValue: false },
    })
  })()

  const handleSaveActivity = async (e: React.FormEvent) => {
    e.preventDefault()
    if (timeError) return showToast(timeError, 'warning')
    const nextAgenda = [...otherActivities, { ...draftActivity, id: draftActivity.id || `act-${Date.now()}` }].sort((a, b) =>
      `${a.date.slice(0, 10)} ${a.startTime}`.localeCompare(`${b.date.slice(0, 10)} ${b.startTime}`),
    )
    const previousAgenda = agenda
    setAgenda(nextAgenda)
    setIsActivityModalOpen(false)
    setEditingActivity(null)
    if (await persistPlan({ agendaActivities: nextAgenda })) {
      showToast(t('cab.buildAuditPlan.toast.activitySaved', 'Agenda activity saved.'))
    } else {
      setAgenda(previousAgenda)
    }
  }

  const handleImportTemplate = async () => {
    // Each audit stage has its own agenda.
    const team = teamMembers.map((m) => m.name)
    const template: AgendaActivity[] = agendaTemplate(auditStage, proposedStartDate, proposedEndDate).map((item, index) => ({
      id: `act-${Date.now()}-${index + 1}`,
      date: item.date,
      startTime: item.startTime,
      endTime: item.endTime,
      activity: t(`cab.buildAuditPlan.template.${item.key}`),
      auditors: item.who === 'team' && team.length ? team : [leadAuditor],
      durationHours: item.durationHours,
    }))
    const previousAgenda = agenda
    setAgenda(template)
    if (await persistPlan({ agendaActivities: template })) {
      showToast(t('cab.buildAuditPlan.toast.templateImported', { stage: auditStageLabel(t, auditStage) }))
    } else {
      setAgenda(previousAgenda)
    }
  }

  if (isLoading || !plan) {
    return (
      <CabLayout sidebarVariant="auditPlanning">
        <div className="flex flex-1 items-center justify-center p-12 text-neutral-400">
          {isLoading ? t('common.loading', 'Loading audit plan...') : t('stageReport.notFound')}
        </div>
      </CabLayout>
    )
  }

  const teamConfirmed = savedConfirmed && teamSignature(team) === teamSignature(savedTeam)
  const teamReady = Boolean(teamConfirmed && teamCheck?.canConfirm)

  // What the service holds for the plan, as opposed to what the form holds right now. The step bar
  // reports saved work, so a step is never marked completed before its work was stored.
  const savedSite = {
    code: plan.siteAllocation?.siteCode || plan.siteCode || '',
    name: plan.siteAllocation?.siteName || plan.siteName || '',
    address: plan.siteAllocation?.siteAddress || plan.siteAddress || '',
    personnel: plan.siteAllocation?.onSitePersonnel ?? [],
  }
  const savedSiteReady = Boolean(savedSite.code.trim() && savedSite.address.trim())
  const savedDeclarations = {
    availability: Boolean(plan.teamDeclarations?.availabilityConfirmed),
    conflicts: Boolean(plan.teamDeclarations?.noConflictsDeclared),
  }
  const planSent = Boolean(plan.execution?.preparation?.planSentToClient)
  const objected = plan.execution?.preparation?.clientResponse?.decision === 'objection'
  // A plan sent before these steps existed is not asked again.
  const asksTeam = Boolean(teamSteps && plan.leadAuditor && (teamSteps.teamApproval || !planSent || objected))
  const clientApproved = Boolean(plan.execution?.preparation?.planConfirmedByClient)
  /** The client approved the version that was sent: the service refuses plan edits from here on. */
  const viewOnly = !may('AUDIT_PLANNING')
  const locked = clientApproved || viewOnly
  // Saved before the rule, or left behind by a team that became smaller.
  const clashingIds = new Set(locked ? [] : agenda.filter((a) => agendaClash(a, agenda, teamSize)).map((a) => a.id))
  const savedAgendaReady = (plan.agendaActivities?.length ?? 0) > 0 && clashingIds.size === 0

  // Order-independent signature of what the form holds, so the bar can say whether it was saved.
  const agendaSignature = (items: AgendaActivity[]) =>
    items.map((item) => [
      item.date.slice(0, 10),
      item.startTime.slice(0, 5),
      item.endTime.slice(0, 5),
      item.activity.trim(),
      item.durationHours,
    ])
  const liveSignature = JSON.stringify({
    team: teamSignature(team),
    agenda: agendaSignature(agenda),
    site: [siteCode, siteName, siteAddress, savedSite.personnel.length ? onSitePersonnel : []],
    remote: [remoteEnabled, remotePlatform, remoteNotes],
    travel: travelNotes,
    declarations: [availabilityConfirmed, noConflictsDeclared],
    objectives: auditObjectives,
    scope: scopeSummary,
  })
  const savedSignature = JSON.stringify({
    team: teamSignature(savedTeam),
    agenda: agendaSignature(plan.agendaActivities ?? []),
    site: [savedSite.code, savedSite.name, savedSite.address, savedSite.personnel.length ? savedSite.personnel : []],
    remote: [plan.remoteActivities?.enabled ?? false, plan.remoteActivities?.platform || 'Microsoft Teams', plan.remoteActivities?.notes || ''],
    travel: plan.travelNotes?.details || '',
    declarations: [savedDeclarations.availability, savedDeclarations.conflicts],
    objectives: plan.auditObjectives || '',
    scope: plan.scopeSummary || '',
  })
  const hasUnsavedChanges = liveSignature !== savedSignature
  // Mirrors the artifact: the reason Send to client (and starting) is blocked, or null when sending is allowed.
  const sendBlockedReason = (() => {
    if (viewOnly) return t('memberAccess.viewOnlyShort')
    if (locked) return t('cab.buildAuditPlan.blocked.approved', 'The client approved this plan, so it can no longer be changed or sent again.')
    if (isValidating || !teamCheck) return t('cab.buildAuditPlan.blocked.checking', 'Checking the audit team.')
    if (!teamCheck.canConfirm) {
      const count = Math.max(teamCheck.blockingCount, 1)
      return t('cab.buildAuditPlan.blocked.issues', 'Sending and starting are blocked: the team has {{count}} blocking issue(s), such as a scheduling conflict.', { count })
    }
    if (!team.some((member) => member.role === 'TEAM_LEADER')) {
      return t('cab.buildAuditPlan.blocked.noLeader', 'Sending and starting are blocked: the team has no team leader.')
    }
    if (!teamConfirmed) {
      return t('cab.buildAuditPlan.blocked.notConfirmed', 'Sending and starting are blocked: the audit team is not confirmed.')
    }
    if (clashingIds.size) return t('cab.buildAuditPlan.clash.fix')
    if (asksTeam && teamSteps) {
      const named = (answer: string) => teamSteps.assignments.filter((a) => a.answer === answer).map((a) => a.name).join(', ')
      if (teamSteps.teamApproval?.status !== 'APPROVED') return t('memberAccess.blocked.TEAM_NOT_CONFIRMED')
      if (named('DECLINED')) return t('memberAccess.blocked.ASSIGNMENT_DECLINED', { names: named('DECLINED') })
      if (named('WAITING')) return t('memberAccess.blocked.ASSIGNMENT_WAITING', { names: named('WAITING') })
    }
    return null
  })()
  const agendaReady = agenda.length > 0
  const siteReady = Boolean(siteCode && siteAddress.trim())
  const declarationsReady = availabilityConfirmed && noConflictsDeclared

  const planReadyToSend = teamReady && savedAgendaReady && savedSiteReady && savedDeclarations.availability && savedDeclarations.conflicts
  const stepsMeta: WizardStepItem<BuildStep>[] = [
    { id: 1, label: t('cab.buildAuditPlan.steps.team', 'Audit team'), completed: teamReady, locked },
    { id: 2, label: t('cab.buildAuditPlan.steps.agenda', 'Agenda'), completed: savedAgendaReady, locked },
    { id: 3, label: t('cab.buildAuditPlan.steps.site', 'Site & logistics'), completed: savedSiteReady, locked },
    {
      id: 4,
      label: t('cab.buildAuditPlan.steps.review', 'Review & send'),
      // The step is done when the plan was sent, not when its data is complete: sending is the work.
      completed: planSent,
      locked,
      statusLabel: clientApproved
        ? t('cab.buildAuditPlan.stepState.approved', 'Approved by the client')
        : planSent
          ? t('cab.buildAuditPlan.stepState.sent', 'Sent to the client')
          : planReadyToSend
            ? t('cab.buildAuditPlan.stepState.readyToSend', 'Ready to send')
            : undefined,
    },
  ]

  return (
    <CabLayout sidebarVariant="auditPlanning" tourId="cab-build-audit-plan" tourSteps={tourSteps}>
      <PlanWatcher
        planId={plan.id}
        version={plan.updatedAt}
        onSteps={setTeamSteps}
        onChanged={async () => {
          if (!isSaving) await load(true)
        }}
      />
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
          <span className="font-medium text-neutral-700" dir="ltr">
            {plan.planNumber}
          </span>
        </nav>

        {/* Top Header */}
        <CabTourStep steps={tourSteps} stepId="build-plan-header">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <div className="flex items-center gap-3">
                <h1 className="text-[28px] font-bold leading-tight text-neutral-900">
                  {t('cab.buildAuditPlan.title', 'Build audit plan')}
                </h1>
                <AuditStatusBadge status={plan.status} />
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[13px] text-neutral-600">
                <span className="font-bold text-primary">{plan.planNumber}</span>
                <span>·</span>
                <span className="font-medium text-neutral-800">{plan.clientName}</span>
                <span>·</span>
                <span>{auditStageLabel(t, auditStage)}</span>
                <span>·</span>
                <span><bdi>{formatShortRange(proposedStartDate, proposedEndDate, auditDateLocale(i18n.language))}</bdi></span>
                <span>·</span>
                <span>{plan.applicationNumber}</span>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={async () => {
                  if (await persistPlan({ status: 'Draft' })) showToast(t('cab.buildAuditPlan.toast.draftSaved', 'Draft saved.'))
                }}
                disabled={isSaving || locked}
                title={clientApproved ? t('cab.buildAuditPlan.locked.title', 'The client approved this plan') : undefined}
                className="inline-flex h-11 items-center gap-2 rounded-[8px] border border-[#e2e2e2] bg-white px-4 text-[13px] font-medium text-neutral-700 transition hover:bg-neutral-50"
              >
                <span>{isSaving ? t('common.saving', 'Saving...') : t('cab.buildAuditPlan.saveDraft', 'Save as Draft')}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsChangeModalOpen(true)}
                disabled={locked}
                title={t('cab.buildAuditPlan.reschedule.tooltip', 'Reschedule plan')}
                className="inline-flex h-11 items-center gap-2 rounded-[8px] border border-[#e2e2e2] bg-white px-4 text-[13px] font-medium text-neutral-700 transition hover:bg-neutral-50"
              >
                <AppIcon icon={CalendarIcon} size={18} />
                <span>{t('cab.buildAuditPlan.reschedule.button', 'Reschedule')}</span>
              </button>
            </div>
          </div>
        </CabTourStep>

        {/* iCASCO Connected 4-Step Wizard Stepper */}
        <CabTourStep steps={tourSteps} stepId="build-plan-tabs">
          <IcascoConnectedStepper
            steps={stepsMeta}
            activeStep={activeStep}
            onSelectStep={setActiveStep}
            rightSlot={
              locked ? (
                <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-neutral-500">
                  <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <rect x="4" y="10" width="16" height="11" rx="2" />
                    <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                  </svg>
                  <span>{viewOnly ? t('memberAccess.viewOnlyShort') : t('cab.buildAuditPlan.locked.badge', 'Approved, read-only')}</span>
                </span>
              ) : hasUnsavedChanges ? (
                <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#b45309]">
                  <span className="size-2 rounded-full bg-[#f59e0b]" aria-hidden />
                  <span>{t('cab.buildAuditPlan.unsaved', 'Unsaved changes')}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#15803d]">
                  <CheckmarkSvg size={15} />
                  <span>{t('cab.buildAuditPlan.saved', 'Saved')}</span>
                </span>
              )
            }
          />
        </CabTourStep>

        {clientApproved && (
          <div role="status" className="rounded-[12px] border border-[#bbf7d0] bg-[#f0fdf4] p-4 text-[13px] text-[#166534]">
            <p className="font-bold">{t('cab.buildAuditPlan.locked.title', 'The client approved this plan')}</p>
            <p className="mt-1 text-[12px] leading-relaxed">
              {t(
                'cab.buildAuditPlan.locked.body',
                'The version that was sent is the approved version, so the team, agenda, site and declarations can no longer be changed. A change would have to go out as a new version and be approved again.',
              )}
            </p>
          </div>
        )}

        {plan.execution?.preparation?.clientResponse?.decision === 'objection' && (
          <div
            role="alert"
            className="rounded-[12px] border border-[#fecaca] bg-[#fef2f2] p-4 text-[13px] text-[#991b1b]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold text-[#b91c1c]">
                {plan.execution.preparation.clientResponse.objectionType === 'PLAN' ||
                !plan.execution.preparation.clientResponse.memberName
                  ? t('cab.buildAuditPlan.clientObjection.planTitle')
                  : t('cab.buildAuditPlan.clientObjection.memberTitle', {
                      member: plan.execution.preparation.clientResponse.memberName,
                    })}
              </p>
              {plan.execution.preparation.clientResponse.at && (
                <span className="text-[12px] text-[#b91c1c]">
                  <bdi>{new Date(plan.execution.preparation.clientResponse.at).toLocaleString(i18n.language)}</bdi>
                </span>
              )}
            </div>
            {plan.execution.preparation.clientResponse.reason && (
              <p dir="auto" className="mt-1.5 whitespace-pre-line text-start text-[#7f1d1d]">
                <span className="font-semibold">{t('cab.buildAuditPlan.clientObjection.reasonLabel')}:</span>{' '}
                {plan.execution.preparation.clientResponse.reason}
              </p>
            )}
            <p className="mt-2 text-[12px] text-[#991b1b]">
              {t('cab.buildAuditPlan.clientObjection.hint')}
            </p>
          </div>
        )}

        {asksTeam && teamSteps && (
          <PlanTeamSteps
            steps={teamSteps}
            me={access?.member?.id}
            chosen={savedConfirmed}
            mayApprove={may('approveTeam')}
            busy={isSaving}
            onTeam={(approved, note) => void answerStep(() => answerPlanTeam(plan.id, approved, note))}
            onAssignment={(answer, reason) => void answerStep(() => answerAssignment(plan.id, answer, reason))}
          />
        )}

        <RescheduleAuditPlanModal
          isOpen={isChangeModalOpen}
          startDate={proposedStartDate}
          endDate={proposedEndDate}
          onClose={() => setIsChangeModalOpen(false)}
          onConfirm={async (start, end, reason) => {
            const saved = await persistPlan({
              proposedStartDate: start,
              proposedEndDate: end,
              teamDeclarations: { availabilityConfirmed: false, noConflictsDeclared },
              events: [...(plan.events ?? []), createPlanEvent('plan.rescheduled', reason)],
            })
            if (!saved) return
            setProposedStartDate(start)
            setProposedEndDate(end)
            setAvailabilityConfirmed(false)
            setIsChangeModalOpen(false)
            showToast(t('cab.buildAuditPlan.toast.rescheduled', 'Audit plan rescheduled.'))
          }}
        />

        {activeStep === 1 && (
          <BuildPlanTeamStep
            planId={plan.id}
            startDate={proposedStartDate}
            endDate={proposedEndDate}
            team={team}
            onChangeTeam={setTeam}
            validation={teamCheck}
            validationFailed={!isValidating && !teamCheck}
            isValidating={isValidating}
            confirmed={teamConfirmed}
            unsaved={teamSignature(team) !== teamSignature(savedTeam)}
            confirmation={confirmation}
            readOnly={locked || plan.status === 'Completed' || !may('changeAuditTeam')}
            auditTrailNote={auditTrailNote}
            events={teamEvents}
            refreshKey={validationTick}
            onChangeAuditTrailNote={setAuditTrailNote}
            onRequestException={async (issue, justification) => {
              try {
                await requestTeamException({
                  auditPlanId: plan.id,
                  personId: issue.personId,
                  issueCode: issue.code,
                  justification,
                  issueText: issue.message,
                })
                setTeamEvents(await listTeamEvents({ auditPlanId: plan.id }))
                setValidationTick((tick) => tick + 1)
                showToast(t('cab.auditPlanning.team.exception.requested', 'Exception requested. A CAB admin will review it.'))
                return true
              } catch (error) {
                toast.error(
                  error instanceof TeamSelectionError ? error.message : t('cab.auditPlanning.team.error', 'The team action failed. Try again.'),
                )
                return false
              }
            }}
            onDecideException={async (exceptionId, decision, notes) => {
              try {
                await decideTeamException(exceptionId, decision, notes)
                setTeamEvents(await listTeamEvents({ auditPlanId: plan.id }))
                setValidationTick((tick) => tick + 1)
                showToast(
                  decision === 'approve'
                    ? t('cab.auditPlanning.team.exceptions.approved', 'Exception approved.')
                    : t('cab.auditPlanning.team.exceptions.rejected', 'Exception rejected.'),
                )
                return true
              } catch (error) {
                toast.error(
                  error instanceof TeamSelectionError ? error.message : t('cab.auditPlanning.team.error', 'The team action failed. Try again.'),
                )
                return false
              }
            }}
            onConfirmTeam={async () => {
              try {
                const result = await confirmPlanTeam(
                  plan.id,
                  team.map(({ personId, name, role }) => ({ personId, name, role })),
                  auditTrailNote.trim() || undefined,
                )
                setTeam(result.members)
                setSavedTeam(result.members)
                setSavedConfirmed(true)
                setConfirmation(result.confirmedBy && result.confirmedAt ? { by: result.confirmedBy, at: result.confirmedAt } : null)
                setTeamEvents(result.events)
                setOnSitePersonnel(result.members.filter((member) => member.role !== 'OBSERVER').map((member) => member.name))
                const refreshed = await fetchAuditPlanById(plan.id)
                if (refreshed) {
                  setPlan(refreshed)
                  setAvailabilityConfirmed(Boolean(refreshed.teamDeclarations?.availabilityConfirmed))
                  setNoConflictsDeclared(Boolean(refreshed.teamDeclarations?.noConflictsDeclared))
                }
                setActiveStep(2)
                showToast(t('cab.auditPlanning.team.panel.confirmed', 'Audit team confirmed. The CAB and the assigned people were notified.'))
              } catch (error) {
                toast.error(
                  error instanceof TeamSelectionError ? error.message : t('cab.auditPlanning.team.error', 'The team action failed. Try again.'),
                )
              }
            }}
          />
        )}

        {activeStep === 2 && (
          <CabTourStep steps={tourSteps} stepId="build-plan-agenda-table">
            <section className="rounded-[12px] border border-[#ececec] bg-white p-5 shadow-none">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-[16px] font-bold text-neutral-900">{t('cab.buildAuditPlan.agenda.title', 'Audit agenda')}</h2>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingActivity(null)
                      setActTitle('')
                      // The next activity starts when the last one ends.
                      const last = agenda.at(-1)
                      const start = last?.endTime ?? '09:00'
                      setActDate(last?.date ?? proposedStartDate)
                      setActDuration(1)
                      updateTimesAndDuration(start, `${String(Math.min(23, Number(start.slice(0, 2)) + 1)).padStart(2, '0')}${start.slice(2)}`)
                      setActAuditor(leadAuditor)
                      setIsActivityModalOpen(true)
                    }}
                    className="inline-flex h-10 items-center gap-1.5 rounded-[8px] bg-[#1236a3] px-4 text-[13px] font-semibold text-white transition hover:bg-[#0e2a80] disabled:cursor-not-allowed disabled:opacity-50"
                    disabled={locked}
                  >
                    <span>+</span>
                    <span>{t('cab.buildAuditPlan.agenda.add', 'Add activity')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleImportTemplate}
                    disabled={locked}
                    className="inline-flex h-10 items-center gap-1.5 rounded-[8px] border border-[#e2e2e2] bg-white px-4 text-[13px] font-medium text-neutral-700 transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <span>{t('cab.buildAuditPlan.agenda.importTemplate', 'Import template')}</span>
                  </button>
                </div>
              </div>

              <AgendaActivityModal
                isOpen={isActivityModalOpen}
                isEditing={Boolean(editingActivity)}
                planNumber={plan.planNumber}
                auditStage={auditStage}
                title={actTitle}
                date={actDate}
                startTime={actStartTime}
                endTime={actEndTime}
                zone={zoneLabel(plan.timezone, plan.proposedStartDate)}
                auditor={actAuditor}
                duration={actDuration}
                timeError={timeError}
                teamMembers={teamMembers}
                onChangeTitle={setActTitle}
                onChangeDate={setActDate}
                onChangeTimes={updateTimesAndDuration}
                onChangeAuditor={setActAuditor}
                onChangeDuration={setActDuration}
                onDelete={
                  editingActivity
                    ? async () => {
                        const next = agenda.filter((a) => a.id !== editingActivity.id)
                        setAgenda(next)
                        setIsActivityModalOpen(false)
                        await persistPlan({ agendaActivities: next })
                      }
                    : undefined
                }
                onClose={() => setIsActivityModalOpen(false)}
                onSubmit={handleSaveActivity}
              />

              {clashingIds.size > 0 && (
                <p role="alert" className="mb-3 rounded-[8px] border border-error-100 bg-error-50 px-3.5 py-2.5 text-[13px] font-medium text-error-700">
                  {t('cab.buildAuditPlan.clash.fix')}
                </p>
              )}
              <div className="overflow-x-auto rounded-[8px] border border-[#ececec]">
                <table className="w-full border-collapse text-start text-[14px]">
                  <thead>
                    <tr className="bg-[#1236a3] text-white">
                      <th className="w-12 p-3.5 text-start text-[13px] font-medium">#</th>
                      <th className="p-3.5 text-start text-[13px] font-medium">{t('cab.buildAuditPlan.agenda.columns.date', 'Date')}</th>
                      <th className="p-3.5 text-start text-[13px] font-medium">{t('cab.buildAuditPlan.agenda.columns.time', { zone: zoneLabel(plan.timezone, plan.proposedStartDate) })}</th>
                      <th className="p-3.5 text-start text-[13px] font-medium">{t('cab.buildAuditPlan.agenda.columns.activity', 'Activity')}</th>
                      <th className="p-3.5 text-start text-[13px] font-medium">{t('cab.buildAuditPlan.agenda.columns.auditors', 'Auditor(s)')}</th>
                      <th className="p-3.5 text-start text-[13px] font-medium">{t('cab.buildAuditPlan.agenda.columns.duration', 'Duration')}</th>
                      <th className="w-12 p-3.5 text-end text-[13px] font-medium" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f0f0f0]">
                    {agenda.map((item, idx) => (
                      <tr key={item.id} className={cn('transition-colors hover:bg-[#e8edfc]/40', idx % 2 === 1 ? 'bg-[#f9fafc]' : 'bg-white')}>
                        <td className="px-3.5 py-3 text-[13px] text-neutral-400">{idx + 1}</td>
                        <td className="px-3.5 py-3 text-[14px] font-medium text-neutral-800"><bdi>{formatIcascoDate(item.date, auditDateLocale(i18n.language))}</bdi></td>
                        <td className={cn('px-3.5 py-3 text-[13px]', clashingIds.has(item.id) ? 'font-semibold text-error-700' : 'text-neutral-600')}>{item.startTime} – {item.endTime}</td>
                        <td className="px-3.5 py-3 text-[14px] font-medium text-neutral-900">{item.activity}</td>
                        <td className="px-3.5 py-3 text-[13px] text-neutral-700">{item.auditors.join(', ')}</td>
                        <td className="px-3.5 py-3 text-[13px] font-semibold text-neutral-800">{item.durationHours.toFixed(1)} {t('cab.buildAuditPlan.agenda.hoursShort', 'h')}</td>
                        <td className="px-3.5 py-3 text-end">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingActivity(item)
                              setActDate(item.date)
                              setActStartTime(item.startTime)
                              setActEndTime(item.endTime)
                              setActTitle(item.activity)
                              setActAuditor(item.auditors[0] || leadAuditor)
                              setActDuration(item.durationHours)
                              setIsActivityModalOpen(true)
                            }}
                            className="inline-flex size-8 items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 disabled:cursor-not-allowed disabled:opacity-40"
                            disabled={locked}
                          >
                            <AppIcon icon={MoreIcon} size={18} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-[#ececec] bg-[#f8fafc] font-bold text-neutral-900">
                      <td colSpan={5} className="p-3.5 text-start text-[14px]">
                        {t('cab.buildAuditPlan.agenda.total', 'Total (reviewed duration: {{code}})', { code: plan.reviewedDurationCode || '' })}
                      </td>
                      <td className="p-3.5 text-start text-[14px] text-[#1236a3]">{totalEffort.toFixed(1)} {t('cab.buildAuditPlan.agenda.hoursShort', 'h')}</td>
                      <td className="p-3.5" />
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div className="mt-5 flex justify-end border-t border-[#f0f0f0] pt-4">
                <button
                  type="button"
                  onClick={async () => {
                    if (agenda.length === 0) {
                      showToast(t('cab.buildAuditPlan.warn.addActivityBeforeContinue', 'Please add at least one agenda activity before continuing.'), 'warning')
                      return
                    }
                    if (clashingIds.size) return showToast(t('cab.buildAuditPlan.clash.fix'), 'warning')
                    if (!(await persistPlan())) return
                    setActiveStep(3)
                    showToast(t('cab.buildAuditPlan.toast.agendaSaved', 'Agenda saved. Moving to Site & logistics.'))
                  }}
                  className="h-10 rounded-[8px] bg-[#1236a3] px-5 text-[13px] font-semibold text-white transition hover:bg-[#0e2a80] disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={locked}
                >
                  {t('cab.buildAuditPlan.agenda.continue', 'Save & continue to Site & logistics →')}
                </button>
              </div>
            </section>
          </CabTourStep>
        )}

        {activeStep === 3 && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            {/* Site Allocation Card with Edit / Save toggle */}
            <section className="space-y-4 rounded-[12px] border border-[#ececec] bg-white p-5 shadow-none">
              <div className="flex items-center justify-between border-b border-[#ececec] pb-2.5">
                <div className="flex items-center gap-2">
                  <h3 className="text-[16px] font-bold text-neutral-900">{t('cab.buildAuditPlan.site.title', 'Site allocation')}</h3>
                  <span className="rounded-[4px] bg-[#e8edfc] px-2.5 py-0.5 text-[11px] font-semibold text-[#1236a3]">
                    1 site
                  </span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    if (isEditingSite) {
                      if (!(await persistPlan())) return
                      showToast(t('cab.buildAuditPlan.toast.siteSaved', 'Site allocation saved.'))
                    }
                    setIsEditingSite((prev) => !prev)
                  }}
                  disabled={locked}
                  className="text-[13px] font-semibold text-[#1236a3] hover:underline disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {isEditingSite ? t('common.save', 'Save') : t('common.edit', 'Edit')}
                </button>
              </div>

              <div className="space-y-3 text-[13px]">
                <div>
                  <label className="mb-1 block font-medium text-neutral-700">{t('cab.buildAuditPlan.site.code', 'Site code *')}</label>
                  <input
                    type="text"
                    value={siteCode}
                    disabled={!isEditingSite}
                    onChange={(e) => setSiteCode(e.target.value)}
                    className="h-11 w-full rounded-[8px] border border-[#e2e2e2] bg-white px-3 text-[14px] disabled:bg-[#f9fafc] disabled:text-neutral-600 focus:border-[#1236a3] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-neutral-700">{t('cab.buildAuditPlan.site.name', 'Site name *')}</label>
                  <input
                    type="text"
                    value={siteName}
                    disabled={!isEditingSite}
                    onChange={(e) => setSiteName(e.target.value)}
                    className="h-11 w-full rounded-[8px] border border-[#e2e2e2] bg-white px-3 text-[14px] disabled:bg-[#f9fafc] disabled:text-neutral-600 focus:border-[#1236a3] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-neutral-700">{t('cab.buildAuditPlan.site.personnel', 'On-site personnel')}</label>
                  {isEditingSite ? (
                    <div className="space-y-2 rounded-[8px] border border-[#e2e2e2] bg-white p-2.5">
                      <div className="flex flex-wrap gap-1.5">
                        {onSitePersonnel.map((person) => (
                          <span
                            key={person}
                            className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#e8edfc] px-2.5 py-1 text-[12px] font-medium text-[#1236a3]"
                          >
                            <span>{person}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setOnSitePersonnel((prev) => prev.filter((p) => p !== person))
                              }
                              className="font-bold text-[#1236a3] hover:text-error-600"
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                      <SelectField
                        value=""
                        placeholder={t('cab.buildAuditPlan.site.addAuditor', '+ Add on-site auditor')}
                        onChange={(val) => {
                          if (val && !onSitePersonnel.includes(val)) {
                            setOnSitePersonnel((prev) => [...prev, val])
                          }
                        }}
                        options={auditors.filter(
                          (a) => !onSitePersonnel.includes(a.name),
                        ).map((a) => ({ value: a.name, label: `${a.name} (${a.role})` }))}
                        className="h-9"
                      />
                    </div>
                  ) : (
                    <p className="rounded-[8px] border border-[#f0f0f0] bg-[#f9fafc] px-3 py-2.5 text-[13px] font-medium text-neutral-800">
                      {onSitePersonnel.length
                        ? onSitePersonnel.join(', ')
                        : teamMembers.map((m) => m.name).join(', ')}
                    </p>
                  )}
                </div>
                <div>
                  <label className="mb-1 block font-medium text-neutral-700">{t('cab.buildAuditPlan.site.address', 'Site address *')}</label>
                  <textarea
                    value={siteAddress}
                    disabled={!isEditingSite}
                    onChange={(e) => setSiteAddress(e.target.value)}
                    rows={3}
                    className="w-full rounded-[8px] border border-[#e2e2e2] bg-white p-3 text-[13px] disabled:bg-[#f9fafc] disabled:text-neutral-600 focus:border-[#1236a3] focus:outline-none"
                  />
                </div>
              </div>
            </section>

            {/* Remote Activities Card with Edit / Save + Include remote toggle */}
            <section className="space-y-4 rounded-[12px] border border-[#ececec] bg-white p-5 shadow-none">
              <div className="flex items-center justify-between border-b border-[#ececec] pb-2.5">
                <h3 className="text-[16px] font-bold text-neutral-900">{t('cab.buildAuditPlan.remote.title', 'Remote activities')}</h3>
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-[12px] text-neutral-500">{t('cab.buildAuditPlan.remote.include', 'Include remote')}</span>
                    <Toggle
                      size="sm"
                      checked={remoteEnabled}
                      onChange={(next) => {
                        setRemoteEnabled(next)
                        if (next) setIsEditingRemote(true)
                      }}
                      aria-label={t('cab.buildAuditPlan.remote.include', 'Include remote')}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      if (isEditingRemote) {
                        if (!(await persistPlan())) return
                        showToast(t('cab.buildAuditPlan.toast.remoteSaved', 'Remote activities saved.'))
                      }
                      setIsEditingRemote((prev) => !prev)
                    }}
                    disabled={locked}
                    className="text-[13px] font-semibold text-[#1236a3] hover:underline disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {isEditingRemote ? t('common.save', 'Save') : t('common.edit', 'Edit')}
                  </button>
                </div>
              </div>
              <div className="space-y-3 text-[13px]">
                <div>
                  <label className="mb-1 block font-medium text-neutral-700">{t('cab.buildAuditPlan.remote.platform', 'ICT Platform')}</label>
                  <SelectField
                    value={remotePlatform}
                    onChange={setRemotePlatform}
                    disabled={!isEditingRemote && !remoteEnabled}
                    options={['Microsoft Teams', 'Zoom', 'Google Meet']}
                    className="h-11"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-neutral-700">
                    {t('cab.buildAuditPlan.remote.notes', 'Remote audit notes (IAF MD 4)')}
                  </label>
                  <textarea
                    value={remoteNotes}
                    disabled={!isEditingRemote && !remoteEnabled}
                    onChange={(e) => setRemoteNotes(e.target.value)}
                    rows={4}
                    placeholder={t('cab.buildAuditPlan.remote.placeholder', 'Specify ICT tools, connectivity check, and confidentiality agreements...')}
                    className="w-full rounded-[8px] border border-[#e2e2e2] bg-white p-3 text-[13px] disabled:bg-[#f9fafc] disabled:text-neutral-600 focus:border-[#1236a3] focus:outline-none"
                  />
                </div>
              </div>
            </section>

            {/* Travel & Logistics Card with Edit / Save toggle */}
            <section className="space-y-4 rounded-[12px] border border-[#ececec] bg-white p-5 shadow-none">
              <div className="flex items-center justify-between border-b border-[#ececec] pb-2.5">
                <h3 className="text-[16px] font-bold text-neutral-900">{t('cab.buildAuditPlan.travel.title', 'Travel notes')}</h3>
                <button
                  type="button"
                  onClick={async () => {
                    if (isEditingTravel) {
                      if (!(await persistPlan())) return
                      showToast(t('cab.buildAuditPlan.toast.travelSaved', 'Travel & logistics saved.'))
                    }
                    setIsEditingTravel((prev) => !prev)
                  }}
                  disabled={locked}
                  className="text-[13px] font-semibold text-[#1236a3] hover:underline disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {isEditingTravel ? t('common.save', 'Save') : t('common.edit', 'Edit')}
                </button>
              </div>
              <div className="space-y-3 text-[13px]">
                <label className="block font-medium text-neutral-700">
                  {t('cab.buildAuditPlan.travel.notes', 'Travel, accommodation & site entry notes')}
                </label>
                <textarea
                  value={travelNotes}
                  disabled={!isEditingTravel}
                  onChange={(e) => setTravelNotes(e.target.value)}
                  rows={6}
                  placeholder={t('cab.buildAuditPlan.travel.placeholder', 'Record flight/transport arrangements, PPE requirements, and arrival instructions...')}
                  className="w-full rounded-[8px] border border-[#e2e2e2] bg-white p-3 text-[13px] disabled:bg-[#f9fafc] disabled:text-neutral-600 focus:border-[#1236a3] focus:outline-none"
                />
              </div>
                {!viewOnly && <CanRead need="QUOTATIONS_TRAVEL">
                  <AuditTravelCostsPanel
                    siteName={siteName}
                    siteAddress={siteAddress}
                    country={plan.country}
                    teamNames={teamMembers.map((member) => member.name)}
                    firstDay={proposedStartDate}
                    lastDay={proposedEndDate}
                    remoteEnabled={remoteEnabled}
                    saved={plan.travelEstimate}
                    onSave={async (travelEstimate) => {
                      // The notes carry the policy-based costs; hand-written notes stay below them.
                      const details = travelNotesFromEstimate(travelEstimate, travelNotes, t, i18n.language)
                      setPlan(await saveAuditPlan({ id: plan.id, travelEstimate, travelNotes: { details } }))
                      setTravelNotes(details)
                    }}
                  />
                </CanRead>}
            </section>

            <div className="flex justify-end lg:col-span-3">
              <button
                type="button"
                onClick={async () => {
                  if (!siteCode.trim() || !siteAddress.trim()) {
                    showToast(t('cab.buildAuditPlan.warn.siteBeforeContinue', 'Please complete site code and site address before continuing.'), 'warning')
                    return
                  }
                  if (!(await persistPlan())) return
                  setActiveStep(4)
                  showToast(t('cab.buildAuditPlan.toast.siteLogisticsSaved', 'Site & logistics saved. Moving to Review & send.'))
                }}
                className="h-10 rounded-[8px] bg-[#1236a3] px-5 text-[13px] font-semibold text-white transition hover:bg-[#0e2a80] disabled:cursor-not-allowed disabled:opacity-50"
                disabled={locked}
              >
                {t('cab.buildAuditPlan.site.continue', 'Save & continue to Review & send →')}
              </button>
            </div>
          </div>
        )}

        {activeStep === 4 && (
          <BuildPlanReviewStep
            plan={plan}
            readOnly={locked}
            tourSteps={tourSteps}
            auditStage={auditStage}
            proposedStartDate={proposedStartDate}
            proposedEndDate={proposedEndDate}
            leadAuditor={leadAuditor}
            teamMembers={teamMembers}
            siteCode={siteCode}
            auditObjectives={auditObjectives}
            scopeSummary={scopeSummary}
            availabilityConfirmed={availabilityConfirmed}
            noConflictsDeclared={noConflictsDeclared}
            teamReady={teamReady}
            agendaReady={agendaReady}
            siteReady={siteReady}
            declarationsReady={declarationsReady}
            sendBlockedReason={sendBlockedReason}
            onGoToStep={setActiveStep}
            onPlanChanged={setPlan}
            onStartExecution={async () => {
              if (!teamReady || !agendaReady || !siteReady || !declarationsReady) {
                showToast(t('cab.buildAuditPlan.warn.completeAllFirst', 'Complete Audit team, Agenda, Site & logistics, and Team declarations first.'), 'warning')
                return
              }
              if (!viewOnly && !(await persistPlan())) return
              navigate(cabAuditExecutionPath(plan.planNumber))
            }}
            onOpenChangeModal={() => setIsChangeModalOpen(true)}
            onChangeObjectives={setAuditObjectives}
            onChangeScope={setScopeSummary}
            onChangeAvailability={setAvailabilityConfirmed}
            onChangeNoConflicts={setNoConflictsDeclared}
            onChangeTimezone={async (timezone) => {
              try {
                setPlan(await saveAuditPlan({ id: plan.id, timezone }))
              } catch (error) {
                toast.error(planErrorMessage(error, t))
              }
            }}
            onSaveDraft={async () => {
              if (await persistPlan({ status: 'Draft' })) showToast(t('cab.buildAuditPlan.toast.draftSaved', 'Draft saved.'))
            }}
            onSendToClient={async () => {
              if (!teamReady) {
                showToast(t('cab.buildAuditPlan.warn.confirmTeam', 'Please confirm the audit team first.'), 'warning')
                return
              }
              if (!agendaReady) {
                showToast(t('cab.buildAuditPlan.warn.addActivity', 'Please add at least one agenda activity first.'), 'warning')
                return
              }
              if (!siteReady) {
                showToast(t('cab.buildAuditPlan.warn.completeSite', 'Please complete site & logistics details first.'), 'warning')
                return
              }
              if (!declarationsReady) {
                showToast(t('cab.buildAuditPlan.warn.confirmDeclarations', 'Please confirm all team declarations before sending.'), 'warning')
                return
              }
              // The CAB's audit plan gate: Stage 1, Stage 2 and recertification need an active agreement.
              const gate = plan.organizationId
                ? await evaluateAgreementGate(plan.organizationId, auditStage).catch(() => null)
                : null
              const missingAgreement = Boolean(gate && !gate.satisfied)
              if (missingAgreement && gate?.mode === 'block') {
                showToast(t('cab.auditPlanning.gate.sendBlocked', 'The plan was not sent: the client has no active certification agreement.'), 'warning')
                return
              }
              const sent = await persistPlan({
                status: 'Planned',
                events: [...(plan.events ?? []), createPlanEvent('plan.sent')],
                // The audit file is the auditors'; the service itself records that the plan was sent.
                ...(may('runAudit') && { execution: {
                  ...plan.execution,
                  preparation: {
                    ...plan.execution.preparation,
                    agreementActive: gate?.active ?? plan.execution.preparation.agreementActive,
                    agreementId: gate?.agreement || plan.execution.preparation.agreementId,
                    planSentToClient: true,
                    // Sending only hands the plan to the client; the status stays
                    // "pending client" until the client confirms it (phase 2).
                    // Re-sending (e.g. after a reschedule) voids the client's
                    // previous decision, so they decide on the latest version.
                    planConfirmedByClient: false,
                    clientResponse: null,
                    declarationsCompleted: true,
                  },
                } }),
              })
              if (!sent) return
              showToast(t('cab.buildAuditPlan.toast.sent', 'Audit plan sent to client.'))
              if (missingAgreement) {
                showToast(t('cab.auditPlanning.gate.sentWithWarning', 'The plan was sent, but the client has no active certification agreement.'), 'warning')
              }
            }}
          />
        )}
      </main>
    </CabLayout>
  )
}
