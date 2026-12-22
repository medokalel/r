import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { AppIcon, LogoutIcon, MailIcon, TourGuideIcon } from '@/components/icons'
import { NotificationsBell } from '@/components/dashboard/NotificationsBell'
import { LanguageToggle } from '@/components/ui/LanguageToggle'
import { Tooltip } from '@/components/ui/Tooltip'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { getAuthSession, clearAuthSession } from '@/lib/authStorage'
import { useScrollLock } from '@/components/ui/ScrollLock'
import { getUserProfile, type UserProfile } from '@/lib/api/userApi'
import { ROUTES } from '@/lib/routes'
import { useOptionalTour } from '@/context/TourContext'
import { cn } from '@/lib/utils'

function HeaderDivider({ className }: { className?: string }) {
  return <div className={cn('h-14 w-px shrink-0 bg-neutral-200', className)} aria-hidden />
}

function getPeriodKey(hour: number): 'am' | 'pm' {
  return hour < 12 ? 'am' : 'pm'
}

interface AccreditationHeaderProps {
  titleKey?: string
  orderNumber?: string
  officerName?: string
  officerEmail?: string
}

export function AccreditationHeader({
  titleKey = 'accreditation.title',
  orderNumber,
  officerName,
  officerEmail,
}: AccreditationHeaderProps) {
  const { t, i18n } = useTranslation()
  const session = getAuthSession()
  const [user, setUser] = useState<UserProfile | null>(session?.user ?? null)
  const [now, setNow] = useState(() => new Date())
  // Only set on pages that actually run a tour (e.g. the dashboard) — this
  // header is shared by several pages that don't, so the button stays hidden there.
  const tour = useOptionalTour()
  const navigate = useNavigate()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  useScrollLock(mobileMenuOpen)

  const handleLogout = () => {
    clearAuthSession()
    navigate('/login', { replace: true })
  }

  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    let cancelled = false
    getUserProfile()
      .then((profile) => {
        if (!cancelled) setUser(profile)
      })
      .catch(() => {
        // Keep the cached session user if the request fails
      })
    return () => {
      cancelled = true
    }
  }, [])

  const displayName = session?.organization?.name ?? user?.email ?? ''
  const secondaryLine = session?.organization?.name ? (user?.email ?? '') : (session?.role?.name ?? '')

  const timeLabel = new Intl.DateTimeFormat(i18n.language, { hour: '2-digit', minute: '2-digit', hour12: true })
    .formatToParts(now)
    .filter((part) => part.type !== 'dayPeriod')
    .map((part) => part.value)
    .join('')
    .trim()
  const periodLabel = t(`accreditation.${getPeriodKey(now.getHours())}`)
  const dateParts = new Intl.DateTimeFormat(i18n.language, { day: '2-digit', month: 'long', year: 'numeric' })
  .formatToParts(now)

  const day = dateParts.find((part) => part.type === 'day')?.value ?? ''
  const month = dateParts.find((part) => part.type === 'month')?.value ?? ''
  const year = dateParts.find((part) => part.type === 'year')?.value ?? ''

  const dateLabel = `${day} ${month} ${year}`

  return (
    <header className="grid w-full shrink-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 border-b-2 border-[#ececec] bg-white px-3 py-3 sm:px-5 sm:py-4">
      <div className="flex items-center gap-x-4 sm:gap-x-5">
        <img
          src="/casco-logo.svg"
          alt={t('common.appName')}
          className="h-14 w-auto sm:h-20 md:hidden"
        />
        <h1 className="hidden text-h3-semi text-primary whitespace-nowrap md:block">
          {t(titleKey)}
        </h1>

        {orderNumber && <HeaderDivider className="hidden md:block" />}
        {orderNumber && (
          <div className="hidden flex-col items-start gap-1 md:flex">
            <span className="w-fit rounded-[6px] bg-[#e8edfc] px-3 py-1 text-[13px] font-medium leading-[1.6] text-[#1236a3]">
              {t('accreditation.orderNumber')}
            </span>
            <p className="text-h3-semi text-neutral-900 whitespace-nowrap" dir="ltr">
              {orderNumber}
            </p>
          </div>
        )}

        {orderNumber && officerName && <HeaderDivider className="hidden xl:block" />}

        {officerName && (
          <div className="hidden flex-col items-start xl:flex">
            <span className="w-fit rounded-[6px] bg-[#e8edfc] px-2 py-0.5 text-[12px] font-medium leading-[1.6] text-[#1236a3]">
              {t('accreditation.assignedOfficer')}
            </span>
            <p className="text-body-2-medium text-neutral-900 whitespace-nowrap">{officerName}</p>
            {officerEmail && (
              <p className="flex items-center gap-1 text-body-3 text-primary whitespace-nowrap" dir="ltr">
                <AppIcon icon={MailIcon} size={14} />
                {officerEmail}
              </p>
            )}
          </div>
        )}
      </div>

      <div aria-hidden />

      <div className="flex items-center gap-3 sm:gap-4">
        <div className="hidden flex-col items-start gap-1 lg:flex">
          <span className="w-fit rounded-[6px] bg-[#e8edfc] px-2 py-0.5 text-[12px] font-medium leading-[1.6] text-[#1236a3]">
            {t('accreditation.timeAndDate')}
          </span>
          <p className="text-body-2-medium text-neutral-600 whitespace-nowrap">
            {timeLabel} {periodLabel} <span className="text-neutral-100">|</span> {dateLabel}
          </p>
        </div>

        <HeaderDivider className="hidden lg:block" />

        {tour && (
          <>
            <Tooltip label={t('accreditation.takeTour')}>
              <button
                type="button"
                onClick={tour.startTour}
                className="relative flex size-10 items-center justify-center text-neutral-600 hover:text-primary"
                aria-label={t('accreditation.takeTour')}
              >
                <AppIcon icon={TourGuideIcon} size={26} />
              </button>
            </Tooltip>

            <HeaderDivider className="hidden lg:block" />
          </>
        )}

        <NotificationsBell />

        <HeaderDivider className="hidden xs:block" />

        <div className="hidden xs:flex items-center">
          <LanguageToggle variant="icon" showChevron={false} />
        </div>

        <HeaderDivider className="hidden xs:block" />

        {/* Mobile: the avatar opens a small menu (name, company profile, logout) */}
        <div className="relative lg:hidden">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={displayName}
            aria-expanded={mobileMenuOpen}
          >
            <UserAvatar alt={displayName} className="size-12 border-2 sm:size-14" />
          </button>

          {mobileMenuOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setMobileMenuOpen(false)} aria-hidden />
              <div className="absolute end-0 top-full z-40 mt-2 w-56 rounded-[var(--radius-md)] border border-[#ececec] bg-white p-3 shadow-[0_10px_30px_rgba(0,0,0,0.12)]">
                <p className="truncate text-body-3-medium text-neutral-900">{displayName}</p>
                {secondaryLine && (
                  <p className="truncate text-body-3 text-neutral-600" dir="ltr">{secondaryLine}</p>
                )}
                <Link
                  to={ROUTES.companyProfile}
                  onClick={() => setMobileMenuOpen(false)}
                  className="mt-3 flex w-full items-center gap-2 rounded-[var(--radius-sm)] px-2 py-2 text-neutral-900 hover:bg-[#f3f6fd]"
                >
                  <span className="text-body-3">{t('companyProfile.title', 'Company Profile')}</span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center gap-2 rounded-[var(--radius-sm)] px-2 py-2 text-error-500 hover:bg-[#fef2f2]"
                >
                  <AppIcon icon={LogoutIcon} size={18} />
                  <span className="text-body-3">{t('nav.logout')}</span>
                </button>
              </div>
            </>
          )}
        </div>

        <div className="hidden lg:block">
        <Tooltip label={t('companyProfile.title', 'Company Profile')}>
          <Link
            to={ROUTES.companyProfile}
            aria-label={displayName || t('companyProfile.title', 'Company Profile')}
            className="group flex items-center gap-3 rounded-[12px] px-2 py-1 transition-colors hover:bg-[#f3f6fd]"
          >
            <div className="hidden text-end lg:block">
              <p className="text-body-3-medium text-neutral-900 whitespace-nowrap transition-colors group-hover:text-primary">
                {displayName}
              </p>
              {secondaryLine && (
                <p className="text-body-3 text-neutral-600 whitespace-nowrap" dir="ltr">
                  {secondaryLine}
                </p>
              )}
            </div>
            <UserAvatar
              alt={displayName}
              className="size-12 border-2 transition-transform group-hover:scale-[1.03] sm:size-14"
            />
          </Link>
        </Tooltip>
        </div>
      </div>
    </header>
  )
}