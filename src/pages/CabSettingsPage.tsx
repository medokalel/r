import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CabLayout } from '@/components/layout/CabLayout'
import { CabHeader } from '@/components/dashboard/cab/CabHeader'
import { Button } from '@/components/ui/Button'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { useDirection } from '@/context/DirectionContext'
import {
  AppIcon,
  ArrowRightIcon,
  BuildingsIcon,
  ExportIcon,
  FileTextIcon,
  SettingsIcon,
  ShieldIcon,
  TaskSquareIcon,
} from '@/components/icons'
import { getAuthSession } from '@/lib/authStorage'
import { useCabDisplayName } from '@/lib/useCabDisplayName'
import { ROUTES } from '@/lib/routes'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { canOpenPage, roleNames } from '@/lib/subscription/access'
import { May } from '@/components/auth/InPlan'
import { useCabAccess } from '@/lib/subscription/store'

const PREFS_STORAGE_KEY = 'icasco_cab_notification_prefs_v1'

interface CabNotificationPrefs {
  applicationSubmissions: boolean
  clientResponses: boolean
  quotationUpdates: boolean
  auditAlerts: boolean
}

const DEFAULT_PREFS: CabNotificationPrefs = {
  applicationSubmissions: true,
  clientResponses: true,
  quotationUpdates: true,
  auditAlerts: true,
}

function loadPrefs(): CabNotificationPrefs {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY)
    if (!raw) return DEFAULT_PREFS
    return { ...DEFAULT_PREFS, ...JSON.parse(raw) }
  } catch {
    return DEFAULT_PREFS
  }
}

