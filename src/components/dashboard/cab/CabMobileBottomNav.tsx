import { useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  AppIcon,
  CalendarIcon,
  CertificateBadgeIcon,
  CorrectiveActionIcon,
  CrownIcon,
  DashboardIcon,
  ExportIcon,
  FileTextIcon,
  LogoutIcon,
  MailIcon,
  MoreIcon,
  ReceiptIcon,
  ReportIcon,
  SettingsIcon,
  ShieldIcon,
  SuccessCircleIcon,
  TaskSquareIcon,
  UserIcon,
  UsersIcon,
  WalletIcon,
} from '@/components/icons'
import { clearAuthSession } from '@/lib/authStorage'
import { ROUTES } from '@/lib/routes'
import { canOpenPage, may } from '@/lib/subscription/access'
import { useCabAccess } from '@/lib/subscription/store'
import { cn } from '@/lib/utils'
import { useScrollLock } from '@/components/ui/ScrollLock'

/** Mirrors MobileBottomNav (the audit-client shell) so both dashboards navigate the same way on a phone. */
const primaryItems = [
  { icon: DashboardIcon, labelKey: 'nav.home', href: ROUTES.cabWorkspace },
  { icon: FileTextIcon, labelKey: 'cab.sidebar.applications', href: ROUTES.cabApplicationRegister },
  { icon: ExportIcon, labelKey: 'cab.sidebar.offers', href: ROUTES.cabOffers },
  { icon: ReceiptIcon, labelKey: 'cab.sidebar.invoices', href: ROUTES.cabInvoices },
]

const moreItems = [
  { icon: ReportIcon, labelKey: 'cab.sidebar.salesHub', href: ROUTES.cabSalesHub },
  { icon: UsersIcon, labelKey: 'cab.sidebar.auditClients', href: ROUTES.cabAuditClients },
  { icon: MailIcon, labelKey: 'cab.sidebar.contacts', href: ROUTES.cabContacts },
  { icon: TaskSquareIcon, labelKey: 'cab.sidebar.auditPlanning', href: ROUTES.cabAuditPlanning },
  { icon: FileTextIcon, labelKey: 'cab.sidebar.auditExecution', href: ROUTES.cabAuditExecutionList },
  { icon: ReportIcon, labelKey: 'cab.sidebar.auditReporting', href: ROUTES.cabAuditReporting },
  { icon: CrownIcon, labelKey: 'cab.sidebar.subscription', href: ROUTES.cabSubscription },
  {
    icon: CorrectiveActionIcon,
    labelKey: 'cab.sidebar.nonconformities',
    href: ROUTES.cabNonconformities,
  },
  { icon: ShieldIcon, labelKey: 'cab.sidebar.competence', href: ROUTES.cabCompetence },
  { icon: SettingsIcon, labelKey: 'nav.settings', href: ROUTES.cabCompanyProfile },
  // Every route the CAB sidebar offers has to be reachable here too: the sidebar is
  // hidden below md, so anything missing from the bottom bar and this sheet is a dead end.
  { icon: CorrectiveActionIcon, labelKey: 'cab.sidebar.informationRequired', href: ROUTES.cabApplicationInformationRequired },
  { icon: SettingsIcon, labelKey: 'cab.sidebar.technicalFeasibility', href: ROUTES.cabApplicationTechnicalFeasibility },
  { icon: WalletIcon, labelKey: 'cab.sidebar.quotation', href: ROUTES.cabApplicationQuotation },
  { icon: SuccessCircleIcon, labelKey: 'cab.sidebar.quotationApproval', href: ROUTES.cabQuotationApproval },
  { icon: FileTextIcon, labelKey: 'cab.sidebar.applicationReview', href: ROUTES.cabApplicationReview },
  { icon: FileTextIcon, labelKey: 'cab.sidebar.applicationDraft', href: '/cab/applications/draft' },
  { icon: FileTextIcon, labelKey: 'cab.sidebar.applicationSubmission', href: ROUTES.cabApplicationSubmission },
  { icon: FileTextIcon, labelKey: 'cab.sidebar.applicationReceipt', href: '/cab/applications/receipt' },
  { icon: FileTextIcon, labelKey: 'cab.sidebar.certificationAgreements', href: ROUTES.cabCertificationAgreements },
  { icon: SettingsIcon, labelKey: 'cab.sidebar.agreementTerms', href: ROUTES.cabAgreementTerms },
  { icon: SuccessCircleIcon, labelKey: 'cab.sidebar.decisions', href: ROUTES.cabDecisions },
  { icon: ShieldIcon, labelKey: 'cab.sidebar.certification', href: ROUTES.cabCertificationCycles },
  { icon: CertificateBadgeIcon, labelKey: 'cab.sidebar.certificates', href: ROUTES.cabCertificates },
  { icon: ShieldIcon, labelKey: 'cab.sidebar.impartialityRegister', href: ROUTES.cabImpartiality },
  { icon: CalendarIcon, labelKey: 'cab.sidebar.teamAvailability', href: ROUTES.cabTeamAvailability },
  { icon: UserIcon, labelKey: 'cab.sidebar.clientPortal', href: ROUTES.portal },
  { icon: DashboardIcon, labelKey: 'cab.sidebar.reportsAnalytics', href: ROUTES.cabDashboard },
  { icon: SettingsIcon, labelKey: 'cab.sidebar.settings', href: ROUTES.cabSettings },
]

