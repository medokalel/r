import { LinkedText } from '@/components/ui/LinkedText'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import { AccreditationHeader } from '@/components/dashboard/AccreditationHeader'
import { AppIcon, CalendarIcon } from '@/components/icons'
import { AppLayout } from '@/components/layout/AppLayout'
import {
  confirmClientAuditPlan,
  getClientAuditPlan,
  getClientPlanObjection,
  getPlanConfirmation,
  objectToClientAuditPlan,
} from '@/lib/api/clientAuditsApi'
import {
  ClientPlanDecisionDialog,
  type ClientPlanDecisionMode,
} from '@/components/dashboard/ClientPlanDecisionDialog'
import type { AuditPlan } from '@/lib/api/cabAuditPlanningApi'
import {
  getClientExecutionSummary,
  getClientReportAcknowledgement,
  getClientReportStatus,
  type ClientAttendee,
} from '@/lib/clientAuditResults'
import { clientAuditReportPath, ROUTES } from '@/lib/routes'
import { zoneLabel } from '@/lib/timeZone'
import { cn } from '@/lib/utils'
import { StandardChip } from '@/components/ui/StandardChip'

function formatAuditDate(value: string, language: string): string {
  const date = new Date(`${value}T00:00:00`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat(language, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[12px] text-neutral-500">{label}</dt>
      <dd dir="auto" className="mt-0.5 text-start text-[14px] font-medium text-neutral-900">{value}</dd>
    </div>
  )
}

function AttendanceList({ attendees }: { attendees: ClientAttendee[] }) {
  const { t } = useTranslation()
  if (attendees.length === 0) {
    return <p className="text-[13px] text-neutral-500">{t('clientAuditResults.plan.noAttendance', 'No attendance recorded.')}</p>
  }
  return (
    <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {attendees.map((a) => (
        <li key={a.id} className="rounded-[10px] border border-[#eef0f4] px-4 py-2.5">
          <p dir="auto" className="text-start text-[13px] font-medium text-neutral-900">{a.name}</p>
          <p dir="auto" className="text-start text-[12px] text-neutral-500">
            {[a.position, t(`clientAuditResults.plan.organization.${a.organization}`, a.organization)].filter(Boolean).join(' · ')}
            {a.attendedRemotely ? ` · ${t('clientAuditResults.plan.remote', 'Remote')}` : ''}
          </p>
        </li>
      ))}
    </ul>
  )
}

function HeldBadge({ held }: { held: boolean }) {
  const { t } = useTranslation()
  return (
    <span
      className={cn(
        'self-start rounded-full px-3 py-0.5 text-[12px] font-medium',
        held ? 'bg-[#e7f6ec] text-[#1e7e34]' : 'bg-[#f3f4f6] text-neutral-600',
      )}
    >
      {held ? t('clientAuditResults.plan.held', 'Held') : t('clientAuditResults.plan.notHeld', 'Not held yet')}
    </span>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-[16px] border border-[#ececec] bg-white p-5">
      <h2 className="text-[16px] font-semibold text-neutral-900">{title}</h2>
      {children}
    </section>
  )
}

export function ClientAuditPlanPage() {
  const { t, i18n } = useTranslation()
  const { planId } = useParams<{ planId: string }>()
  const [plan, setPlan] = useState<AuditPlan | null>(null)
  const [loading, setLoading] = useState(true)
  const [decisionMode, setDecisionMode] = useState<ClientPlanDecisionMode | null>(null)

  useEffect(() => {
    let cancelled = false
    getClientAuditPlan(planId ?? '')
      .then((result) => {
        if (!cancelled) setPlan(result)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [planId])

  const confirmation = plan ? getPlanConfirmation(plan) : null
  const objection = plan ? getClientPlanObjection(plan) : null
  const execution = plan ? getClientExecutionSummary(plan) : null
  const reportStatus = plan ? getClientReportStatus(plan) : 'notIssued'
  const reportAck = plan ? getClientReportAcknowledgement(plan) : null

  const applyDecision = (updated: AuditPlan | null) => {
    if (updated) setPlan(updated)
    setDecisionMode(null)
  }

  return (
    <AppLayout>
      <AccreditationHeader titleKey="clientAudits.plan.pageTitle" />
      <div className="flex min-w-0 flex-1 flex-col gap-5 overflow-x-hidden overflow-y-auto p-3 sm:p-5">
        <Link
          to={ROUTES.audits}
          className="self-start text-[14px] font-medium text-primary hover:underline"
        >
          {t('clientAudits.plan.backToAudits')}
        </Link>

        {loading ? (
          <div className="flex flex-col gap-4">
            {[0, 1, 2].map((key) => (
              <div
                key={key}
                className="h-[160px] animate-pulse rounded-[16px] border border-[#ececec] bg-white"
              />
            ))}
          </div>
        ) : !plan ? (
          <div className="flex flex-col items-center gap-2 rounded-[16px] border border-dashed border-[#d7dce5] bg-white px-6 py-16 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-[#eef2fd] text-primary">
              <AppIcon icon={CalendarIcon} size={26} />
            </span>
            <p className="text-[16px] font-semibold text-neutral-900">
              {t('clientAudits.plan.notFoundTitle')}
            </p>
            <p className="max-w-md text-[13px] text-neutral-500">
              {t('clientAudits.plan.notFoundSubtitle')}
            </p>
          </div>
        ) : (
          <>
            <div
              className={cn(
                'rounded-[12px] border px-4 py-3 text-[13px] font-medium',
                confirmation === 'confirmed' && 'border-[#bbe5c8] bg-[#e7f6ec] text-[#1e7e34]',
                confirmation === 'objected' && 'border-[#fecaca] bg-[#fef2f2] text-[#b91c1c]',
                confirmation === 'pending' && 'border-[#fde68a] bg-[#fffbeb] text-[#92400e]'
              )}
            >
              {confirmation === 'objected'
                ? objection?.objectionType === 'PLAN' || !objection?.memberName
                  ? t('clientAudits.plan.banner.objectedPlan')
                  : t('clientAudits.plan.banner.objected', {
                      member: objection.memberName,
                    })
                : t(`clientAudits.plan.banner.${confirmation ?? 'pending'}`)}
              {confirmation === 'objected' && objection?.reason && (
                <span dir="auto" className="mt-1 block text-start text-[12px] font-normal">
                  {t('clientAudits.plan.objectionReason')}: {objection.reason}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {confirmation !== 'confirmed' && (
                <button
                  type="button"
                  onClick={() => setDecisionMode('confirm')}
                  className="h-10 rounded-[8px] bg-primary px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0f2d8a]"
                >
                  {t('clientAudits.plan.confirm.confirmButton')}
                </button>
              )}
              {confirmation !== 'objected' && (
                <button
                  type="button"
                  onClick={() => setDecisionMode('objection')}
                  className="h-10 rounded-[8px] border border-[#fecaca] bg-white px-5 text-[13px] font-semibold text-[#b91c1c] transition-colors hover:bg-[#fef2f2]"
                >
                  {t('clientAudits.plan.confirm.objectButton')}
                </button>
              )}
            </div>

            <section className="flex flex-col gap-5 rounded-[16px] border border-[#ececec] bg-white p-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[18px] font-semibold text-neutral-900">
                  {plan.planNumber}
                </span>
                {plan.standards.map((standard) => (
                  <StandardChip key={standard} name={standard} />
                ))}
              </div>
              <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Fact label={t('clientAudits.plan.fields.auditType')} value={plan.stage} />
                <Fact
                  label={t('clientAudits.plan.fields.dates')}
                  value={
                    // Explicit page direction: the Fact value wrapper is dir="auto",
                    // and isolated <bdi> dates give it no strong characters, which
                    // would resolve LTR and put the start date on the left in Arabic.
                    <span dir={i18n.dir()}>
                      <bdi>{formatAuditDate(plan.proposedStartDate, i18n.language)}</bdi>
                      {' - '}
                      <bdi>{formatAuditDate(plan.proposedEndDate, i18n.language)}</bdi>
                    </span>
                  }
                />
                <Fact label={t('clientAudits.plan.fields.site')} value={plan.siteName} />
                <Fact label={t('clientAudits.plan.fields.leadAuditor')} value={plan.leadAuditor} />
                <Fact
                  label={t('clientAudits.plan.fields.auditTeam')}
                  value={plan.teamMembers.map((member) => member.name).join(', ')}
                />
                <Fact
                  label={t('clientAudits.plan.fields.remoteActivities')}
                  value={
                    plan.remoteActivities.enabled
                      ? t('clientAudits.plan.remoteYes', {
                          platform: plan.remoteActivities.platform,
                        })
                      : t('clientAudits.plan.remoteNo')
                  }
                />
                {plan.remoteActivities.notes ? (
                  <Fact label={t('cab.buildAuditPlan.remote.notes')} value={<LinkedText text={plan.remoteActivities.notes} />} />
                ) : null}
              </dl>
            </section>

            <Section title={t('clientAudits.plan.sections.schedule')}>
              {plan.agendaActivities.length === 0 ? (
                <p className="text-[13px] text-neutral-500">
                  {t('clientAudits.plan.scheduleEmpty')}
                </p>
              ) : (
                <ul className="flex flex-col gap-2">
                  <li className="text-[13px] text-neutral-500">
                    {t('clientAudits.plan.scheduleZone', { zone: zoneLabel(plan.timezone, plan.proposedStartDate) })}
                  </li>
                  {plan.agendaActivities.map((activity) => (
                    <li
                      key={activity.id}
                      className="flex flex-col gap-1 rounded-[10px] border border-[#eef0f4] px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                    >
                      <div className="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-4">
                        <span className="shrink-0 text-[13px] font-semibold text-primary">
                          <bdi>{formatAuditDate(activity.date, i18n.language)}</bdi>
                          {' · '}
                          <bdi dir="ltr">{`${activity.startTime} - ${activity.endTime}`}</bdi>
                        </span>
                        <span dir="auto" className="min-w-0 text-start text-[13px] text-neutral-900">
                          {activity.activity}
                        </span>
                      </div>
                      <span dir="auto" className="shrink-0 text-[12px] text-neutral-500">
                        {activity.auditors.join(', ')}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section title={t('clientAudits.plan.sections.team')}>
              <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {plan.teamMembers.map((member) => (
                  <li
                    key={member.id}
                    className="flex items-center gap-3 rounded-[10px] border border-[#eef0f4] px-4 py-3"
                  >
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#e8edfc] text-[13px] font-semibold text-primary">
                      {member.initials}
                    </span>
                    <div className="min-w-0">
                      <p dir="auto" className="truncate text-start text-[14px] font-medium text-neutral-900">
                        {member.name}
                      </p>
                      <p className="text-[12px] text-neutral-500">
                        {t(`clientAudits.plan.roles.${member.role}`, member.role)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </Section>

            <Section title={t('clientAudits.plan.sections.objectivesScope')}>
              <div className="flex flex-col gap-4 text-[13px] leading-relaxed text-neutral-800">
                <div>
                  <h3 className="mb-1 text-[13px] font-semibold text-neutral-900">
                    {t('clientAudits.plan.objectives')}
                  </h3>
                  <p dir="auto" className="text-start">{plan.auditObjectives || t('clientAudits.plan.notProvided')}</p>
                </div>
                <div>
                  <h3 className="mb-1 text-[13px] font-semibold text-neutral-900">
                    {t('clientAudits.plan.scope')}
                  </h3>
                  <p dir="auto" className="text-start">{plan.scopeSummary || t('clientAudits.plan.notProvided')}</p>
                </div>
              </div>
            </Section>

            <Section title={t('clientAudits.plan.sections.siteLogistics')}>
              <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Fact
                  label={t('clientAudits.plan.fields.siteAddress')}
                  value={<span className="whitespace-pre-line">{plan.siteAllocation.siteAddress}</span>}
                />
                <Fact
                  label={t('clientAudits.plan.fields.onSitePersonnel')}
                  value={plan.siteAllocation.onSitePersonnel.join(', ')}
                />
                {plan.travelNotes.details ? (
                  <Fact label={t('clientAudits.plan.fields.travelNotes')} value={plan.travelNotes.details} />
                ) : null}
                {plan.remoteActivities.enabled && plan.remoteActivities.activities.length > 0 ? (
                  <Fact
                    label={t('clientAudits.plan.fields.remoteActivities')}
                    value={`${plan.remoteActivities.activities.join(', ')} (${plan.remoteActivities.platform})`}
                  />
                ) : null}
              </dl>
            </Section>

            {execution && execution.started && (
              <>
                <Section title={t('clientAuditResults.plan.opening', 'Opening meeting')}>
                  <div className="flex flex-col gap-3" data-testid="opening-meeting">
                    <HeldBadge held={execution.opening.held} />
                    {execution.opening.held && <AttendanceList attendees={execution.opening.attendees} />}
                  </div>
                </Section>

                <Section title={t('clientAuditResults.plan.closing', 'Closing meeting')}>
                  <div className="flex flex-col gap-4" data-testid="closing-meeting">
                    <HeldBadge held={execution.closing.held} />
                    {execution.closing.held && (
                      <>
                        <AttendanceList attendees={execution.closing.attendees} />
                        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <Fact
                            label={t('clientAuditResults.plan.findingsPresented', 'Findings presented')}
                            value={execution.closing.findingsPresented ? t('clientAuditResults.plan.yes', 'Yes') : t('clientAuditResults.plan.no', 'No')}
                          />
                          {execution.closing.clientPosition ? (
                            <Fact
                              label={t('clientAuditResults.plan.clientPosition', 'Client position')}
                              value={t(`clientAuditResults.plan.position.${execution.closing.clientPosition}`, execution.closing.clientPosition)}
                            />
                          ) : null}
                          {execution.closing.ncResponseDueBy ? (
                            <Fact
                              label={t('clientAuditResults.plan.ncDue', 'Nonconformity response due by')}
                              value={<bdi>{formatAuditDate(execution.closing.ncResponseDueBy, i18n.language)}</bdi>}
                            />
                          ) : null}
                          {execution.closing.clientComments ? (
                            <Fact
                              label={t('clientAuditResults.plan.clientComments', 'Client comments')}
                              value={<span className="whitespace-pre-line">{execution.closing.clientComments}</span>}
                            />
                          ) : null}
                        </dl>
                      </>
                    )}
                  </div>
                </Section>
              </>
            )}

            <Section title={t('clientAuditResults.plan.reportTitle', 'Audit report')}>
              <div className="flex flex-wrap items-center justify-between gap-3" data-testid="report-card">
                <div className="min-w-0 text-[13px] text-neutral-700">
                  {reportStatus === 'notIssued' ? (
                    <p>{t('clientAuditResults.plan.reportNotIssued', 'The report has not been issued yet.')}</p>
                  ) : (
                    <>
                      <p className="font-medium text-neutral-900">
                        {t('clientAuditResults.plan.reportIssued', 'Report issued on {{date}} (version {{version}})', {
                          date: plan.stageReport?.issuedAt ? new Intl.DateTimeFormat(i18n.language, { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(plan.stageReport.issuedAt)) : '-',
                          version: plan.stageReport?.version ?? 1,
                        })}
                      </p>
                      <p className="mt-0.5 text-neutral-500">
                        {reportAck
                          ? t('clientAuditResults.plan.reportAcknowledged', 'Acknowledged by {{name}} on {{date}}', {
                              name: reportAck.by,
                              date: new Intl.DateTimeFormat(i18n.language, { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(reportAck.at)),
                            })
                          : t('clientAuditResults.plan.reportAwaiting', 'Awaiting your acknowledgement.')}
                      </p>
                    </>
                  )}
                </div>
                {reportStatus !== 'notIssued' && (
                  <Link
                    to={clientAuditReportPath(plan.planNumber)}
                    data-testid="read-report"
                    className="inline-flex h-10 items-center rounded-[8px] bg-primary px-5 text-[13px] font-semibold !text-white transition-colors hover:bg-[#0f2d8a]"
                  >
                    {t('clientAuditResults.plan.readReport', 'Read report')}
                  </Link>
                )}
              </div>
            </Section>
          </>
        )}
        {plan && decisionMode && (
          <ClientPlanDecisionDialog
            isOpen
            mode={decisionMode}
            plan={plan}
            onClose={() => setDecisionMode(null)}
            onConfirmPlan={async () => applyDecision(await confirmClientAuditPlan(plan.planNumber))}
            onSubmitObjection={async (payload) =>
              applyDecision(await objectToClientAuditPlan(plan.planNumber, payload))
            }
          />
        )}
      </div>
    </AppLayout>
  )
}
