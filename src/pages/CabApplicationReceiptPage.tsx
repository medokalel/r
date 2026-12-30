import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { localizedCountry } from '@/lib/countries'
import { askPdfLanguage } from '@/lib/pdfLanguage'
import { CabLayout } from '@/components/layout/CabLayout'
import { WorkflowProgressCard } from '@/components/dashboard/cab/WorkflowProgressCard'
import {
  AppIcon,
  BuildingsIcon,
  CalendarIcon,
  CertificateBadgeIcon,
  DocumentTextOutlineIcon,
  DownloadIcon,
  FileTextIcon,
  GlobeIcon,
  MailIcon,
  ReceiptIcon,
  SettingsIcon,
  UsersIcon,
} from '@/components/icons'
import { Button } from '@/components/ui/Button'
import { ErrorState } from '@/components/ui/ErrorState'
import { CabHeader } from '@/components/dashboard/cab/CabHeader'
import { ApplicationPicker } from '@/components/dashboard/cab/ApplicationPicker'
import {
  getCabApplicationReceipt,
  type CabApplicationReceipt,
} from '@/lib/api/cabApplicationReceiptApi'
import { useCabSidebar } from '@/context/CabSidebarContext'
import { ROUTES, cabApplicationReceiptPath, cabApplicationReviewPath } from '@/lib/routes'
import { resolvePublicAssetUrl } from '@/lib/publicAssetUrl'
import { cn } from '@/lib/utils'
import { useFitScale } from '@/lib/useFitScale'
import { DashboardTourStep } from '@/components/dashboard/DashboardTourStep'
import { APPLICATION_STATUS_LABEL_KEYS } from '@/lib/applicationStatus'
import { useCabApplicationWorkflow } from '@/lib/api/cabWorkflowReality'
import type { WorkflowStep } from '@/lib/workflowSteps'
import { exportUnifiedDocumentPdf } from '@/lib/export/exportDocument'
import { useApplicationReceiptTourSteps } from '@/config/applicationReceiptTourSteps'

const cardClassName = 'rounded-[16px] border border-[#ececec] bg-white'

const ORGANIZATION_TYPE_KEYS: Record<string, string> = {
  GOVERNMENT: 'accreditation.form.governmentSector',
  PRIVATE: 'accreditation.form.privateSector',
  THIRD_PARTY: 'accreditation.form.thirdParty',
}

const languagesText = (names: string[], t: TFunction) =>
  names.map((name) => t(`cab.competence.languages.${name.toLowerCase()}`, name)).join(' / ')

/** The scope the client wrote for its certificate, in the reader's language when it was given in both. */
const scopeText = (receipt: CabApplicationReceipt, lang: string) =>
  (lang.startsWith('ar') ? receipt.scopeAr : receipt.scopeEn) || receipt.scopeEn || receipt.scopeAr

function InitialsAvatar({ name }: { name: string }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase()
  return (
    <span className="flex size-[22px] items-center justify-center rounded-full bg-[#7c3aed] text-[9px] font-bold text-white" aria-hidden>
      {initials}
    </span>
  )
}

function ClientLogo({ url }: { url: string }) {
  const [failed, setFailed] = useState(false)
  return (
    <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-[8px] border border-neutral-200 bg-white">
      {url && !failed ? (
        <img src={resolvePublicAssetUrl(url)} alt="" className="size-full object-contain" onError={() => setFailed(true)} />
      ) : (
        <AppIcon icon={BuildingsIcon} size={26} className="text-[#1236a3]" />
      )}
    </div>
  )
}

/** Page titles carry their flow number ("4. Application Receipt"); the heading shows the title alone. */
function stripNumberedTitle(title: string) {
  return title.replace(/^\d+\.\s*/, '')
}

function StatusBadge({
  label,
  variant,
  className,
}: {
  label: string
  variant: 'received' | 'inProgress' | 'pending' | 'completed' | 'rejected'
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold leading-none',
        variant === 'received' && 'bg-[#eafaf1] text-[#2ecc70]',
        variant === 'inProgress' && 'bg-[#e8edfc] text-[#1236a3]',
        variant === 'pending' && 'bg-[#f3f4f6] text-[#6b7280]',
        variant === 'completed' && 'bg-[#eafaf1] text-[#2ecc70]',
        variant === 'rejected' && 'bg-[#fee2e2] text-[#b42318]',
        className
      )}
    >
      {label}
    </span>
  )
}

