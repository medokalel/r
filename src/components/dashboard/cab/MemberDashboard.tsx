import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { CabHeader } from '@/components/dashboard/cab/CabHeader'
import {
  AppIcon,
  CalendarIcon,
  CorrectiveActionIcon,
  FileReviewIcon,
  FileTextIcon,
  NotificationIcon,
  PendingBurstIcon,
  ReceiptIcon,
  ReportIcon,
  SuccessCircleIcon,
  TaskSquareIcon,
  WalletIcon,
  type AppIconComponent,
} from '@/components/icons'
import { CabShell } from '@/components/layout/CabLayout'
import { ErrorState } from '@/components/ui/ErrorState'
import { getMemberHome, type MemberCard, type MemberHome, type MemberTask } from '@/lib/api/memberApi'
import { notificationPath } from '@/lib/api/notificationsApi'
import { cabApplicationQuotationPath, cabAuditExecutionPath, cabBuildAuditPlanPath, cabCertificationAgreementDetailsPath, cabDecisionPath, cabStageReportPath, ROUTES } from '@/lib/routes'
import { canOpenPage, type AccessState } from '@/lib/subscription/access'
import { cn } from '@/lib/utils'

const BLUE = 'bg-[#dbeafe] text-[#1447e6]'
const YELLOW = 'bg-[#fef3c6] text-[#a58401]'
const TEAL = 'bg-[#d7f4f0] text-[#0f9488]'
const RED = 'bg-[#fee2e2] text-[#dc2626]'

const CARDS: Record<MemberCard, { icon: AppIconComponent; tone: string; to: string }> = {
  newApplications: { icon: FileTextIcon, tone: BLUE, to: ROUTES.cabApplicationRegister },
  applicationsInReview: { icon: FileReviewIcon, tone: YELLOW, to: ROUTES.cabApplicationReviewQueue },
  quotationsWithClient: { icon: WalletIcon, tone: TEAL, to: ROUTES.cabApplicationQuotation },
  agreementsWithClient: { icon: FileTextIcon, tone: BLUE, to: ROUTES.cabCertificationAgreements },
  reportsToReview: { icon: ReportIcon, tone: BLUE, to: ROUTES.cabAuditReporting },
  decisionsToRecord: { icon: SuccessCircleIcon, tone: TEAL, to: ROUTES.cabDecisions },
  agreementsToCountersign: { icon: FileTextIcon, tone: YELLOW, to: ROUTES.cabCertificationAgreements },
  daysToApprove: { icon: WalletIcon, tone: YELLOW, to: ROUTES.cabApplicationQuotation },
  teamsToCheck: { icon: TaskSquareIcon, tone: YELLOW, to: ROUTES.cabAuditSchedule },
  agreementsToApprove: { icon: FileReviewIcon, tone: BLUE, to: ROUTES.cabCertificationAgreements },
  auditsToPlan: { icon: CalendarIcon, tone: TEAL, to: ROUTES.cabAuditSchedule },
  myUpcomingAudits: { icon: CalendarIcon, tone: BLUE, to: ROUTES.cabAuditSchedule },
  myRunningAudits: { icon: PendingBurstIcon, tone: TEAL, to: ROUTES.cabAuditExecutionList },
  reportsReturned: { icon: ReportIcon, tone: RED, to: ROUTES.cabAuditReporting },
  myOpenFindings: { icon: CorrectiveActionIcon, tone: YELLOW, to: ROUTES.cabNonconformities },
  receiptsToReview: { icon: ReceiptIcon, tone: YELLOW, to: ROUTES.cabApplicationQuotation },
  waitingForPayment: { icon: PendingBurstIcon, tone: BLUE, to: ROUTES.cabApplicationQuotation },
  paymentsApproved: { icon: SuccessCircleIcon, tone: TEAL, to: ROUTES.cabApplicationQuotation },
}

const TASK_PATHS: Record<MemberTask['kind'], (id: string) => string> = {
  recordDecision: cabDecisionPath,
  continueAudit: cabAuditExecutionPath,
  reviewReport: cabStageReportPath,
  issueReport: cabStageReportPath,
  fixReport: cabStageReportPath,
  approveDays: cabApplicationQuotationPath,
  fixDays: cabApplicationQuotationPath,
  sendQuotation: cabApplicationQuotationPath,
  approveAgreement: cabCertificationAgreementDetailsPath,
  fixAgreement: cabCertificationAgreementDetailsPath,
  sendAgreement: cabCertificationAgreementDetailsPath,
  approveTeam: cabBuildAuditPlanPath,
  fixTeam: cabBuildAuditPlanPath,
  answerAssignment: cabBuildAuditPlanPath,
}

const POLL_MS = 60_000
const cardClass = 'rounded-[16px] border border-[#ececec] bg-white'

