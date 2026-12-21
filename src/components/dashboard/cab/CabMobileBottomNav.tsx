import { useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  AppIcon,
  CorrectiveActionIcon,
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
  TaskSquareIcon,
  UsersIcon,
} from '@/components/icons'
import { clearAuthSession } from '@/lib/authStorage'
import { ROUTES } from '@/lib/routes'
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
  {
    icon: CorrectiveActionIcon,
    labelKey: 'cab.sidebar.nonconformities',
    href: ROUTES.cabNonconformities,
  },
  { icon: ShieldIcon, labelKey: 'cab.sidebar.competence', href: ROUTES.cabCompetence },
  { icon: SettingsIcon, labelKey: 'nav.settings', href: ROUTES.cabCompanyProfile },
]

export function CabMobileBottomNav() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const [moreOpen, setMoreOpen] = useState(false)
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
        {primaryItems.map(({ icon, labelKey, href }) => {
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
          onClick={() => setMoreOpen(true)}
          aria-label={t('nav.more')}
          className="flex size-11 items-center justify-center rounded-[12px] text-neutral-500"
        >
          <AppIcon icon={MoreIcon} size={24} />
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
              {moreItems.map(({ icon, labelKey, href }) => (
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