/** Finding 11: the receipt shows the application's real status instead of a fixed "Received". */
function ReceiptStatusBadge({ status }: { status: string }) {
  const { t } = useTranslation()
  const key =
    APPLICATION_STATUS_LABEL_KEYS[status as keyof typeof APPLICATION_STATUS_LABEL_KEYS] ?? 'submitted'
  const variant: 'received' | 'inProgress' | 'pending' | 'completed' | 'rejected' =
    status === 'REJECTED' || status === 'QUOTATION_REJECTED'
      ? 'rejected'
      : status === 'APPROVED' || status === 'QUOTATION_ACCEPTED'
        ? 'completed'
        : status === 'UNDER_REVIEW' || status === 'QUOTATION_CREATED' || status === 'QUOTATION_ISSUED'
          ? 'inProgress'
          : 'pending'
  return <StatusBadge label={t(`cab.applicationRegister.status.${key}`)} variant={variant} />
}

function ClientSummaryRowField({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex min-w-0 items-baseline gap-x-2 sm:gap-x-3">
      <span className="w-[96px] shrink-0 text-[11px] font-bold leading-snug text-[#8a96a8] sm:w-[112px]">
        {label}
      </span>
      <div className="min-w-0 break-words text-[11px] font-bold leading-snug text-[#464646]">{value || '—'}</div>
    </div>
  )
}

function ClientSummaryStackField({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="text-[11px] font-bold leading-tight text-[#8a96a8]">{label}</span>
      <div className="break-words text-[11px] font-bold leading-snug text-[#464646]">{value || '—'}</div>
    </div>
  )
}

