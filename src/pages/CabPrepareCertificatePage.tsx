import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { useMay } from '@/lib/subscription/store'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { downloadCertificatePdf } from '@/lib/certificatePdf'
import { CabLayout } from '@/components/layout/CabLayout'
import { CabHeader } from '@/components/dashboard/cab/CabHeader'
import { Badge, CalloutCard, ReadOnlyField, SectionCard } from '@/components/dashboard/cab/ReviewPrimitives'
import { CertificatePreview, type CertificatePreviewData } from '@/components/dashboard/cab/certificate/CertificatePreview'
import { getCertificateTemplateOptionLabel } from '@/components/dashboard/cab/certificate/certificateTemplates'
import { CertificateContentEditor } from '@/components/dashboard/cab/certificate/CertificateContentEditor'
import { ConfigureMarksModal } from '@/components/dashboard/cab/certificate/ConfigureMarksModal'
import { WalletModalBody, WalletModalShell } from '@/components/dashboard/wallet/WalletModalShell'
import { toIsoDate } from '@/components/dashboard/companyProfile/mappers'
import { Button } from '@/components/ui/Button'
import { Checkbox } from '@/components/ui/Checkbox'
import { DatePicker } from '@/components/ui/DatePicker'
import { ErrorState } from '@/components/ui/ErrorState'
import { FormField, FormLabel } from '@/components/ui/FormField'
import { SelectField } from '@/components/ui/Select'
import { CabTourStep } from '@/components/dashboard/cab/CabDashboardTourStep'
import { usePrepareCertificateTourSteps } from '@/config/prepareCertificateTourSteps'
import {
  AppIcon,
  ArrowRightIcon,
  ChevronDownIcon,
  ExpandIcon,
  EyeIcon,
  FileTextIcon,
  InfoIcon,
  SettingsIcon,
  SuccessCircleIcon,
} from '@/components/icons'
import {
  getCertificatePreparation,
  issueCertificate,
  type CertificateLanguage,
  type CertificatePreparation,
  type IssueCertificatePayload,
  type LocalizedText,
} from '@/lib/api/cabCertificatesApi'
import { getCabProfile, type CabAccreditationRecord, type CabProfile } from '@/lib/api/cabApi'
import { CERTIFICATE_STATUS_LABEL_KEYS } from '@/lib/certificateStatus'
import {
  CERTIFICATE_LANGUAGES,
  buildInitialCertificateForm,
  buildInitialEdits,
  editsPayload,
  defaultExpiryDate,
  formatCertificateDate,
  getCertificateFormErrors,
  getSurveillanceDates,
  isCertificateFormComplete,
  parseIsoDate,
  type CertificatePreparationForm,
} from '@/lib/certificatePreparationForm'
import { getCountryOptions } from '@/lib/countries'
import { ROUTES } from '@/lib/routes'
import { cn } from '@/lib/utils'
import { isoToday } from '@/lib/timeZone'

/** Printing shows only the certificate: everything else in the page is hidden, so the saved PDF is the document. */
const PRINT_CSS = `
  @media print {
    @page { size: A4 portrait; margin: 8mm; }
    body > *:not(#certificate-print-root) { display: none !important; }
    #certificate-print-root { display: block !important; }
  }
`

const fieldErrorClassName = 'text-small-light text-error-500'
const fieldHintClassName = 'text-small-light text-neutral-500'

function PageTitle({
  actions,
  tourSteps,
}: {
  actions?: ReactNode
  tourSteps?: ReturnType<typeof usePrepareCertificateTourSteps>
}) {
  const { t } = useTranslation()

  return (
    <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
      <div>
        <h1 className="text-[28px] font-bold leading-tight text-neutral-900">{t('cab.certificatePrepare.title')}</h1>
        <p className="mt-1 text-[14px] text-neutral-500">{t('cab.certificatePrepare.subtitle')}</p>
      </div>
      {actions && (
        <div className="flex w-full items-center gap-3 sm:w-auto">
          {tourSteps ? (
            <CabTourStep steps={tourSteps} stepId="prepare-certificate-actions">
              <div className="flex w-full items-center gap-3 sm:w-auto">{actions}</div>
            </CabTourStep>
          ) : (
            actions
          )}
        </div>
      )}
    </div>
  )
}

