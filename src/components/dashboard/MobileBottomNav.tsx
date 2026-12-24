import { useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  AppIcon,
  CalendarIcon,
  CertificateBadgeIcon,
  InfoIcon,
  DashboardGridIcon,
  DocumentFileIcon,
  RequestsListIcon,
  UsersIcon,
  DocumentTextOutlineIcon,
  WalletCardIcon,
  RenewalsIcon,
  ReceiptIcon,
  SettingsIcon,
  LogoutIcon,
  MoreIcon,
} from '@/components/icons'
import { clearAuthSession } from '@/lib/authStorage'
import { ROUTES } from '@/lib/routes'
import { cn } from '@/lib/utils'
import { useScrollLock } from '@/components/ui/ScrollLock'

const primaryItems = [
  { icon: DashboardGridIcon, labelKey: 'nav.home', href: ROUTES.dashboard },
  { icon: RequestsListIcon, labelKey: 'accreditation.sidebar.requests', href: ROUTES.certificationRequests },
  { icon: UsersIcon, labelKey: 'accreditation.sidebar.users', href: ROUTES.users },
  { icon: DocumentTextOutlineIcon, labelKey: 'accreditation.sidebar.quotations', href: ROUTES.quotations },
]

const moreItems = [
  // Users is not in the bottom bar (four primary slots only), so it has to live here:
  // without it the page is unreachable on anything narrower than md.
  { icon: UsersIcon, labelKey: 'accreditation.sidebar.users', href: ROUTES.users },
  { icon: DocumentFileIcon, labelKey: 'accreditation.sidebar.agreements', href: ROUTES.agreements },
  { icon: CalendarIcon, labelKey: 'accreditation.sidebar.audits', href: ROUTES.audits },
  { icon: InfoIcon, labelKey: 'clientFindings.navLabel', href: ROUTES.findings },
  { icon: CertificateBadgeIcon, labelKey: 'clientCertificates.navLabel', href: ROUTES.certificates },
  { icon: WalletCardIcon, labelKey: 'accreditation.sidebar.payments', href: ROUTES.wallet },
  { icon: RenewalsIcon, labelKey: 'accreditation.sidebar.renewals', href: ROUTES.periodicVisits },
  { icon: ReceiptIcon, labelKey: 'accreditation.sidebar.invoices', href: ROUTES.invoices },
  { icon: SettingsIcon, labelKey: 'nav.settings', href: ROUTES.settings },
  // The sidebar's settings entry is the company profile page, which had no mobile entry.
  { icon: SettingsIcon, labelKey: 'accreditation.sidebar.companyProfile', href: ROUTES.companyProfile },
]

export function MobileBottomNav() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const [moreOpen, setMoreOpen] = useState(false)
  const visiblePrimaryItems = primaryItems.filter((item) => item.href !== ROUTES.users)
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
        {visiblePrimaryItems.map(({ icon, labelKey, href }) => {
          const isActive = location.pathname === href || (href !== ROUTES.dashboard && location.pathname.startsWith(`${href}/`))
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