function DetailField({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) {
  return (
    <div className="flex min-w-0 items-start gap-2.5">
      <span className="flex h-[18px] w-[22px] shrink-0 items-center justify-center text-[#1236a3] [&_svg]:size-[18px]">{icon}</span>
      <div className="min-w-0">
        <p className="text-[12px] font-bold leading-[18px] text-[#8a96a8]">{label}</p>
        <div className="mt-1 break-words text-[13px] font-bold leading-snug text-[#464646]">{value || '—'}</div>
      </div>
    </div>
  )
}

function PrimaryStandardsTags({ standards }: { standards: string[] }) {
  const { expanded } = useCabSidebar()

  return (
    <div
      className={cn(
        'flex min-w-0 max-w-full items-center gap-1.5',
        expanded ? 'flex-wrap' : 'flex-nowrap'
      )}
    >
      {standards.map((standard) => (
        <span
          key={standard}
          className={cn(
            'inline-flex items-center justify-center whitespace-nowrap rounded-[4px] bg-[#F3F6FD] font-semibold text-[#1236a3]',
            expanded ? 'px-2 py-1 text-[11px]' : 'shrink-0 px-1.5 py-1 text-[10px]'
          )}
        >
          {standard}
        </span>
      ))}
    </div>
  )
}

function ReceiptSummaryCard({ receipt }: { receipt: CabApplicationReceipt }) {
  const { t } = useTranslation()

  return (
    <section className={cn(cardClassName, 'min-w-0 overflow-hidden p-3 sm:p-5')}>
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-[#e8edfc] text-[#1236a3]">
          <AppIcon icon={ReceiptIcon} size={20} />
        </span>
        <span className="text-[18px] font-bold leading-none text-[#464646] sm:text-[20px]">
          {receipt.referenceNo}
        </span>
        <ReceiptStatusBadge status={receipt.status} />
      </div>

      <div className="mt-5 grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 xl:grid-cols-5">
        <DetailField
          icon={<AppIcon icon={UsersIcon} size={18} />}
          label={t('cab.applications.receipt.summary.client')}
          value={receipt.clientName}
        />
        <DetailField
          icon={<AppIcon icon={FileTextIcon} size={18} />}
          label={t('cab.applications.receipt.summary.applicationType')}
          value={t(`cab.quotationFlow.requestType.${receipt.requestType}`)}
        />
        <DetailField
          icon={<AppIcon icon={SettingsIcon} size={18} />}
          label={t('cab.applications.receipt.summary.certificationBody')}
          value={receipt.certificationBody}
        />
        <DetailField
          icon={receipt.receivedBy ? <InitialsAvatar name={receipt.receivedBy} /> : <AppIcon icon={UsersIcon} size={18} />}
          label={t('cab.applications.receipt.summary.receivedBy')}
          value={receipt.receivedBy || t('cab.applications.receipt.notReceivedYet')}
        />
        <DetailField
          icon={<AppIcon icon={CalendarIcon} size={18} />}
          label={t('cab.applications.receipt.summary.receivedOn')}
          value={
            <>
              <span className="block">{receipt.receivedOnDate || '—'}</span>
              <span className="block text-[12px] font-semibold">{receipt.receivedOnTime}</span>
            </>
          }
        />
      </div>
    </section>
  )
}

export function CabApplicationReceiptPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const scale = useFitScale()
  const { applicationId } = useParams()
  const [searchParams] = useSearchParams()
  const clientId = searchParams.get('clientId') ?? undefined
  const [receipt, setReceipt] = useState<CabApplicationReceipt | null>(null)
  const [loading, setLoading] = useState(Boolean(applicationId))
  const [attempt, setAttempt] = useState(0)

  const tourSteps = useApplicationReceiptTourSteps()
  const workflowSteps = useCabApplicationWorkflow(t, {
    applicationId,
    orderNumber: receipt?.referenceNo,
    organizationId: clientId,
    status: receipt?.status,
  })

  useEffect(() => {
    if (!applicationId) {
      setReceipt(null)
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    getCabApplicationReceipt(applicationId, clientId).then((data) => {
      if (!cancelled) {
        setReceipt(data)
        setLoading(false)
      }
    })
    return () => {
      cancelled = true
    }
  }, [applicationId, clientId, attempt])

  if (!applicationId) {
    return (
      <CabLayout>
        <CabHeader title={t('cab.applications.receipt.title')} />
        <div className="flex flex-1 flex-col gap-5 overflow-auto p-6">
          <ApplicationPicker
            title={t('cab.applications.receipt.selectApplication')}
            hint={t('cab.applications.receipt.selectApplicationHint')}
            actionLabel={t('cab.applications.receipt.openSelected')}
            allowedStatuses={['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED']}
            onSelect={(application) =>
              navigate(cabApplicationReceiptPath(application.id, application.clientId || undefined))
            }
          />
        </div>
      </CabLayout>
    )
  }

  if (!loading && !receipt) {
    return (
      <CabLayout className="bg-white">
        <CabHeader title={stripNumberedTitle(t('cab.applications.receipt.title'))} />
        <ErrorState onRetry={() => setAttempt((n) => n + 1)} className="flex-1" />
      </CabLayout>
    )
  }

  if (loading || !receipt) {
    return (
      <CabLayout className="bg-white">
        <div className="flex flex-1 items-center justify-center p-6 text-[14px] text-neutral-500">
          {t('common.loading')}
        </div>
      </CabLayout>
    )
  }

  // the marks keep the day before the time inside Arabic text
  const receivedOn = receipt.receivedOnDate && `\u2066${receipt.receivedOnDate} ${receipt.receivedOnTime}\u2069`

  return (
    <CabLayout
      className="bg-white"
      tourId="cab-application-receipt"
      tourSteps={tourSteps}
    >
        <DashboardTourStep steps={tourSteps} stepId="header">
          <div>
            <CabHeader title={stripNumberedTitle(t('cab.applications.receipt.title'))} />
          </div>
        </DashboardTourStep>

      <div className="flex min-w-0 flex-1 overflow-hidden bg-white">
        <div className="flex min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-auto bg-white">
          <div className="flex min-w-0 flex-col gap-4 p-3 sm:gap-5 sm:p-5 lg:p-6">
          <div className="grid min-w-0 grid-cols-1 items-stretch gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
            <div className="flex min-w-0 flex-col gap-4 sm:gap-5" style={{ zoom: scale }}>
            <DashboardTourStep steps={tourSteps} stepId="page-header">
              <div className="flex flex-col gap-4">
                <nav
                  className="flex min-w-0 flex-wrap items-center gap-2 text-[13px]"
                  aria-label="breadcrumb"
                >
                  <Link to={ROUTES.workspace} className="font-light text-neutral-400 hover:text-primary">
                    {t('cab.applications.receipt.breadcrumb.home')}
                  </Link>
                  <Chevron />
                  <Link to={ROUTES.cabApplicationRegister} className="font-light text-neutral-400 hover:text-primary">
                    {t('cab.applications.receipt.breadcrumb.applications')}
                  </Link>
                  <Chevron />
                  <Link to={cabApplicationReviewPath(receipt.id, clientId)} className="font-light text-neutral-400 hover:text-primary">
                    {receipt.referenceNo}
                  </Link>
                  <Chevron />
                  <span className="font-medium text-neutral-700">
                    {t('cab.applications.receipt.breadcrumb.current')}
                  </span>
                </nav>
                <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
                  <div>
                    <div className="flex flex-wrap items-center gap-3">
                      <h1 className="text-[28px] font-bold leading-tight text-neutral-900">
                        {stripNumberedTitle(t('cab.applications.receipt.title'))}
                      </h1>
                      <ReceiptStatusBadge status={receipt.status} />
                    </div>
                    <p className="mt-1 text-[14px] text-neutral-500">
                      {t('cab.applications.receipt.subtitle')}
                    </p>
                  </div>
                  <div className="flex w-full shrink-0 flex-wrap items-center justify-end gap-3 sm:w-auto print:hidden">
                    <Button
                      variant="outline"
                      className="w-full sm:w-auto h-11 px-4 text-[14px] font-medium"
                      icon={<AppIcon icon={DownloadIcon} size={18} />}
                      onClick={async () => {
                        const pdf = await askPdfLanguage()
                        if (!pdf) return
                        const { t, lang } = pdf
                        const statusKey =
                          APPLICATION_STATUS_LABEL_KEYS[
                            receipt.status as keyof typeof APPLICATION_STATUS_LABEL_KEYS
                          ] ?? 'submitted'
                        const statusText = t(`cab.applicationRegister.status.${statusKey}`)
                        void exportUnifiedDocumentPdf({
                          lang,
                          fileBase: `receipt_${receipt.referenceNo}`,
                          eyebrow: stripNumberedTitle(t('cab.applications.receipt.title')),
                          title: `${stripNumberedTitle(t('cab.applications.receipt.title'))} — ${receipt.referenceNo}`,
                          heroMeta: [statusText, receipt.receivedOnDate].filter(Boolean).join(' · '),
                          cabName: receipt.certificationBody || undefined,
                          metadata: [
                            { label: t('cab.applications.receipt.summary.client'), value: receipt.clientName },
                            { label: t('cab.applications.receipt.summary.referenceNo'), value: receipt.referenceNo },
                            { label: t('cab.applications.receipt.summary.certificationBody'), value: receipt.certificationBody || '—' },
                            { label: t('cab.applications.receipt.fields.primaryStandard'), value: receipt.standards.join(', ') || '—' },
                            { label: t('cab.applications.receipt.summary.applicationType'), value: t(`cab.quotationFlow.requestType.${receipt.requestType}`) },
                            { label: t('cab.applications.receipt.summary.receivedOn'), value: receivedOn || '—' },
                            { label: t('cab.applications.receipt.summary.receivedBy'), value: receipt.receivedBy || t('cab.applications.receipt.notReceivedYet') },
                            { label: t('cab.applications.receipt.fields.accreditationBody'), value: receipt.accreditationBody || '—' },
                          ],
                          sections: [
                            {
                              title: t('cab.applications.receipt.sections.applicationDetails'),
                              fields: [
                                { label: t('cab.applicationRegister.columns.status'), value: statusText },
                                { label: t('cab.applications.receipt.summary.applicationDate'), value: receipt.receivedOnDate || '—' },
                                { label: t('cab.applications.receipt.fields.numberOfSites', 'Number of sites'), value: receipt.numberOfSites },
                                { label: t('cab.applications.receipt.fields.auditLanguage', 'Audit language'), value: languagesText(receipt.languages, t) || '—' },
                                { label: t('cab.applications.receipt.fields.registrationNo', 'Commercial Register'), value: receipt.client.registrationLicenseNo || '—' },
                                { label: t('cab.applications.receipt.fields.country', 'Country'), value: localizedCountry(receipt.client.country || '—', lang) },
                              ],
                              paragraphs: scopeText(receipt, lang) ? [scopeText(receipt, lang)] : undefined,
                            },
                          ],
                        })
                      }}
                    >
                      {t('cab.applications.receipt.actions.downloadReceipt')}
                    </Button>
                    <Button
                      variant="outline"
                      className="w-full sm:w-auto h-11 px-4 text-[14px] font-medium"
                      icon={<PrintIcon />}
                      onClick={() => window.print()}
                    >
                      {t('cab.applications.receipt.actions.printReceipt')}
                    </Button>
                  </div>
                </div>
              </div>
            </DashboardTourStep>

            <DashboardTourStep steps={tourSteps} stepId="receipt-summary">
              <ReceiptSummaryCard receipt={receipt} />
            </DashboardTourStep>

            {receivedOn && <div className="flex items-start gap-3 rounded-[8px] bg-[#f0fdf4] px-5 py-4">
              <SuccessAlertCheckIcon />
              <div className="min-w-0">
                <p className="text-[14px] font-bold leading-snug text-[#464646]">
                  {t('cab.applications.receipt.successTitle')}
                </p>
                <p className="mt-0.5 text-[13px] font-normal leading-snug text-[#6b7280]">
                  {t('cab.applications.receipt.successDescription', { date: receivedOn })}
                </p>
              </div>
            </div>}

            <DashboardTourStep steps={tourSteps} stepId="application-details">
              <section className={cn(cardClassName, 'min-w-0 overflow-hidden p-3 sm:p-5')}>
                <h2 className="mb-5 text-[15px] font-bold text-[#464646]">
                  {t('cab.applications.receipt.sections.applicationDetails')}
                </h2>
                <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_1px_minmax(0,1fr)_1px_minmax(0,1fr)] lg:gap-0">
                  <div className="flex min-w-0 max-w-full flex-col gap-5 overflow-hidden lg:pr-4 xl:pr-8">
                    <DetailField
                      icon={<AppIcon icon={FileTextIcon} size={18} />}
                      label={t('cab.applications.receipt.fields.applicationType')}
                      value={t(`cab.quotationFlow.requestType.${receipt.requestType}`)}
                    />
                    <DetailField
                      icon={<AppIcon icon={DocumentTextOutlineIcon} size={18} />}
                      label={t('cab.applications.receipt.fields.primaryStandard')}
                      value={receipt.standards.length > 0 && <PrimaryStandardsTags standards={receipt.standards} />}
                    />
                    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                      <DetailField
                          icon={<AppIcon icon={CalendarIcon} size={18} />}
                        label={t('cab.applications.receipt.fields.expectedStage1Date')}
                        value={receipt.expectedStage1Date}
                      />
                      <DetailField
                          icon={<AppIcon icon={BuildingsIcon} size={18} />}
                        label={t('cab.applications.receipt.fields.numberOfSites')}
                        value={receipt.numberOfSites}
                      />
                    </div>
                  </div>

                  <div className="hidden bg-[#ececec] lg:block" aria-hidden />

                  <div className="flex min-w-0 flex-col gap-5 lg:px-4 xl:px-8">
                    <DetailField
                      icon={<AppIcon icon={SettingsIcon} size={18} />}
                      label={t('cab.applications.receipt.fields.certificationBody')}
                      value={receipt.certificationBody}
                    />
                    <DetailField
                      icon={<AppIcon icon={CertificateBadgeIcon} size={18} />}
                      label={t('cab.applications.receipt.fields.accreditationBody')}
                      value={receipt.accreditationBody}
                    />
                    <DetailField
                      icon={<AppIcon icon={GlobeIcon} size={18} />}
                      label={t('cab.applications.receipt.fields.auditLanguage')}
                      value={languagesText(receipt.languages, t)}
                    />
                  </div>

                  <div className="hidden bg-[#ececec] lg:block" aria-hidden />

                  <div className="flex min-w-0 flex-col gap-5 lg:pl-4 xl:pl-8">
                    <DetailField
                      icon={<AppIcon icon={CalendarIcon} size={18} />}
                      label={t('cab.applications.receipt.fields.applicationDate')}
                      value={receipt.receivedOnDate}
                    />
                    <DetailField
                      icon={<AppIcon icon={CalendarIcon} size={18} />}
                      label={t('cab.applications.receipt.fields.applicationReceivedDate')}
                      value={receivedOn}
                    />
                    <DetailField
                      icon={<AppIcon icon={FileTextIcon} size={18} />}
                      label={t('cab.applications.receipt.fields.referenceNo')}
                      value={receipt.referenceNo}
                    />
                  </div>
                </div>
              </section>
            </DashboardTourStep>

            <DashboardTourStep steps={tourSteps} stepId="client-summary">
              <div className="grid min-w-0 grid-cols-1 items-stretch gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(240px,1fr)]">
                <section className={cn(cardClassName, 'min-w-0 p-4')}>
                  <h2 className="mb-3 text-[15px] font-bold text-[#464646]">
                    {t('cab.applications.receipt.sections.clientSummary')}
                  </h2>

                  <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_1px_minmax(0,1fr)] md:gap-0">
                    <div className="min-w-0 md:pe-5">
                      <div className="flex items-center gap-4">
                        <ClientLogo url={receipt.client.logoUrl} />
                        <div className="min-w-0 space-y-1">
                          <p className="text-[17px] font-semibold text-neutral-900">{receipt.clientName}</p>
                          <span className="inline-flex items-center rounded-[6px] bg-[#f4fcf7] px-2 py-0.5 text-[12px] font-medium text-[#26a65b]">
                            {t('cab.applications.receipt.client.registeredClient')}
                          </span>
                        </div>
                      </div>
                      <div className="mt-4 flex flex-col gap-2.5">
                        <ClientSummaryRowField
                          label={t('cab.applications.receipt.client.clientId')}
                          value={receipt.client.code}
                        />
                        <ClientSummaryRowField
                          label={t('cab.applications.receipt.client.organizationType')}
                          value={receipt.client.organizationType in ORGANIZATION_TYPE_KEYS ? t(ORGANIZATION_TYPE_KEYS[receipt.client.organizationType]) : receipt.client.organizationType}
                        />
                        <ClientSummaryRowField
                          label={t('cab.applications.receipt.client.country')}
                          value={
                            <span className="inline-flex items-center gap-1.5">
                              {/^[A-Za-z]{2}$/.test(receipt.client.country) && (
                                <img
                                  src={`https://flagcdn.com/w40/${receipt.client.country.toLowerCase()}.png`}
                                  alt=""
                                  className="h-3.5 w-[21px] shrink-0 rounded-[2px] object-cover"
                                />
                              )}
                              {receipt.client.country ? localizedCountry(receipt.client.country, i18n.language) : '—'}
                            </span>
                          }
                        />
                      </div>
                    </div>

                    <div className="hidden bg-[#ececec] md:block" aria-hidden />

                    <div className="flex min-w-0 flex-col gap-3.5 md:ps-5">
                      <ClientSummaryStackField
                        label={t('cab.applications.receipt.client.legalEntityName')}
                        value={receipt.client.legalEntityName}
                      />
                      <ClientSummaryStackField
                        label={t('cab.applications.receipt.client.registrationLicenseNo')}
                        value={receipt.client.registrationLicenseNo}
                      />
                      <ClientSummaryStackField
                        label={t('cab.applications.receipt.client.industry')}
                        value={receipt.client.industry}
                      />
                    </div>
                  </div>
                </section>

                <section className={cn(cardClassName, 'flex h-full min-w-0 flex-col p-5')}>
                  <h2 className="mb-3 text-[16px] font-bold text-[#1a1c21]">
                    {t('cab.applications.receipt.sections.scopeOfCertification')}
                  </h2>
                  <p className="text-[12px] font-normal leading-[1.5] text-[#464646]">
                    {scopeText(receipt, i18n.language) || '—'}
                  </p>
                </section>
              </div>
            </DashboardTourStep>

            <DashboardTourStep steps={tourSteps} stepId="documents-summary">
              <div className="grid min-w-0 grid-cols-1 items-stretch gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(240px,1fr)]">
                <div className="flex min-w-0 flex-col gap-3">
                  {receivedOn && <div className="flex min-w-0 items-start gap-3 rounded-[10px] border border-[#b6d0ff] bg-[#e8edfc] px-4 py-3">
                    <AppIcon icon={MailIcon} size={18} className="mt-0.5 shrink-0 text-[#1236a3]" />
                    <p className="min-w-0 text-[12px] font-medium leading-snug text-[#1236a3] sm:text-[13px]">
                      {t('cab.applications.receipt.emailConfirmation')}
                    </p>
                  </div>}
                </div>

                <DocumentsSummaryCard receipt={receipt} />
              </div>
            </DashboardTourStep>
            </div>

            <div className="hidden min-h-0 xl:flex xl:h-full xl:flex-col xl:w-[340px] xl:shrink-0">
              <ReceiptSidebarPanels steps={workflowSteps} />
            </div>
            <div className="xl:hidden">
              <ReceiptSidebarPanels steps={workflowSteps} />
            </div>
          </div>
          </div>

          <footer className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-[#ececec] bg-white px-3 py-3 sm:px-6">
            <p className="text-[12px] text-[#989898]">
              {t('cab.applications.receipt.footer.copyright')}
            </p>
            <Link to={ROUTES.privacyPolicy} className="text-[12px] text-[#1236a3] hover:underline">
              {t('cab.applications.receipt.footer.privacyPolicy')}
            </Link>
          </footer>
        </div>
      </div>
    </CabLayout>
  )
}

function Chevron() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="shrink-0 text-neutral-400 rtl-flip">
      <path d="M9 18L15 12L9 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function PrintIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M6 9V2H18V9M6 18H4C3.45 18 3 17.55 3 17V11C3 10.45 3.45 10 4 10H20C20.55 10 21 10.45 21 11V17C21 17.55 20.55 18 20 18H18M6 14H18V22H6V14Z"
        stroke="currentColor"
        strokeWidth="2.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function ReceiptSidebarPanels({ steps }: { steps: WorkflowStep[] }) {
  const { t } = useTranslation()

  return (
    <WorkflowProgressCard
      steps={steps}
      title={t('cab.applications.receipt.sections.workflowProgress')}
      statusLabels={{
        completed: t('cab.applications.receipt.workflow.completed'),
        inProgress: t('cab.applications.receipt.workflow.inProgress'),
        pending: t('cab.applications.receipt.workflow.pending'),
      }}
    />
  )
}