export function CabSettingsPage() {
  const { t } = useTranslation()
  const { lang, setLanguage } = useDirection()
  const session = getAuthSession()
  const isArabic = lang === 'ar'
  const [prefs, setPrefs] = useState<CabNotificationPrefs>(loadPrefs)

  const { access } = useCabAccess()
  const displayName = useCabDisplayName()
  const cabName = access?.member?.name || displayName || t('settingsPage.cabDefaultName')
  const email = session?.user?.email ?? ''
  const rawRole = session?.user?.role
  const roleLabel = access?.member
    ? roleNames(t, access.member.roles)
    : typeof rawRole === 'string'
      ? rawRole
      : rawRole?.name ?? 'CAB_ADMIN'

  const handleLanguageChange = (nextLang: 'en' | 'ar') => {
    if ((nextLang === 'ar' && isArabic) || (nextLang === 'en' && !isArabic)) return
    setLanguage(nextLang)
    toast.success(t('settingsPage.languageUpdated'))
  }

  const togglePref = (key: keyof CabNotificationPrefs) => {
    setPrefs((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const handleSavePrefs = () => {
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs))
      toast.success(t('settingsPage.preferencesSaved'))
    } catch {
      toast.error(t('common.error'))
    }
  }

  const adminModules = [
    {
      key: 'companyProfile',
      title: t('settingsPage.modules.companyProfileTitle'),
      description: t('settingsPage.modules.companyProfileDesc'),
      href: ROUTES.cabCompanyProfile,
      icon: BuildingsIcon,
    },
    {
      key: 'activityLog',
      title: t('memberAccess.activity.title'),
      description: t('memberAccess.activity.subtitle'),
      href: ROUTES.cabActivityLog,
      icon: TaskSquareIcon,
    },
    {
      key: 'travelPolicy',
      title: t('settingsPage.modules.travelPolicyTitle'),
      description: t('settingsPage.modules.travelPolicyDesc'),
      href: ROUTES.cabTravelPolicy,
      icon: ExportIcon,
    },
    {
      key: 'sso',
      title: t('settingsPage.modules.ssoTitle'),
      description: t('settingsPage.modules.ssoDesc'),
      href: ROUTES.cabSso,
      icon: ShieldIcon,
    },
    {
      key: 'agreementTerms',
      title: t('settingsPage.modules.agreementTermsTitle'),
      description: t('settingsPage.modules.agreementTermsDesc'),
      href: ROUTES.cabAgreementTerms,
      icon: FileTextIcon,
    },
    {
      key: 'auditChecklists',
      title: t('settingsPage.modules.auditChecklistsTitle'),
      description: t('settingsPage.modules.auditChecklistsDesc'),
      href: ROUTES.cabAuditChecklists,
      icon: TaskSquareIcon,
    },
    {
      key: 'dataMigration',
      title: t('settingsPage.modules.dataMigrationTitle'),
      description: t('settingsPage.modules.dataMigrationDesc'),
      href: ROUTES.cabDataMigration,
      icon: SettingsIcon,
    },
  ].filter((module) => access && canOpenPage(access, module.href))

  const notificationItems: { key: keyof CabNotificationPrefs; title: string; desc: string }[] = [
    {
      key: 'applicationSubmissions',
      title: t('settingsPage.notifications.cabApplicationsTitle'),
      desc: t('settingsPage.notifications.cabApplicationsDesc'),
    },
    {
      key: 'clientResponses',
      title: t('settingsPage.notifications.cabResponsesTitle'),
      desc: t('settingsPage.notifications.cabResponsesDesc'),
    },
    {
      key: 'quotationUpdates',
      title: t('settingsPage.notifications.cabQuotationsTitle'),
      desc: t('settingsPage.notifications.cabQuotationsDesc'),
    },
    {
      key: 'auditAlerts',
      title: t('settingsPage.notifications.cabAuditsTitle'),
      desc: t('settingsPage.notifications.cabAuditsDesc'),
    },
  ]

  return (
    <CabLayout>
      <CabHeader title={t('settingsPage.title')} subtitle={t('settingsPage.cabSubtitle')} />

      <main className="flex flex-1 flex-col gap-6 overflow-auto p-4 sm:p-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-[24px] font-bold text-neutral-900">{t('settingsPage.title')}</h1>
          <p className="text-[14px] text-neutral-500">{t('settingsPage.cabSubtitle')}</p>
        </div>

        {/* Account & Language Grid */}
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          {/* Account & Security Card */}
          <section className="flex flex-col justify-between gap-5 rounded-[16px] border border-[#ececec] bg-white p-5 sm:p-6">
            <div className="flex flex-col gap-4">
              <div>
                <h2 className="text-[17px] font-semibold text-neutral-900">
                  {t('settingsPage.accountSectionTitle')}
                </h2>
                <p className="mt-1 text-[13px] text-neutral-500">
                  {t('settingsPage.accountSectionDesc')}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3.5 rounded-[12px] border border-[#edf0f5] bg-[#f8faff] p-4">
                <UserAvatar className="size-12 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold text-neutral-900">{cabName}</p>
                  {email && <p className="truncate text-[13px] text-neutral-500">{email}</p>}
                </div>
                <span className="rounded-full bg-[#e8edfc] px-3 py-1 text-[11px] font-semibold text-primary">
                  {roleLabel.replace(/_/g, ' ')}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <May do={ROUTES.cabCompanyProfile}>
                <Link to={ROUTES.cabCompanyProfile}>
                  <Button variant="primary">{t('settingsPage.openCompanyProfile')}</Button>
                </Link>
              </May>
              <Link to={ROUTES.forgotPassword}>
                <Button variant="outline">{t('settingsPage.changePassword')}</Button>
              </Link>
            </div>
          </section>

          {/* Language & Regional Display Card */}
          <section className="flex flex-col justify-between gap-5 rounded-[16px] border border-[#ececec] bg-white p-5 sm:p-6">
            <div>
              <h2 className="text-[17px] font-semibold text-neutral-900">
                {t('settingsPage.languageSectionTitle')}
              </h2>
              <p className="mt-1 text-[13px] text-neutral-500">
                {t('settingsPage.languageSectionDesc')}
              </p>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => handleLanguageChange('en')}
                  className={cn(
                    'flex items-center justify-between rounded-[12px] border px-4 py-3.5 text-start transition-colors',
                    !isArabic
                      ? 'border-primary bg-[#f3f6fd] text-primary'
                      : 'border-[#e5e7eb] bg-white text-neutral-700 hover:border-primary/40',
                  )}
                >
                  <div>
                    <p className="text-[14px] font-semibold">English</p>
                    <p className="text-[12px] text-neutral-500">Left-to-right (LTR)</p>
                  </div>
                  <span
                    className={cn(
                      'size-4 rounded-full border-2',
                      !isArabic ? 'border-primary bg-primary' : 'border-neutral-300',
                    )}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => handleLanguageChange('ar')}
                  className={cn(
                    'flex items-center justify-between rounded-[12px] border px-4 py-3.5 text-start transition-colors',
                    isArabic
                      ? 'border-primary bg-[#f3f6fd] text-primary'
                      : 'border-[#e5e7eb] bg-white text-neutral-700 hover:border-primary/40',
                  )}
                >
                  <div>
                    <p className="text-[14px] font-semibold">العربية</p>
                    <p className="text-[12px] text-neutral-500">من اليمين إلى اليسار (RTL)</p>
                  </div>
                  <span
                    className={cn(
                      'size-4 rounded-full border-2',
                      isArabic ? 'border-primary bg-primary' : 'border-neutral-300',
                    )}
                  />
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* Administration & Configuration Modules */}
        <section className="flex flex-col gap-4 rounded-[16px] border border-[#ececec] bg-white p-5 sm:p-6">
          <div>
            <h2 className="text-[17px] font-semibold text-neutral-900">
              {t('settingsPage.workspaceConfigTitle')}
            </h2>
            <p className="mt-1 text-[13px] text-neutral-500">
              {t('settingsPage.workspaceConfigDesc')}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {adminModules.map((mod) => (
              <Link
                key={mod.key}
                to={mod.href}
                className="group flex items-start justify-between gap-3 rounded-[14px] border border-[#ececec] bg-white p-4 transition-all hover:border-primary/35 hover:bg-[#f8faff]"
              >
                <div className="flex items-start gap-3.5">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-[#f3f6fd] text-primary transition-colors group-hover:bg-primary group-hover:text-white">
                    <AppIcon icon={mod.icon} size={20} />
                  </span>
                  <div>
                    <h3 className="text-[15px] font-semibold text-neutral-900 group-hover:text-primary">
                      {mod.title}
                    </h3>
                    <p className="mt-1 text-[12.5px] leading-relaxed text-neutral-500">
                      {mod.description}
                    </p>
                  </div>
                </div>
                <AppIcon
                  icon={ArrowRightIcon}
                  size={16}
                  className="mt-1 shrink-0 text-neutral-400 transition-transform group-hover:translate-x-0.5 group-hover:text-primary rtl:rotate-180"
                />
              </Link>
            ))}
          </div>
        </section>

        {/* Notification Preferences */}
        <section className="flex flex-col gap-4 rounded-[16px] border border-[#ececec] bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[17px] font-semibold text-neutral-900">
                {t('settingsPage.notificationsTitle')}
              </h2>
              <p className="mt-1 text-[13px] text-neutral-500">
                {t('settingsPage.notificationsDesc')}
              </p>
            </div>
            <Button type="button" variant="primary" onClick={handleSavePrefs}>
              {t('settingsPage.savePreferences')}
            </Button>
          </div>

          <div className="divide-y divide-[#f0f2f6]">
            {notificationItems.map((item) => {
              const checked = prefs[item.key]
              return (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-4 py-3.5 first:pt-1 last:pb-1"
                >
                  <div>
                    <p className="text-[14px] font-medium text-neutral-900">{item.title}</p>
                    <p className="text-[12.5px] text-neutral-500">{item.desc}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={checked}
                    onClick={() => togglePref(item.key)}
                    className={cn(
                      'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-primary/30',
                      checked ? 'bg-primary' : 'bg-neutral-200',
                    )}
                  >
                    <span
                      className={cn(
                        'inline-block size-4 transform rounded-full bg-white shadow transition-transform',
                        checked
                          ? 'translate-x-6 rtl:-translate-x-6'
                          : 'translate-x-1 rtl:-translate-x-1',
                      )}
                    />
                  </button>
                </div>
              )
            })}
          </div>
        </section>
      </main>
    </CabLayout>
  )
}