function LoadingSkeleton() {
  return (
    <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(360px,480px)]" aria-busy>
      <div className="flex flex-col gap-5">
        {[0, 1, 2].map((index) => (
          <div key={index} className="rounded-[var(--radius-md)] border border-[#ececec] bg-white p-5">
            <div className="skeleton h-5 w-44" />
            <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div className="skeleton h-10 w-full" />
              <div className="skeleton h-10 w-full" />
              <div className="skeleton h-10 w-full" />
              <div className="skeleton h-10 w-full" />
            </div>
          </div>
        ))}
      </div>
      <div className="rounded-[var(--radius-md)] border border-[#ececec] bg-white p-5">
        <div className="skeleton h-5 w-36" />
        <div className="skeleton mt-5 aspect-[210/297] w-full" />
      </div>
    </div>
  )
}

/** "ISO 9001:2015" and an accreditation record's "ISO 9001" are the same scheme: the edition is not part of it. */
const schemeKey = (standard: string) => standard.trim().toUpperCase().split(':')[0].replace(/\s+/g, ' ')

/**
 * The accreditation record the CAB holds for a certificate's scheme, or null. A record still in
 * APPLICANT status is not an accreditation yet, so it does not count as one.
 */
function accreditationForScheme(cab: CabProfile, standardCode: string): CabAccreditationRecord | null {
  const key = schemeKey(standardCode)
  const linked = new Set(
    cab.schemes
      .filter((scheme) => schemeKey(scheme.schemeName) === key && scheme.accreditationRecordId)
      .map((scheme) => scheme.accreditationRecordId as string),
  )
  const record = cab.accreditations.find((acc) => {
    if (acc.id && linked.has(acc.id)) return true
    const standard = acc.accreditationStandard
    return Boolean(standard) && schemeKey(standard as string) === key
  })
  return record && (record.status ?? 'ACTIVE').toUpperCase() !== 'APPLICANT' ? record : null
}

function applyCabProfileDisplayDefaults(
  preparation: CertificatePreparation,
  cab: CabProfile | null,
): { preparation: CertificatePreparation; initialShowCabLogo: boolean; blockedMarkIds: string[] } {
  const settings = cab?.certificateSettings
  const initialShowCabLogo = settings?.showCabLogo ?? cab?.showLogoOnCertificates ?? true

  if (!cab || preparation.status !== 'DRAFT') {
    return { preparation, initialShowCabLogo, blockedMarkIds: [] }
  }

  const showAccreditationMark = settings?.showAccreditationMark ?? true
  const showQrCode = settings?.showQrCode ?? preparation.defaults.includeQrCode
  const todayIso = isoToday()
  const isCabAccredited =
    (cab.accreditationStatus ?? '').toUpperCase() !== 'UNACCREDITED' &&
    (cab.accreditations.length === 0 ||
      cab.accreditations.some((acc) => {
        const status = (acc.status ?? 'ACTIVE').toUpperCase()
        if (status !== 'ACTIVE') return false
        if (cab.blockMarkUseAfterExpiry && acc.expiryDate && acc.expiryDate.slice(0, 10) < todayIso) {
          return false
        }
        return true
      }))

  const markTypeById = new Map(
    cab.marks
      .filter((m): m is typeof m & { id: string } => Boolean(m.id))
      .map((m) => [m.id, m]),
  )

  // "Apply the mark only to accredited schemes": without a record for this scheme the CAB may not
  // put its accreditation mark on the certificate.
  const accreditationMarkAllowed =
    !cab.applyAccreditationMarkOnlyToAccreditedSchemes || Boolean(accreditationForScheme(cab, preparation.standard.code))
  const blockedMarkIds = accreditationMarkAllowed
    ? []
    : cab.marks.filter((mark) => mark.markType === 'ACCREDITATION_MARK' && mark.id).map((mark) => mark.id as string)

  const filteredMarkIds = preparation.defaults.markIds.filter((id) => {
    const meta = markTypeById.get(id)
    if (!meta) return true
    if (meta.markType === 'CAB_LOGO' && !initialShowCabLogo) return false
    if (meta.markType === 'ACCREDITATION_MARK') {
      if (!showAccreditationMark || !isCabAccredited || !accreditationMarkAllowed) return false
      if (cab.blockMarkUseAfterExpiry && meta.validUntil && meta.validUntil.slice(0, 10) < todayIso) {
        return false
      }
    }
    return true
  })

  const rawLang = settings?.certificateLanguage?.trim().toLowerCase()
  const resolvedLanguage: CertificateLanguage =
    rawLang === 'ar' || rawLang === 'arabic'
      ? 'ar'
      : rawLang === 'en' || rawLang === 'english'
        ? 'en'
        : preparation.defaults.language

  return {
    initialShowCabLogo,
    blockedMarkIds,
    preparation: {
      ...preparation,
      defaults: {
        ...preparation.defaults,
        language: resolvedLanguage,
        includeQrCode: showQrCode,
        markIds: filteredMarkIds,
      },
    },
  }
}

