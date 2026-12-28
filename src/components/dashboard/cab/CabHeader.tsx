import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'
import { AppIcon, BuildingIcon, CrownIcon, TourGuideIcon } from '@/components/icons'
import { NotificationsBell } from '@/components/dashboard/NotificationsBell'
import { ProfileMenu } from '@/components/dashboard/ProfileMenu'
import { LanguageToggle } from '@/components/ui/LanguageToggle'
import { Tooltip } from '@/components/ui/Tooltip'
import { getAuthSession } from '@/lib/authStorage'
import { canOpenPage, isViewOnly, roleNames } from '@/lib/subscription/access'
import { useCabAccess } from '@/lib/subscription/store'
import { useCabDisplayName } from '@/lib/useCabDisplayName'
import { ROUTES } from '@/lib/routes'
import { useOptionalTour } from '@/context/TourContext'
import { cn } from '@/lib/utils'

function HeaderDivider({ className }: { className?: string }) {
  return <div className={cn('h-14 w-px shrink-0 bg-neutral-200', className)} aria-hidden />
}

const ROLE_LABEL_KEYS: Record<string, { key: string; fallback: string }> = {
  CAB_ADMIN: { key: 'cab.header.roles.cabAdmin', fallback: 'CAB Admin' },
  OWNER: { key: 'cab.header.roles.owner', fallback: 'Owner' },
  ADMIN: { key: 'cab.header.roles.admin', fallback: 'Administrator' },
  LEAD_AUDITOR: { key: 'cab.header.roles.leadAuditor', fallback: 'Lead Auditor' },
  AUDITOR: { key: 'cab.header.roles.auditor', fallback: 'Auditor' },
  TECHNICAL_REVIEWER: { key: 'cab.header.roles.technicalReviewer', fallback: 'Technical Reviewer' },
  DECISION_MAKER: { key: 'cab.header.roles.decisionMaker', fallback: 'Decision Maker' },
}

function humanizeIdentifier(raw: string): string {
  return raw
    .trim()
    .replace(/[._-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
}

function fallbackNameFromEmail(email?: string | null): string {
  if (!email) return ''
  const localPart = email.split('@')[0]?.trim() ?? ''
  return localPart ? humanizeIdentifier(localPart) : ''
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
  // Only set on pages that actually run a tour (e.g. the dashboard) — this
  // header is shared with onboarding screens that don't, so the button stays
  // hidden there instead of crashing.
  const tour = useOptionalTour()
  const [now, setNow] = useState(() => new Date())
  const cabDisplayName = useCabDisplayName()
  const { access } = useCabAccess() // the clock below follows the CAB's time zone
  const { pathname } = useLocation()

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

  const userName =
    access?.member?.name ||
    session?.user?.fullName?.trim() ||
    cabDisplayName ||
    fallbackNameFromEmail(session?.user?.email)
  const rawRoleName = (session?.user?.role?.name ?? session?.role?.name ?? '').trim()
  const mappedRole = rawRoleName ? ROLE_LABEL_KEYS[rawRoleName.toUpperCase()] : undefined
  const roleName = access?.member
    ? roleNames(t, access.member.roles)
    : mappedRole
    ? t(mappedRole.key, mappedRole.fallback)
    : rawRoleName
      ? humanizeIdentifier(rawRoleName)
      : ''

  return (
    <>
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

        <ProfileMenu
          name={userName}
          caption={roleName}
          details={[session?.user?.email ?? '', cabDisplayName, roleName]}
          links={[
            { label: t('cab.header.cabProfile'), icon: BuildingIcon, to: ROUTES.cabCompanyProfile },
            { label: t('subscription.title'), icon: CrownIcon, to: ROUTES.cabSubscription },
          ].filter((link) => !access || canOpenPage(access, link.to))}
        />
      </div>
    </header>
    {access && isViewOnly(access, pathname) && (
      <p role="note" className="border-b border-[#dbe6ff] bg-[#f4f7ff] px-4 py-2.5 text-[13px] font-medium text-primary sm:px-6">{t('memberAccess.viewOnly')}</p>
    )}
    </>
  )
}