function DocumentsSummaryCard({ receipt }: { receipt: CabApplicationReceipt }) {
  const { t } = useTranslation()

  return (
    <section className={cn(cardClassName, 'flex h-full min-w-0 flex-col p-4 shadow-sm')}>
      <h2 className="mb-4 text-[14px] font-bold text-[#464646]">
        {t('cab.applications.receipt.sections.documentsSummary')}
      </h2>
      <div className="flex flex-1 flex-col gap-3.5">
        <DocumentRow
          label={t('cab.applications.receipt.documents.total')}
          value={receipt.documents.total}
          icon="total"
        />
        <DocumentRow
          label={t('cab.applications.receipt.documents.reviewed')}
          value={receipt.documents.reviewed}
          icon="reviewed"
        />
        <DocumentRow
          label={t('cab.applications.receipt.documents.waiting')}
          value={receipt.documents.total - receipt.documents.reviewed}
          icon="waiting"
        />
        <Link to={cabApplicationReviewPath(receipt.id)} className="mt-auto pt-1 text-[13px] font-semibold text-primary hover:underline print:hidden">
          {t('cab.applications.receipt.actions.viewAllDocuments')}
        </Link>
      </div>
    </section>
  )
}

function SuccessAlertCheckIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" className="mt-0.5 shrink-0" aria-hidden>
      <circle cx="10" cy="10" r="10" fill="#22c55e" />
      <path
        d="M6 10.5L8.5 13L14 7.5"
        stroke="white"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function DocumentRow({
  label,
  value,
  icon,
}: {
  label: string
  value: number
  icon: 'total' | 'reviewed' | 'waiting'
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-[13px] font-medium text-[#666]">{label}</span>
      <div className="flex items-center gap-1.5">
        <span className="min-w-[1ch] text-end text-[13px] font-bold text-[#464646]">{value}</span>
        {icon !== 'total' ? (
          <span
            className={cn(
              'flex size-5 items-center justify-center rounded-full text-[10px] font-bold',
              icon === 'reviewed' && 'bg-[#eafaf1] text-[#22c55e]',
              icon === 'waiting' && 'bg-[#fff7e6] text-[#d97706]'
            )}
            aria-hidden
          >
            {icon === 'reviewed' ? '✓' : '◷'}
          </span>
        ) : (
          <span className="size-5 shrink-0" aria-hidden />
        )}
      </div>
    </div>
  )
}