function PrepareCertificateWorkspace({
  preparation,
  initialShowCabLogo = true,
  blockedMarkIds = [],
  tourSteps,
}: {
  preparation: CertificatePreparation
  initialShowCabLogo?: boolean
  /** Marks this certificate may not carry, because the CAB holds no accreditation record for its scheme. */
  blockedMarkIds?: string[]
  tourSteps: ReturnType<typeof usePrepareCertificateTourSteps>
}) {
  const { t, i18n } = useTranslation()
  const mayIssue = useMay()('issueCertificate')
  const { application, decision, options } = preparation

  const [form, setForm] = useState<CertificatePreparationForm>(() => buildInitialCertificateForm(preparation))
  const [showCabLogo, setShowCabLogo] = useState(initialShowCabLogo)
  const [edits, setEdits] = useState(() => buildInitialEdits(preparation))
  const { content, issuer } = edits
  // Until the user edits the expiry date themselves, it keeps following the effective date.
  const [expiryTouched, setExpiryTouched] = useState(false)
  const [moreDetailsOpen, setMoreDetailsOpen] = useState(true)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [marksOpen, setMarksOpen] = useState(false)
  const [issuing, setIssuing] = useState(false)
  const [issued, setIssued] = useState(false)
  const [issueFailed, setIssueFailed] = useState(false)

  const uiLanguage: CertificateLanguage = i18n.language.startsWith('ar') ? 'ar' : 'en'
  const uiCountries = useMemo(() => getCountryOptions(i18n.language), [i18n.language])
  const countryName =
    uiCountries.find((country) => country.code === application.countryCode)?.name ?? application.countryCode

  const isDraft = preparation.status === 'DRAFT'
  const errors = getCertificateFormErrors(form)
  // Once issued (or if it was never a draft) the certificate content is frozen.
  const readOnly = !mayIssue || !isDraft || issued || issuing
  const signatoryMissing = !edits.signatoryName.trim() || !edits.signatoryTitle[form.language].trim()
  const canIssue = !readOnly && isCertificateFormComplete(form) && !signatoryMissing

  const signatory = options.signatories.find((option) => option.id === form.signatoryId)
  const selectedMarks = options.marks.filter((mark) => form.markIds.includes(mark.id))
  // A blocked mark is not offered, is not sent, and the screen says which scheme is missing its record.
  const markBlocked = blockedMarkIds.length > 0
  const availableMarks = markBlocked ? options.marks.filter((mark) => !blockedMarkIds.includes(mark.id)) : options.marks

  const patch = (partial: Partial<CertificatePreparationForm>) => setForm((previous) => ({ ...previous, ...partial }))

  const handleEffectiveDateChange = (effectiveDate: Date) =>
    patch({
      effectiveDate,
      ...(expiryTouched ? {} : { expiryDate: defaultExpiryDate(effectiveDate) }),
    })

  const handleExpiryDateChange = (expiryDate: Date) => {
    setExpiryTouched(true)
    patch({ expiryDate })
  }

  // The certificate is rendered offscreen at its design width and saved as a PDF file.
  const pdfRef = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const handleDownload = async () => {
    if (pdfRef.current) await downloadCertificatePdf(pdfRef.current, preparation.certificateNumber)
  }
  // `?download=1` (from the cycle page): save the PDF as soon as the certificate is drawn, then go back.
  useEffect(() => {
    if (searchParams.get('download') !== '1') return
    const timer = window.setTimeout(() => {
      handleDownload().finally(() => navigate(-1))
    }, 800)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleIssue = async () => {
    if (!canIssue) return

    const payload: IssueCertificatePayload = {
      issueDate: toIsoDate(form.issueDate),
      effectiveDate: toIsoDate(form.effectiveDate),
      expiryDate: toIsoDate(form.expiryDate),
      templateId: form.templateId,
      language: form.language,
      signatoryId: form.signatoryId,
      markIds: form.markIds.filter((id) => !blockedMarkIds.includes(id)),
      includeQrCode: form.includeQrCode,
      ...editsPayload(edits),
    }

    setIssuing(true)
    setIssueFailed(false)
    try {
      await issueCertificate(preparation.certificateId, payload)
      setIssued(true)
    } catch {
      setIssueFailed(true)
    } finally {
      setIssuing(false)
    }
  }

  const inCertificateLanguage = (text: LocalizedText) => text[form.language]

  const secondarySite = decision.sites.find(
    (site) =>
      site.address.trim() &&
      site.address.trim().toLowerCase() !== inCertificateLanguage(content.clientAddress).trim().toLowerCase(),
  )

  const previewData: CertificatePreviewData = {
    language: form.language,
    templateId: form.templateId,
    isSample: isDraft && !issued,
    revisionNumber: preparation.revisionNumber,
    siteOfficeLine: secondarySite?.address,
    iafCodeLine: preparation.iafCodeLine,
    issuer: {
      shortName: issuer.shortName,
      name: inCertificateLanguage(issuer.name),
      logoUrl: issuer.logoUrl,
      watermarkUrl: issuer.watermarkUrl,
      tagline: issuer.tagline,
      addressLines: issuer.addressLines.map(inCertificateLanguage),
      website: issuer.website,
      email: issuer.email,
      phone: issuer.phone,
      workingHours: inCertificateLanguage(issuer.workingHours),
      formCode: issuer.formCode,
      version: issuer.version,
      accreditationName: inCertificateLanguage(issuer.accreditation.name),
      accreditationAddress: inCertificateLanguage(issuer.accreditation.address),
    },
    client: {
      tradeName: inCertificateLanguage(content.tradeName),
      name: inCertificateLanguage(content.clientName),
      address: inCertificateLanguage(content.clientAddress),
      logoUrl: content.clientLogoUrl,
    },
    standardCode: edits.standard.code,
    systemName: inCertificateLanguage(edits.standard.systemNames),
    scope: inCertificateLanguage(content.scope),
    certificateNumber: preparation.certificateNumber,
    issueDate: form.issueDate,
    // The certification cycle starts on the effective date; surveillance follows from it.
    initialCertificationDate: form.effectiveDate,
    validUntil: form.expiryDate,
    surveillanceDates: getSurveillanceDates(form.effectiveDate),
    includeQrCode: form.includeQrCode,
    showCabLogo,
    signatory: {
      name: signatory ? edits.signatoryName : '',
      title: signatory ? inCertificateLanguage(edits.signatoryTitle) : '',
      signatureUrl: edits.signature.startsWith('data:image/') ? edits.signature : signatory?.signatureUrl || null,
      signatureText: edits.signature && !edits.signature.startsWith('data:image/') ? edits.signature.trim() : undefined,
    },
    marks: selectedMarks,
  }

  return (
    <>
      <PageTitle
        tourSteps={tourSteps}
        actions={
          <>
            <Button
              variant="outline"
              icon={<AppIcon icon={EyeIcon} size={20} />}
              onClick={() => setPreviewOpen(true)}
              className="flex-1 sm:flex-none"
            >
              {t('cab.certificatePrepare.actions.preview')}
            </Button>
            <Button
              variant="outline"
              icon={<AppIcon icon={FileTextIcon} size={20} />}
              onClick={handleDownload}
              className="flex-1 sm:flex-none"
              data-testid="certificate-download"
            >
              {t('cab.certificatePrepare.actions.download')}
            </Button>
            {mayIssue && <Button
              icon={<AppIcon icon={FileTextIcon} size={20} />}
              onClick={() => void handleIssue()}
              disabled={!canIssue}
              className="flex-1 sm:flex-none"
            >
              {issuing ? t('cab.certificatePrepare.actions.issuing') : t('cab.certificatePrepare.actions.issue')}
            </Button>}
          </>
        }
      />

      {issued && (
        <CalloutCard
          tone="green"
          icon={<AppIcon icon={SuccessCircleIcon} size={20} />}
          title={t('cab.certificatePrepare.notices.issuedTitle')}
        >
          {t('cab.certificatePrepare.notices.issuedBody', { number: preparation.certificateNumber })}{' '}
          <Link to={ROUTES.cabCertificates} className="font-semibold text-primary hover:underline">
            {t('cab.certificatePrepare.notices.backToRegister')}
          </Link>
        </CalloutCard>
      )}

      {!isDraft && (
        <CalloutCard
          tone="amber"
          icon={<AppIcon icon={InfoIcon} size={20} />}
          title={t('cab.certificatePrepare.notices.notDraftTitle')}
        >
          {t('cab.certificatePrepare.notices.notDraftBody', {
            status: t(`cab.certificateRegister.status.${CERTIFICATE_STATUS_LABEL_KEYS[preparation.status]}`),
          })}
        </CalloutCard>
      )}

      {isDraft && !issued && signatoryMissing && (
        <CalloutCard
          tone="amber"
          icon={<AppIcon icon={InfoIcon} size={20} />}
          title={t('cab.certificatePrepare.notices.signatoryMissingTitle')}
        >
          {t('cab.certificatePrepare.notices.signatoryMissingBody')}
        </CalloutCard>
      )}

      {issueFailed && (
        <CalloutCard
          tone="red"
          icon={<AppIcon icon={InfoIcon} size={20} />}
          title={t('cab.certificatePrepare.notices.issueFailedTitle')}
        >
          {t('cab.certificatePrepare.notices.issueFailedBody')}
        </CalloutCard>
      )}

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(360px,480px)]">
        <div className="flex min-w-0 flex-col gap-5">
          <CabTourStep steps={tourSteps} stepId="prepare-certificate-client-section">
            <SectionCard title={t('cab.certificatePrepare.sections.applicationAndClient')}>
              <div className="grid grid-cols-1 gap-x-5 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
                <ReadOnlyField label={t('cab.certificatePrepare.fields.applicationNumber')}>
                  <span dir="ltr">{application.number}</span>
                </ReadOnlyField>
                <ReadOnlyField label={t('cab.certificatePrepare.fields.clientNumber')}>
                  <span dir="ltr">{application.clientNumber}</span>
                </ReadOnlyField>
                <ReadOnlyField label={t('cab.certificatePrepare.fields.legalName')}>{application.legalName}</ReadOnlyField>
                <ReadOnlyField label={t('cab.certificatePrepare.fields.country')}>
                  {countryName}
                </ReadOnlyField>
                <ReadOnlyField label={t('cab.certificatePrepare.fields.primaryContact')}>
                  {application.primaryContact}
                </ReadOnlyField>
                <ReadOnlyField label={t('cab.certificatePrepare.fields.email')} className="sm:col-span-2">
                  <span dir="ltr">{application.email}</span>
                </ReadOnlyField>
              </div>
            </SectionCard>
          </CabTourStep>

          <CabTourStep steps={tourSteps} stepId="prepare-certificate-decision-section">
            <SectionCard title={t('cab.certificatePrepare.sections.authorizedDecision')}>
              <div className="grid grid-cols-1 gap-x-5 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
                <ReadOnlyField label={t('cab.certificatePrepare.fields.decisionNumber')}>
                  <span dir="ltr">{decision.number}</span>
                </ReadOnlyField>
                <ReadOnlyField label={t('cab.certificatePrepare.fields.decisionDate')}>
                  {formatCertificateDate(parseIsoDate(decision.date), i18n.language)}
                </ReadOnlyField>
                <ReadOnlyField label={t('cab.certificatePrepare.fields.decision')}>
                  <Badge tone="green">{t('cab.certificatePrepare.decisionOutcome.granted')}</Badge>
                </ReadOnlyField>
                <ReadOnlyField label={t('cab.certificatePrepare.fields.approvedScope')}>
                  {decision.approvedScope}
                  {decision.approvedScopeDescription && (
                    <span className="mt-0.5 block text-[13px] font-normal text-neutral-500">
                      {decision.approvedScopeDescription}
                    </span>
                  )}
                </ReadOnlyField>
              </div>

              <div className="mt-6">
                <p className="mb-2 text-[12px] font-medium text-neutral-500">
                  {t('cab.certificatePrepare.fields.includedSites')}
                </p>
                <div className="overflow-x-auto rounded-[var(--radius-sm)] border border-[#ececec]">
                  <table className="w-full min-w-[560px] border-collapse text-start">
                    <thead>
                      <tr className="bg-[#1236a3] text-[13px] font-medium text-white">
                        <th className="px-4 py-3 text-start">{t('cab.certificatePrepare.sites.siteId')}</th>
                        <th className="px-4 py-3 text-start">{t('cab.certificatePrepare.sites.siteName')}</th>
                        <th className="px-4 py-3 text-start">{t('cab.certificatePrepare.sites.address')}</th>
                        <th className="px-4 py-3 text-start">{t('cab.certificatePrepare.sites.scope')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {decision.sites.map((site, index) => (
                        <tr key={site.id} className={cn('text-[13px] text-neutral-800', index % 2 && 'bg-[#f9fafc]')}>
                          <td className="px-4 py-3 font-medium" dir="ltr">
                            <span className="block text-start">
                              {/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(site.id)
                                ? `SITE-${String(index + 1).padStart(2, '0')}`
                                : site.id}
                            </span>
                          </td>
                          <td className="px-4 py-3">{site.name}</td>
                          <td className="px-4 py-3">{site.address}</td>
                          <td className="px-4 py-3">{site.scope}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </SectionCard>
          </CabTourStep>

          <CabTourStep steps={tourSteps} stepId="prepare-certificate-details-section">
            <SectionCard title={t('cab.certificatePrepare.sections.certificateDetails')}>
              <div className="grid grid-cols-1 gap-x-5 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
                <ReadOnlyField label={t('cab.certificatePrepare.fields.certificateNumber')}>
                  <span dir="ltr">{preparation.certificateNumber}</span>
                </ReadOnlyField>
                <FormField variant="compact" required label={t('cab.certificatePrepare.fields.issueDate')}>
                  <DatePicker value={form.issueDate} onChange={(issueDate) => patch({ issueDate })} disabled={readOnly} />
                </FormField>
                <FormField variant="compact" required label={t('cab.certificatePrepare.fields.effectiveDate')}>
                  <DatePicker value={form.effectiveDate} onChange={handleEffectiveDateChange} disabled={readOnly} />
                </FormField>
                <FormField variant="compact" required label={t('cab.certificatePrepare.fields.expiryDate')}>
                  <DatePicker value={form.expiryDate} onChange={handleExpiryDateChange} disabled={readOnly} />
                  {errors.expiryDate && (
                    <p role="alert" className={fieldErrorClassName}>
                      {t(`cab.certificatePrepare.errors.${errors.expiryDate}`)}
                    </p>
                  )}
                </FormField>
                <div className="sm:col-span-2">
                  <SelectField
                    labelVariant="compact"
                    id="certificate-template"
                    required
                    disabled={readOnly}
                    label={t('cab.certificatePrepare.fields.template')}
                    value={form.templateId}
                    onChange={(templateId) => patch({ templateId })}
                    options={options.templates.map((template) => ({
                      value: template.id,
                      label: getCertificateTemplateOptionLabel(template.id, template.name, uiLanguage),
                    }))}
                  />
                </div>
              </div>

              <div className="mt-5 border-t border-[#ececec] pt-3">
                <Button
                  variant="tertiary"
                  size="sm"
                  aria-expanded={moreDetailsOpen}
                  aria-controls="certificate-more-details"
                  icon={
                    <AppIcon
                      icon={ChevronDownIcon}
                      size={16}
                      className={cn('transition-transform', !moreDetailsOpen && '-rotate-90 rtl:rotate-90')}
                    />
                  }
                  onClick={() => setMoreDetailsOpen((open) => !open)}
                  className="px-0 text-neutral-900 hover:text-primary"
                >
                  {t('cab.certificatePrepare.fields.moreDetails')}
                </Button>

                {moreDetailsOpen && (
                  <div id="certificate-more-details" className="mt-4 grid grid-cols-1 items-start gap-x-6 gap-y-5 sm:grid-cols-2 2xl:grid-cols-4">
                    <div className="min-w-0">
                      <SelectField
                        labelVariant="compact"
                        id="certificate-language"
                        required
                        disabled={readOnly}
                        label={t('cab.certificatePrepare.fields.language')}
                        value={form.language}
                        onChange={(language) => patch({ language: language as CertificatePreparationForm['language'] })}
                        options={CERTIFICATE_LANGUAGES.map((language) => ({
                          value: language,
                          label: t(`cab.certificatePrepare.languages.${language}`),
                        }))}
                      />
                    </div>

                    <div className="flex min-w-0 flex-col gap-2">
                      <SelectField
                        labelVariant="compact"
                        id="certificate-signatory"
                        required
                        disabled={readOnly}
                        label={t('cab.certificatePrepare.fields.signatory')}
                        value={form.signatoryId}
                        onChange={(signatoryId) => {
                          patch({ signatoryId })
                          const next = options.signatories.find((o) => o.id === signatoryId)
                          if (next) setEdits((previous) => ({ ...previous, signatoryName: next.name, signatoryTitle: next.title }))
                        }}
                        options={options.signatories.map((option) => ({ value: option.id, label: option.name || option.title[uiLanguage] || '—' }))}
                      />
                      {signatory && <p className={fieldHintClassName}>{signatory.title[uiLanguage]}</p>}
                    </div>

                    <div className="flex min-w-0 flex-col gap-2">
                      <FormLabel variant="compact">{t('cab.certificatePrepare.fields.applicableMarks')}</FormLabel>
                      <p className={cn('text-[14px]', selectedMarks.length ? 'font-medium text-neutral-900' : 'text-neutral-500')}>
                        {selectedMarks.length
                          ? selectedMarks.map((mark) => mark.name).join(', ')
                          : t('cab.certificatePrepare.marks.none')}
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        icon={<AppIcon icon={SettingsIcon} size={16} />}
                        onClick={() => setMarksOpen(true)}
                        disabled={readOnly}
                        className="h-auto max-w-full self-start whitespace-normal py-2 text-start"
                      >
                        {t('cab.certificatePrepare.marks.configure')}
                      </Button>
                      {markBlocked && (
                        <p className="text-[12px] leading-[1.5] text-warning-700">
                          {t('cab.certificatePrepare.marks.notAccredited', { scheme: preparation.standard.code })}
                        </p>
                      )}
                    </div>

                    <div className="flex min-w-0 flex-col gap-2.5">
                      <FormLabel variant="compact">{t('cab.setup.certificate.displayRules', 'Certificate display')}</FormLabel>
                      <label className="flex cursor-pointer items-center gap-3">
                        <Checkbox
                          checked={showCabLogo}
                          disabled={readOnly}
                          onChange={() => setShowCabLogo((prev) => !prev)}
                        />
                        <span className="text-[14px] text-neutral-900">{t('cab.setup.certificate.showCabLogo', 'Show CAB logo')}</span>
                      </label>
                      <label className="flex cursor-pointer items-center gap-3">
                        <Checkbox
                          checked={form.includeQrCode}
                          disabled={readOnly}
                          onChange={() => patch({ includeQrCode: !form.includeQrCode })}
                        />
                        <span className="text-[14px] text-neutral-900">{t('cab.certificatePrepare.qr.include')}</span>
                      </label>
                      <p className={fieldHintClassName}>{t('cab.certificatePrepare.qr.hint')}</p>
                    </div>
                  </div>
                )}
              </div>
            </SectionCard>
          </CabTourStep>

          <CertificateContentEditor edits={edits} onChange={setEdits} language={form.language} disabled={readOnly} />
        </div>

        <CabTourStep steps={tourSteps} stepId="prepare-certificate-preview-section" className="min-w-0 xl:sticky xl:top-6">
          <SectionCard
            title={t('cab.certificatePrepare.preview.title')}
            action={
              <Button
                variant="tertiary"
                size="icon-sm"
                aria-label={t('cab.certificatePrepare.actions.expandPreview')}
                onClick={() => setPreviewOpen(true)}
                className="bg-primary-subtle text-primary hover:bg-blue-100 hover:text-primary"
              >
                <AppIcon icon={ExpandIcon} size={16} />
              </Button>
            }
          >
            <CertificatePreview data={previewData} />
          </SectionCard>
        </CabTourStep>
      </div>

      <WalletModalShell
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title={t('cab.certificatePrepare.preview.title')}
        wide
        className="w-[min(1280px,calc(100vw-32px))]"
      >
        {/* Full-width certificate that scrolls inside the dialog, so every detail is legible. */}
        <WalletModalBody className="min-h-0 overflow-y-auto">
          <CertificatePreview data={previewData} />
        </WalletModalBody>
      </WalletModalShell>

      <div ref={pdfRef} aria-hidden style={{ position: 'fixed', left: -10000, top: 0, width: 1749, pointerEvents: 'none' }}>
        <CertificatePreview data={previewData} />
      </div>
      <style>{PRINT_CSS}</style>
      {createPortal(
        <div id="certificate-print-root" className="hidden">
          <CertificatePreview data={previewData} />
        </div>,
        document.body,
      )}

      <ConfigureMarksModal
        open={marksOpen}
        onClose={() => setMarksOpen(false)}
        marks={availableMarks}
        selectedIds={form.markIds}
        onApply={(markIds) => {
          patch({ markIds })
          setMarksOpen(false)
        }}
      />
    </>
  )
}

type LoadState = 'loading' | 'ready' | 'notFound' | 'error'

interface LoadResult {
  /** Which request produced this result, so a stale one is never shown for a newer certificate/retry. */
  requestKey: string
  status: Exclude<LoadState, 'loading'>
  preparation: CertificatePreparation | null
  initialShowCabLogo: boolean
  blockedMarkIds: string[]
}

export function CabPrepareCertificatePage() {
  const { certificateId = '' } = useParams<{ certificateId: string }>()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const tourSteps = usePrepareCertificateTourSteps()

  const [reloadCount, setReloadCount] = useState(0)
  const [result, setResult] = useState<LoadResult | null>(null)

  const requestKey = `${certificateId}:${reloadCount}`
  const state: LoadState = result?.requestKey === requestKey ? result.status : 'loading'
  const preparation = result?.requestKey === requestKey ? result.preparation : null
  const initialShowCabLogo = result?.requestKey === requestKey ? result.initialShowCabLogo : true
  const blockedMarkIds = result?.requestKey === requestKey ? result.blockedMarkIds : []

  useEffect(() => {
    let cancelled = false
    Promise.all([
      getCertificatePreparation(certificateId),
      getCabProfile().then((res) => res.cab).catch(() => null),
    ])
      .then(([data, cabProfile]) => {
        if (cancelled) return
        if (!data) {
          setResult({ requestKey, status: 'notFound', preparation: null, initialShowCabLogo: true, blockedMarkIds: [] })
          return
        }
        const applied = applyCabProfileDisplayDefaults(data, cabProfile)
        setResult({
          requestKey,
          status: 'ready',
          preparation: applied.preparation,
          initialShowCabLogo: applied.initialShowCabLogo,
          blockedMarkIds: applied.blockedMarkIds,
        })
      })
      .catch(() => {
        if (!cancelled) setResult({ requestKey, status: 'error', preparation: null, initialShowCabLogo: true, blockedMarkIds: [] })
      })
    return () => {
      cancelled = true
    }
  }, [certificateId, requestKey])

  return (
    <CabLayout
      sidebarVariant="certificates"
      tourId="cab-prepare-certificate"
      tourSteps={tourSteps}
    >
      <CabHeader title={t('cab.certificatePrepare.title')} />
      <main className="flex flex-1 flex-col gap-5 overflow-auto p-6">
        <CabTourStep steps={tourSteps} stepId="prepare-certificate-header">
          <nav className="flex min-w-0 flex-wrap items-center gap-2 text-[13px]" aria-label={t('cab.certificatePrepare.breadcrumbLabel')}>
            <Link to={ROUTES.cabCertificates} className="font-light text-neutral-400 hover:text-primary">
              {t('cab.sidebar.certificates')}
            </Link>
            <AppIcon icon={ArrowRightIcon} size={14} className="rtl-flip shrink-0 text-neutral-400" />
            <span className="font-medium text-neutral-700" aria-current="page">
              {t('cab.certificatePrepare.title')}
            </span>
          </nav>
        </CabTourStep>

        {state === 'loading' && (
          <>
            <PageTitle tourSteps={tourSteps} />
            <LoadingSkeleton />
          </>
        )}

        {state === 'error' && <ErrorState onRetry={() => setReloadCount((count) => count + 1)} />}

        {state === 'notFound' && (
          <ErrorState
            title={t('cab.certificatePrepare.notFound.title')}
            description={t('cab.certificatePrepare.notFound.description')}
            retryLabel={t('cab.certificatePrepare.notFound.back')}
            onRetry={() => navigate(ROUTES.cabCertificates)}
          />
        )}

        {state === 'ready' && preparation && (
          <PrepareCertificateWorkspace
            key={preparation.certificateId}
            preparation={preparation}
            initialShowCabLogo={initialShowCabLogo}
            blockedMarkIds={blockedMarkIds}
            tourSteps={tourSteps}
          />
        )}
      </main>
    </CabLayout>
  )
}