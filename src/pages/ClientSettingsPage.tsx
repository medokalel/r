import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AppLayout } from '@/components/layout/AppLayout'
import { AccreditationHeader } from '@/components/dashboard/AccreditationHeader'
import { Button } from '@/components/ui/Button'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { useDirection } from '@/context/DirectionContext'
import {
  AppIcon,
  ArrowRightIcon,
  BuildingsIcon,
  DocumentFileIcon,
  WalletCardIcon,
} from '@/components/icons'
import { getAuthSession } from '@/lib/authStorage'
import { ROUTES } from '@/lib/routes'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

const CLIENT_PREFS_STORAGE_KEY = 'icasco_client_notification_prefs_v1'

interface ClientNotificationPrefs {
  applicationUpdates: boolean
  offersAndInvoices: boolean
  auditsAndFindings: boolean
  certificatesAndRenewals: boolean
}

const DEFAULT_CLIENT_PREFS: ClientNotificationPrefs = {
  applicationUpdates: true,
  offersAndInvoices: true,
  auditsAndFindings: true,
  certificatesAndRenewals: true,
}

function loadClientPrefs(): ClientNotificationPrefs {
  try {
    const raw = localStorage.getItem(CLIENT_PREFS_STORAGE_KEY)
    if (!raw) return DEFAULT_CLIENT_PREFS
    return { ...DEFAULT_CLIENT_PREFS, ...JSON.parse(raw) }
  } catch {
    return DEFAULT_CLIENT_PREFS
  }
}

export function ClientSettingsPage() {
  const { t } = useTranslation()
  const { lang, setLanguage } = useDirection()
  const session = getAuthSession()
  const isArabic = lang === 'ar'
  const [prefs, setPrefs] = useState<ClientNotificationPrefs>(loadClientPrefs)

  const orgName =
    session?.organization?.name?.trim() || t('settingsPage.clientDefaultName')
  const email = session?.user?.email ?? ''

  const handleLanguageChange = (nextLang: 'en' | 'ar') => {
    if ((nextLang === 'ar' && isArabic) || (nextLang === 'en' && !isArabic)) return
    setLanguage(nextLang)
    toast.success(t('settingsPage.languageUpdated'))
  }

  const togglePref = (key: keyof ClientNotificationPrefs) => {
    setPrefs((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const handleSavePrefs = () => {
    try {
      localStorage.setItem(CLIENT_PREFS_STORAGE_KEY, JSON.stringify(prefs))
      toast.success(t('settingsPage.preferencesSaved'))
    } catch {
      toast.error(t('common.error'))
    }
  }

  const quickLinks = [
    {
      key: 'companyProfile',
      title: t('settingsPage.clientLinks.companyProfileTitle'),
      description: t('settingsPage.clientLinks.companyProfileDesc'),
      href: ROUTES.companyProfile,
      icon: BuildingsIcon,
    },
    {
      key: 'agreements',
      title: t('settingsPage.clientLinks.agreementsTitle'),
      description: t('settingsPage.clientLinks.agreementsDesc'),
      href: ROUTES.agreements,
      icon: DocumentFileIcon,
    },
    {
      key: 'wallet',
      title: t('settingsPage.clientLinks.walletTitle'),
      description: t('settingsPage.clientLinks.walletDesc'),
      href: ROUTES.wallet,
      icon: WalletCardIcon,
    },
  ]

  const notificationItems: { key: keyof ClientNotificationPrefs; title: string; desc: string }[] = [
    {
      key: 'applicationUpdates',
      title: t('settingsPage.notifications.clientApplicationsTitle'),
      desc: t('settingsPage.notifications.clientApplicationsDesc'),
    },
    {
      key: 'offersAndInvoices',
      title: t('settingsPage.notifications.clientOffersTitle'),
      desc: t('settingsPage.notifications.clientOffersDesc'),
    },
    {
      key: 'auditsAndFindings',
      title: t('settingsPage.notifications.clientAuditsTitle'),
      desc: t('settingsPage.notifications.clientAuditsDesc'),
    },
    {
      key: 'certificatesAndRenewals',
      title: t('settingsPage.notifications.clientCertificatesTitle'),
      desc: t('settingsPage.notifications.clientCertificatesDesc'),
    },
  ]

  return (
    <AppLayout>
      <AccreditationHeader titleKey="nav.settings" />

      <div className="flex min-w-0 flex-1 flex-col gap-5 overflow-x-hidden overflow-y-auto p-3 sm:p-5">
        <div className="flex flex-col gap-1">
          <h1 className="text-[24px] font-bold text-neutral-900">{t('settingsPage.title')}</h1>
          <p className="text-[14px] text-neutral-500">{t('settingsPage.clientSubtitle')}</p>
        </div>

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          {/* Account Summary */}
          <section className="flex flex-col justify-between gap-5 rounded-[16px] border border-[#ececec] bg-white p-5 sm:p-6">
            <div className="flex flex-col gap-4">
              <div>
                <h2 className="text-[17px] font-semibold text-neutral-900">
                  {t('settingsPage.accountSectionTitle')}
                </h2>
                <p className="mt-1 text-[13px] text-neutral-500">
                  {t('settingsPage.clientAccountDesc')}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3.5 rounded-[12px] border border-[#edf0f5] bg-[#f8faff] p-4">
                <UserAvatar className="size-12 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold text-neutral-900">{orgName}</p>
                  {email && <p className="truncate text-[13px] text-neutral-500">{email}</p>}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link to={ROUTES.companyProfile}>
                <Button variant="primary">{t('settingsPage.openCompanyProfile')}</Button>
              </Link>
              <Link to={ROUTES.forgotPassword}>
                <Button variant="outline">{t('settingsPage.changePassword')}</Button>
              </Link>
            </div>
          </section>

          {/* Language Preference */}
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

        {/* Organization & Account Sections */}
        <section className="flex flex-col gap-4 rounded-[16px] border border-[#ececec] bg-white p-5 sm:p-6">
          <div>
            <h2 className="text-[17px] font-semibold text-neutral-900">
              {t('settingsPage.clientQuickLinksTitle')}
            </h2>
            <p className="mt-1 text-[13px] text-neutral-500">
              {t('settingsPage.clientQuickLinksDesc')}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {quickLinks.map((item) => (
              <Link
                key={item.key}
                to={item.href}
                className="group flex items-start justify-between gap-3 rounded-[14px] border border-[#ececec] bg-white p-4 transition-all hover:border-primary/35 hover:bg-[#f8faff]"
              >
                <div className="flex items-start gap-3.5">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-[#f3f6fd] text-primary transition-colors group-hover:bg-primary group-hover:text-white">
                    <AppIcon icon={item.icon} size={20} />
                  </span>
                  <div>
                    <h3 className="text-[15px] font-semibold text-neutral-900 group-hover:text-primary">
                      {item.title}
                    </h3>
                    <p className="mt-1 text-[12.5px] leading-relaxed text-neutral-500">
                      {item.description}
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
      </div>
    </AppLayout>
  )
}