/** The home page of a team member: what their role counts, what waits for them, and their audits. */
export function MemberDashboard({ access }: { access: AccessState }) {
  const { t, i18n } = useTranslation()
  const [home, setHome] = useState<MemberHome | null>(null)
  const [failed, setFailed] = useState(false)

  const load = useCallback(() => {
    getMemberHome().then(
      (next) => {
        setHome(next)
        setFailed(false)
      },
      () => setFailed(true), // the numbers already on screen stay
    )
  }, [])
  useEffect(() => {
    load()
    const timer = window.setInterval(() => document.visibilityState === 'visible' && load(), POLL_MS)
    return () => window.clearInterval(timer)
  }, [load])

  const member = access.member!
  const date = (iso: string, zone?: string) => new Date(iso).toLocaleDateString(i18n.language, { day: '2-digit', month: 'short', year: 'numeric', ...(zone && { timeZone: zone }) })
  const waiting = home && [
    ...home.tasks.map((task) => ({ key: `${task.kind}-${task.id}`, to: TASK_PATHS[task.kind](task.id), icon: TaskSquareIcon, text: t(`memberAccess.tasks.${task.kind}`, { reference: task.reference }), note: [task.client, date(task.since)] })),
    ...home.notifications.map((n) => ({ key: n.id, to: notificationPath(n, false), icon: NotificationIcon, text: t(`notifications.items.${n.kind}`, { reference: n.reference }), note: [date(n.occurredAt)] })),
  ].filter((item) => canOpenPage(access, item.to))

  return (
    <CabShell>
      <CabHeader title={t('memberAccess.home.title')} />
      <main className="flex flex-1 flex-col gap-6 overflow-auto p-4 sm:p-6">
        <div>
          <h1 className="text-[28px] font-bold leading-tight text-neutral-900">{t('memberAccess.home.hello', { name: member.name })}</h1>
          {member.roles.map((role) => (
            <p key={role} className="mt-1 text-[14px] text-neutral-500">{t(`memberAccess.about.${role}`)}</p>
          ))}
        </div>

        {!home || !waiting ? (
          failed ? <ErrorState onRetry={load} /> : <p role="status" className="text-[14px] text-neutral-500">{t('common.loading')}</p>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {home.cards.map(({ key, count }) => {
                const { icon, tone, to } = CARDS[key]
                const body = (
                  <>
                    <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-[12px]', tone)}>
                      <AppIcon icon={icon} size={22} />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[26px] font-bold leading-tight text-neutral-900">{count}</span>
                      <span className="block text-[13px] text-neutral-600">{t(`memberAccess.cards.${key}`)}</span>
                    </span>
                  </>
                )
                const className = cn(cardClass, 'flex items-center gap-4 p-5')
                return canOpenPage(access, to) ? (
                  <Link key={key} to={to} className={cn(className, 'transition-shadow hover:border-primary/30 hover:shadow-[0_8px_24px_rgba(18,54,163,0.08)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary')}>
                    {body}
                  </Link>
                ) : (
                  <div key={key} className={className}>{body}</div>
                )
              })}
            </div>

            <div className={cn('grid items-start gap-6', home.audits && 'xl:grid-cols-2')}>
              <section className={cn(cardClass, 'p-5')} aria-labelledby="member-waiting">
                <h2 id="member-waiting" className="text-[18px] font-bold text-neutral-900">{t('memberAccess.home.waiting')}</h2>
                {waiting.length ? (
                  <ul className="mt-3 divide-y divide-[#f0f0f0]">
                    {waiting.map((item) => (
                      <li key={item.key}>
                        <Link to={item.to} className="flex items-center gap-3 rounded-[8px] px-2 py-3 hover:bg-[#f3f6fd]">
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-[8px] bg-[#e8edfc] text-primary"><AppIcon icon={item.icon} size={18} /></span>
                          <span className="min-w-0">
                            <span className="block text-[14px] font-medium text-neutral-900">{item.text}</span>
                            <span className="block text-[12px] text-neutral-500">{item.note.filter(Boolean).map((part, i) => <span key={i}>{i > 0 && ' · '}<bdi>{part}</bdi></span>)}</span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-[14px] text-neutral-500">{t('memberAccess.home.nothingWaiting')}</p>
                )}
              </section>

              {home.audits && (
                <section className={cn(cardClass, 'p-5')} aria-labelledby="member-audits">
                  <h2 id="member-audits" className="text-[18px] font-bold text-neutral-900">{t(member.roles.some((role) => role === 'TECHNICAL_MANAGER' || role === 'CERTIFICATION_MANAGER') ? 'memberAccess.home.nextAudits' : 'memberAccess.home.myAudits')}</h2>
                  {home.audits.length ? (
                    <ul className="mt-3 divide-y divide-[#f0f0f0]">
                      {home.audits.map((audit) => (
                        <li key={audit.planNumber}>
                          <Link to={cabBuildAuditPlanPath(audit.planNumber)} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-[8px] px-2 py-3 hover:bg-[#f3f6fd]">
                            <span className="min-w-0">
                              <span className="block text-[14px] font-medium text-neutral-900"><bdi>{audit.client}</bdi></span>
                              <span className="block text-[12px] text-neutral-500"><bdi dir="ltr">{audit.planNumber}</bdi> · {t(`memberAccess.stages.${audit.stage}`)}</span>
                            </span>
                            <span className="text-[13px] text-neutral-700"><bdi>{date(audit.startDate, 'UTC')}</bdi> – <bdi>{date(audit.endDate, 'UTC')}</bdi></span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3 text-[14px] text-neutral-500">{t('memberAccess.home.noAudits')}</p>
                  )}
                </section>
              )}
            </div>
          </>
        )}
      </main>
    </CabShell>
  )
}
