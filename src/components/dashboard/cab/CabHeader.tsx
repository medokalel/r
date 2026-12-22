import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { AppIcon, LogoutIcon, TourGuideIcon } from '@/components/icons'
import { NotificationsBell } from '@/components/dashboard/NotificationsBell'
import { LanguageToggle } from '@/components/ui/LanguageToggle'
import { Tooltip } from '@/components/ui/Tooltip'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { getAuthSession, clearAuthSession } from '@/lib/authStorage'
import { getCabProfile } from '@/lib/api/cabApi'
import { ROUTES } from '@/lib/routes'
import { clearPendingRegistration } from '@/lib/pendingRegistrationStorage'
import { useOptionalTour } from '@/context/TourContext'
import { cn } from '@/lib/utils'
import { useScrollLock } from '@/components/ui/ScrollLock'

function HeaderDivider({ className }: { className?: string }) {
  return <div className={cn('h-14 w-px shrink-0 bg-neutral-200', className)} aria-hidden />
}

interface CabHeaderProps {
  title?: string
  subtitle?: string
  /** Ignored: the bell loads the real notifications itself. Kept so existing pages still compile. */
  notificationCount?: number
  logoClassName?: string
}

/** Matches AccreditationHeader's style/layout exactly, scoped to the CAB dashboard's simpler title+subtitle. */
export function CabHeader({
  title,
  subtitle,
  logoClassName = 'h-10 w-auto object-contain sm:h-12',
}: CabHeaderProps) {
  const { t, i18n } = useTranslation()
  const session = getAuthSession()
  const navigate = useNavigate()
  // Only set on pages that actually run a tour (e.g. the dashboard) — this
  // header is shared with onboarding screens that don't, so the button stays
  // hidden there instead of crashing.
  const tour = useOptionalTour()
  const [now, setNow] = useState(() => new Date())
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  useScrollLock(mobileMenuOpen)

  const handleLogout = () => {
    clearAuthSession()
    clearPendingRegistration()
    navigate('/login', { replace: true })
  }

  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(interval)
  }, [])

  const timeLabel = new Intl.DateTimeFormat(i18n.language, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(now)
  const dateLabel = new Intl.DateTimeFormat(i18n.language, {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(now)

  const [cabName, setCabName] = useState('')
  useEffect(() => {
    let cancelled = false
    getCabProfile()
      .then(({ cab }) => {
        if (!cancelled) setCabName(cab?.tradingBrandName?.trim() || cab?.legalEntityName?.trim() || '')
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])
  const userName = cabName || session?.organization?.name || session?.user?.email || ''
  const openProfile = () => navigate(ROUTES.cabCompanyProfile)
  const roleName = session?.role?.name ?? ''

  return (
    <header className="grid shrink-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-6 gap-y-3 border-b-2 border-[#ececec] bg-white px-3 py-3 sm:px-5 sm:py-4">
      <div>
        {title ? (
          <>
            {/* Phone: the logo takes the title's place, exactly like the audit-client header. */}
            <img
              src="/casco-logo.svg"
              alt={t('common.appName')}
              className="h-12 w-auto md:hidden"
            />
            <h1 className="hidden text-h3-semi text-primary whitespace-nowrap md:block">{title}</h1>
            {subtitle && (
              <p className="hidden text-body-3 text-neutral-500 md:block">{subtitle}</p>
            )}
          </>
        ) : (
          /* Pages with no title already draw the logo themselves — never add a second one. */
          <img
            src="/casco-logo.svg"
            alt={t('common.appName')}
            className={logoClassName}
          />
        )}
      </div>

      <div aria-hidden />

      <div className="flex items-center gap-3 sm:gap-4">
        {/* Time and date container */}
        <div className="hidden lg:flex flex-col items-start gap-1">
          <span className="w-fit rounded-[6px] bg-[#e8edfc] px-2 py-0.5 text-[12px] font-medium leading-[1.6] text-[#1236a3]">
            {t('cab.header.timeAndDate')}
          </span>
          <p className="text-body-2-medium text-neutral-600 whitespace-nowrap">
            {timeLabel} <span className="text-neutral-100">|</span> {dateLabel}
          </p>
        </div>

        {tour && (
          <>
            <Tooltip label={t('cab.header.takeTour')}>
              <button
                type="button"
                onClick={tour.startTour}
                className="relative flex size-10 items-center justify-center text-neutral-600 hover:text-primary"
                aria-label={t('cab.header.takeTour')}
              >
                <AppIcon icon={TourGuideIcon} size={26} />
              </button>
            </Tooltip>

            <HeaderDivider className="hidden min-[400px]:block" />
          </>
        )}

        <NotificationsBell />

        <HeaderDivider className="hidden min-[400px]:block" />

        <div className="hidden min-[400px]:flex items-center">
          <LanguageToggle variant="icon" showChevron={false} />
        </div>

        <div className="flex items-center gap-6">
          {/* Name + role — desktop only */}
          <button type="button" onClick={openProfile} className="hidden text-end min-[924px]:block">
            <p className="text-body-3-medium text-neutral-900">{userName}</p>
            {roleName && (
              <p className="text-body-3 text-neutral-600" dir="ltr">
                {roleName}
              </p>
            )}
          </button>

          {/* Avatar — tapping it on mobile opens name/role/logout */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={userName}
              aria-expanded={mobileMenuOpen}
            >
              <UserAvatar alt={userName} className="size-14 border-2" />
            </button>

            {mobileMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-hidden
                />
                <div className="absolute end-0 top-full z-40 mt-2 w-56 rounded-[var(--radius-md)] border border-[#ececec] bg-white p-3 shadow-[0_10px_30px_rgba(0,0,0,0.12)]">
                  <button type="button" onClick={openProfile} className="block w-full text-start">
                  <p className="truncate text-body-3-medium text-neutral-900">{userName}</p>
                  {roleName && (
                    <p className="truncate text-body-3 text-neutral-600" dir="ltr">
                      {roleName}
                    </p>
                  )}
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="mt-3 flex w-full items-center gap-2 rounded-[var(--radius-sm)] px-2 py-2 text-error-500 hover:bg-[#fef2f2]"
                  >
                    <AppIcon icon={LogoutIcon} size={18} />
                    <span className="text-body-3">{t('nav.logout')}</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}