export interface ShellNavItem {
  icon: typeof DashboardIcon
  labelKey: string
  href: string
}

export function CabMobileBottomNav({ items }: { items?: ShellNavItem[] }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const [moreOpen, setMoreOpen] = useState(false)
  const { access } = useCabAccess()
  const inPlan = ({ href }: { href: string }) => !access || (canOpenPage(access, href) && (href !== ROUTES.cabApplicationSubmission || may(access, 'createApplication')))
  useScrollLock(moreOpen)

  const handleLogout = () => {
    clearAuthSession()
    navigate('/login', { replace: true })
  }

  return (
    <>
      <nav
        className="fixed inset-x-0 bottom-0 z-30 flex h-[64px] items-center justify-around border-t border-neutral-100 bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
        aria-label={t('nav.dashboard')}
      >
        {(items ?? primaryItems.filter(inPlan)).map(({ icon, labelKey, href }) => {
          const isActive =
            location.pathname === href ||
            (href !== ROUTES.cabWorkspace && location.pathname.startsWith(`${href}/`))
          return (
            <button
              key={labelKey}
              type="button"
              onClick={() => navigate(href)}
              aria-label={t(labelKey)}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'flex size-11 items-center justify-center rounded-[12px]',
                isActive ? 'bg-[#f3f6fd] text-primary' : 'text-neutral-500'
              )}
            >
              <AppIcon icon={icon} size={24} />
            </button>
          )
        })}

        <button
          type="button"
          onClick={() => (items ? handleLogout() : setMoreOpen(true))}
          aria-label={t(items ? 'nav.logout' : 'nav.more')}
          className={cn('flex size-11 items-center justify-center rounded-[12px]', items ? 'text-error-500' : 'text-neutral-500')}
        >
          <AppIcon icon={items ? LogoutIcon : MoreIcon} size={24} />
        </button>
      </nav>

      {moreOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setMoreOpen(false)}
            aria-hidden
          />
          <div className="absolute inset-x-0 bottom-0 max-h-[80vh] overflow-y-auto rounded-t-[20px] bg-white p-4 pb-[calc(env(safe-area-inset-bottom)+16px)]">
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-neutral-200" />
            <div className="flex flex-col gap-1">
              {moreItems.filter(inPlan).map(({ icon, labelKey, href }) => (
                <button
                  key={labelKey}
                  type="button"
                  onClick={() => {
                    setMoreOpen(false)
                    navigate(href)
                  }}
                  className="flex items-center gap-3 rounded-[var(--radius-sm)] px-3 py-3 text-neutral-700 hover:bg-[#f4f4f4]"
                >
                  <AppIcon icon={icon} size={22} />
                  <span className="text-body-2-medium">{t(labelKey)}</span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false)
                  handleLogout()
                }}
                className="flex items-center gap-3 rounded-[var(--radius-sm)] px-3 py-3 text-error-500 hover:bg-[#fef2f2]"
              >
                <AppIcon icon={LogoutIcon} size={22} />
                <span className="text-body-2-medium">{t('nav.logout')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
