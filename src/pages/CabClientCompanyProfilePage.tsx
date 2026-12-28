import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMay } from '@/lib/subscription/store'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { CabLayout } from '@/components/layout/CabLayout'
import { CabHeader } from '@/components/dashboard/cab/CabHeader'
import { CabTourStep } from '@/components/dashboard/cab/CabDashboardTourStep'
import { useClientCompanyProfileTourSteps } from '@/config/clientCompanyProfileTourSteps'
import { useIpLocation } from '@/hooks/useIpLocation'
import { getCountryOptions } from '@/lib/countries'
import { Button } from '@/components/ui/Button'
import {
  AppIcon,
  EyeIcon,
  DocumentFileIcon,
  DocumentTextOutlineIcon,
  TrashIcon,
  UploadOutlineIcon,
} from '@/components/icons'
import {
  DocumentUploadField,
  type UploadedDocumentFile,
} from '@/components/dashboard/DocumentUploadField'
import { SectionTitle } from '@/components/dashboard/SectionTitle'
import { FormField, MultiSelect, RadioGroup, Textarea } from '@/components/ui'
import { BasicDataCard } from '@/components/dashboard/companyProfile/BasicDataCard'
import { AddressStep } from '@/components/dashboard/companyProfile/steps'
import { BranchFormFields } from '@/components/dashboard/companyProfile/BranchFormFields'
import {
  ProfileFormContext,
  useProfileForm,
} from '@/components/dashboard/companyProfile/ProfileFormContext'
import { ProfileLoadingSkeleton } from '@/components/dashboard/companyProfile/ProfileLoadingSkeleton'
import { CardHeader, Stepper } from '@/components/dashboard/companyProfile/Primitives'
import {
  CAB_CLIENT_DOC_UPLOAD_LIMITS,
  DOC_ACCEPT,
  DOC_TYPE_BY_KEY,
  LOGO_ACCEPT,
  LOGO_MAX_BYTES,
  getLocalizedSectorOptions,
  profileCardClassName,
} from '@/components/dashboard/companyProfile/constants'
import { uploadOnboardingAsset } from '@/lib/api/uploadsApi'
import { resolvePublicAssetUrl } from '@/lib/publicAssetUrl'
import { UploadErrorBanner, UploadingStatus } from '@/components/ui/UploadFeedback'
import { fileUploadRejection } from '@/lib/fileUpload'
import { useUploadRejectionMessage, useUploadState } from '@/hooks/useUploadState'
import { ApiError } from '@/lib/api/client'
import {
  branchPayloadFrom,
  formValuesFromProfile,
  payloadFromForm,
} from '@/components/dashboard/companyProfile/mappers'
import {
  EMPTY_BRANCH_FORM,
  EMPTY_PROFILE_FORM,
  STEPS,
  type BranchFormValues,
  type ProfileFormValues,
  type ProfileNotification,
  type StepKey,
} from '@/components/dashboard/companyProfile/types'
import {
  areBasicDataFieldsValid,
  hasProfileFormatErrors,
  isAddressComplete,
  isBranchFormComplete,
  isNationalAddressComplete,
} from '@/components/dashboard/companyProfile/validation'
import {
  createCabClientBranch,
  getCabClientProfile,
  saveCabClientCompanyProfile,
  submitCabClientProfile,
  deleteCabClientDocument,
  uploadCabClientDocument,
} from '@/lib/api/clientRegistrationApi'
import type {
  OrgBranch,
  OrgDocument,
  OrgDocumentType,
} from '@/lib/api/organizationProfileApi'
import { getUserErrorMessage } from '@/lib/errorMessages'
import { toast } from '@/lib/toast'
import { CLIENT_REGISTRATION_FIELD_LABELS } from '@/lib/clientRegistrationForm'
import { ROUTES } from '@/lib/routes'
import { formatFileSize } from '@/lib/files'
import { cn } from '@/lib/utils'
import type { CountryCode } from '@/components/auth/CountryCodeSelect'

function isBasicProfileComplete(form: ProfileFormValues): boolean {
  return Boolean(
    form.unifiedNumber.trim() &&
      form.organizationStatus &&
      form.industries.length > 0 &&
      areBasicDataFieldsValid(form)
  )
}

function CabBasicDataStep() {
  const { t } = useTranslation()
  const { form, update, notify, handleApiError } = useProfileForm()
  const sectorOptions = useMemo(() => getLocalizedSectorOptions(t), [t])
  const logoInputRef = useRef<HTMLInputElement>(null)
  const [uploadingLogo, setUploadingLogo] = useState(false)

  const onLogoSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    if (file.size > LOGO_MAX_BYTES) {
      notify({ type: 'error', message: t('validation.fileTooLarge', { size: 5 }) })
      return
    }

    setUploadingLogo(true)
    try {
      const uploaded = await uploadOnboardingAsset(file)
      update('logoUrl', uploaded.fileUrl)
      notify({ type: 'success', message: t('companyProfile.messages.logoUploaded', 'Logo uploaded successfully.') })
    } catch (error) {
      handleApiError(error)
    } finally {
      setUploadingLogo(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className={profileCardClassName}>
        <div className="grid gap-5 md:grid-cols-2">
          <FormField label={t('companyProfile.profileHeader.companyLogoLabel')}>
            <div className="relative flex flex-col items-center gap-3 rounded-[16px] bg-[#f3f6fd] px-6 py-5">
              <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" xmlns="http://www.w3.org/2000/svg">
                <rect x="0.5" y="0.5" width="calc(100% - 1px)" height="calc(100% - 1px)" rx="15.5" fill="none" stroke="#1236a3" strokeOpacity="0.6" strokeWidth="1" strokeDasharray="14 8" />
              </svg>
              {form.logoUrl ? (
                <>
                  <img
                    src={resolvePublicAssetUrl(form.logoUrl)}
                    alt={t('companyProfile.profileHeader.companyLogoLabel')}
                    className="h-[72px] max-w-[200px] object-contain"
                  />
                  <div className="z-10 flex flex-wrap items-center justify-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="lg"
                      onClick={() => logoInputRef.current?.click()}
                      disabled={uploadingLogo}
                      className="min-w-[130px] border-[#E6E6E6]"
                    >
                      {uploadingLogo ? t('common.loading') : t('companyProfile.profileHeader.changeFile')}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="lg"
                      onClick={() => update('logoUrl', null)}
                      disabled={uploadingLogo}
                      className="min-w-[130px] border-[#E6E6E6] text-error-500"
                    >
                      {t('companyProfile.profileHeader.deleteLogo')}
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <AppIcon icon={UploadOutlineIcon} size={36} className="text-primary" />
                  <div className="flex flex-col items-center gap-1 text-center">
                    <p className="text-[15px] font-medium leading-[1.6] text-neutral-900">
                      {t('companyProfile.profileHeader.uploadTitle')}
                    </p>
                    <p className="text-[13px] font-light leading-[1.6] text-[#666]">
                      {t('companyProfile.profileHeader.uploadSubtitle')}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={() => logoInputRef.current?.click()}
                    disabled={uploadingLogo}
                    className="z-10 w-[170px] border-[#E6E6E6]"
                  >
                    {uploadingLogo ? t('common.loading') : t('companyProfile.profileHeader.selectFile')}
                  </Button>
                </>
              )}
              <input
                ref={logoInputRef}
                type="file"
                className="hidden"
                accept={LOGO_ACCEPT}
                onChange={(e) => void onLogoSelected(e)}
              />
            </div>
          </FormField>

          <div className="flex flex-col gap-5">
            <FormField label={t('companyProfile.profileHeader.companySummaryLabel')}>
              <Textarea
                value={form.companySummary}
                onChange={(event) => update('companySummary', event.target.value)}
                placeholder={t('companyProfile.profileHeader.companySummaryPlaceholder')}
                readOnly
                className="cursor-not-allowed border-[#f2f2f2] bg-[#f9fafc] text-neutral-400"
                rows={4}
              />
            </FormField>
            <FormField label={t('companyProfile.profileHeader.industrySectorLabel')} required>
              <MultiSelect
                tags={form.industries}
                options={sectorOptions}
                onChange={(industries) => update('industries', industries)}
              />
            </FormField>
          </div>

          <FormField
            label={t(
              'cab.clientCompanyProfile.productionLines',
              'Are all production lines active?'
            )}
            required
          >
            <RadioGroup
              name="allProductionLinesActive"
              value={form.allProductionLinesActive ? 'yes' : 'no'}
              onChange={(value) => update('allProductionLinesActive', value === 'yes')}
              options={[
                { value: 'yes', label: t('common.yes', 'Yes') },
                { value: 'no', label: t('common.no', 'No') },
              ]}
            />
          </FormField>
          {!form.allProductionLinesActive && (
            <FormField
              label={t('cab.clientCompanyProfile.inactiveReason', 'Inactive reason')}
              required
            >
              <Textarea
                value={form.inactiveReason}
                onChange={(event) => update('inactiveReason', event.target.value)}
                rows={3}
              />
            </FormField>
          )}
        </div>
      </div>
      <BasicDataCard identityReadOnly />
    </div>
  )
}

function CabBranchesStep({
  clientId,
  branches,
  refresh,
  notify,
  handleError,
}: {
  clientId: string
  branches: OrgBranch[]
  refresh: () => Promise<void>
  notify: (notification: ProfileNotification) => void
  handleError: (error: unknown) => void
}) {
  const { t } = useTranslation()
  const [hasBranches, setHasBranches] = useState<'yes' | 'no'>(
    branches.length > 0 ? 'yes' : 'no'
  )
  const [form, setForm] = useState<BranchFormValues>(EMPTY_BRANCH_FORM)
  const [saving, setSaving] = useState(false)
  const ipLocation = useIpLocation()
  const branchPhoneTouchedRef = useRef(false)
  const set = <K extends keyof BranchFormValues>(key: K, value: BranchFormValues[K]) => {
    if (key === 'countryCode') branchPhoneTouchedRef.current = true
    setForm((previous) => ({ ...previous, [key]: value }))
  }

  useEffect(() => {
    if (branchPhoneTouchedRef.current || form.phoneNumber.trim() || !ipLocation?.countryCode) return
    const detected = ipLocation.countryCode as CountryCode
    if (!getCountryOptions('en').some((c) => c.code === detected)) return
    setForm((previous) => ({ ...previous, countryCode: detected }))
  }, [form.phoneNumber, ipLocation])

  const countryCode: CountryCode = form.countryCode ?? 'SA'

  const saveBranch = async () => {
    setSaving(true)
    try {
      await createCabClientBranch(clientId, branchPayloadFrom(form, countryCode))
      await refresh()
      setForm(EMPTY_BRANCH_FORM)
      notify({ type: 'success', message: t('companyProfile.messages.branchSaved') })
    } catch (error) {
      handleError(error)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Question: Does the client have branches? */}
      <div className={profileCardClassName}>
        <h3 className="text-[18px] font-semibold text-primary">
          {t('companyProfile.branchesCard.hasBranchesTitle', 'Does the client have branches?')}
        </h3>
        <div className="flex items-center gap-4">
          {(['yes', 'no'] as const).map((option) => {
            const active = hasBranches === option
            return (
              <button
                key={option}
                type="button"
                onClick={() => setHasBranches(option)}
                className={cn(
                  'flex h-[52px] items-center gap-3 rounded-[50px] px-6 py-3 transition-colors',
                  active
                    ? 'border border-primary bg-[#f3f6fd]'
                    : 'border border-[#f4f4f4] bg-[#fcfcfc] hover:border-primary/40'
                )}
              >
                <span
                  className={cn(
                    'text-[16px] leading-[1.6]',
                    active ? 'text-primary font-medium' : 'text-[#666]'
                  )}
                >
                  {option === 'yes' ? t('common.yes', 'Yes') : t('common.no', 'No')}
                </span>
                <span
                  className={cn(
                    'flex size-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors',
                    active ? 'border-primary bg-primary' : 'border-[#dcdcdc] bg-white'
                  )}
                >
                  {active && <span className="size-2 rounded-full bg-white" />}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {hasBranches === 'yes' && (
        <div className="grid gap-5 xl:grid-cols-2">
          <div className={profileCardClassName}>
            <h3 className="text-[18px] font-semibold text-primary">
              {t('companyProfile.addBranch.title')}
            </h3>
            <BranchFormFields form={form} set={set} countryCode={countryCode} />
            <Button
              variant="primary"
              size="lg"
              onClick={saveBranch}
              disabled={saving || !isBranchFormComplete(form, countryCode)}
            >
              {saving ? t('common.loading') : t('companyProfile.addBranch.saveButton')}
            </Button>
          </div>
          <div className={profileCardClassName}>
            <h3 className="text-[18px] font-semibold text-primary">
              {t('companyProfile.branchesCard.title')}
            </h3>
            {branches.length === 0 ? (
              <p className="text-[14px] text-neutral-500">
                {t('companyProfile.branchesCard.empty', 'No branches added. Branches are optional.')}
              </p>
            ) : (
              <div className="space-y-3">
                {branches.map((branch) => (
                  <div key={branch.id} className="rounded-[10px] border border-[#ececec] p-4">
                    <p className="font-semibold text-neutral-900">{branch.branchName}</p>
                    <p className="mt-1 text-[13px] text-neutral-500">{branch.address}</p>
                    <p className="mt-1 text-[13px] text-neutral-500">
                      {branch.commercialRegisterNumber} · {branch.branchType}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function toUploadedFile(doc: OrgDocument, locale: string): UploadedDocumentFile {
  const uploadedAt = doc.createdAt ?? (doc as OrgDocument & { uploadedAt?: string | null }).uploadedAt
  return {
    id: doc.id,
    name: doc.originalName ?? doc.fileName ?? '',
    sizeLabel: formatFileSize(doc.fileSize),
    dateLabel: uploadedAt ? new Date(uploadedAt).toLocaleDateString(locale) : undefined,
    url: doc.fileUrl,
  }
}

function openDocumentUrl(file: UploadedDocumentFile) {
  if (file.url) window.open(file.url, '_blank')
}

function CabDocumentsStep({
  clientId,
  documents,
  refresh,
  notify,
  handleError,
}: {
  clientId: string
  documents: OrgDocument[]
  refresh: () => Promise<void>
  notify: (notification: ProfileNotification) => void
  handleError: (error: unknown) => void
}) {
  const { t, i18n } = useTranslation()
  const addDocRef = useRef<HTMLInputElement>(null)
  const [busyType, setBusyType] = useState<OrgDocumentType | null>(null)
  const uploadState = useUploadState<OrgDocumentType>()
  const rejectionMessage = useUploadRejectionMessage()

  const documentsOfType = (type: OrgDocumentType) =>
    documents.filter((document) => document.documentType === type)

  // Same pre-upload check and the same per-type feedback as the organization
  // profile; this screen is the CAB editing a client's documents.
  const upload = async (type: OrgDocumentType, file: File) => {
    const rejection = fileUploadRejection(file, CAB_CLIENT_DOC_UPLOAD_LIMITS)
    if (rejection) {
      uploadState.setError(
        type,
        rejectionMessage(rejection, file, CAB_CLIENT_DOC_UPLOAD_LIMITS)
      )
      return
    }
    uploadState.dismissError(type)
    await uploadState.run(type, async () => {
      try {
        await uploadCabClientDocument(clientId, type, file)
        await refresh()
        notify({ type: 'success', message: t('companyProfile.messages.documentUploaded') })
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          handleError(error)
          return
        }
        uploadState.setError(type, getUserErrorMessage(error, t))
      }
    })
  }

  const mayDelete = useMay()('delete')
  const remove = async (id: string) => {
    const document = documents.find((item) => item.id === id)
    setBusyType(document?.documentType ?? 'OTHER')
    try {
      await deleteCabClientDocument(clientId, id)
      await refresh()
      notify({ type: 'success', message: t('companyProfile.messages.documentDeleted') })
    } catch (error) {
      handleError(error)
    } finally {
      setBusyType(null)
    }
  }

  const onOtherFileSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    await upload('OTHER', file)
  }

  return (
    <div className={profileCardClassName}>
      <CardHeader title={t('companyProfile.officialDocs.title')} />
      <div className="flex flex-col gap-3 rounded-[12px] border border-dashed border-primary/30 p-3">
        {Object.keys(DOC_TYPE_BY_KEY).map((docKey) => {
          const type = DOC_TYPE_BY_KEY[docKey]
          const files = [...documentsOfType(type)]
            .reverse()
            .map((document) => toUploadedFile(document, i18n.language))
          return (
            <DocumentUploadField
              key={docKey}
              title={t(`companyProfile.officialDocs.docs.${docKey}`)}
              required
              files={files}
              busy={busyType === type}
              uploading={uploadState.isUploading(type)}
              error={uploadState.errors[type]}
              onDismissError={() => uploadState.dismissError(type)}
              accept={DOC_ACCEPT}
              onSelectFile={(file) => void upload(type, file)}
              onDeleteFile={mayDelete ? remove : undefined}
              onOpenFile={openDocumentUrl}
            />
          )
        })}
      </div>

      <SectionTitle
        title={t('companyProfile.officialDocs.otherDocsTitle')}
        subtitle={t('companyProfile.officialDocs.otherDocsSubtitle')}
      />
      {documentsOfType('OTHER').length > 0 && (
        <div className="flex flex-col divide-y divide-[#f0f0f0] rounded-[12px] border border-[#ececec] p-3">
          {documentsOfType('OTHER').map((document) => (
            <div key={document.id} className="flex items-center justify-between gap-4 p-4">
              <div className="flex items-center gap-3">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-[10px] bg-[#eef0fb] text-primary">
                  <AppIcon icon={DocumentFileIcon} size={20} />
                </span>
                <div className="flex flex-col gap-0.5">
                  <p dir="ltr" className="text-[18px] font-medium leading-[1.6] text-neutral-900">
                    {document.originalName ?? document.fileName}
                  </p>
                  <span dir="ltr" className="text-[12px] font-light text-[#666]">
                    {formatFileSize(document.fileSize)}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="preview"
                  onClick={() => document.fileUrl && window.open(document.fileUrl, '_blank')}
                  className="flex size-9 items-center justify-center rounded-[8px] border border-[#ececec] bg-white text-neutral-600 transition-colors hover:text-primary"
                >
                  <AppIcon icon={EyeIcon} size={16} />
                </button>
                {mayDelete && (
                  <button
                    type="button"
                    aria-label="delete"
                    onClick={() => void remove(document.id)}
                    className="flex size-9 items-center justify-center rounded-[8px] border border-[#ececec] bg-white text-neutral-600 transition-colors hover:text-error-500"
                  >
                    <AppIcon icon={TrashIcon} size={16} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="flex flex-col items-center justify-center gap-4 rounded-[12px] border border-dashed border-primary/30 py-10">
        <AppIcon icon={DocumentTextOutlineIcon} size={40} className="text-primary" />
        <p className="text-[18px] font-medium text-neutral-900">
          {t('companyProfile.officialDocs.addDocLabel')}
        </p>
        <Button
          variant="secondary"
          className="h-12 min-w-[160px] rounded-[8px] border-neutral-200"
          onClick={() => addDocRef.current?.click()}
          disabled={busyType === 'OTHER'}
        >
          {uploadState.isUploading('OTHER') ? (
            <UploadingStatus />
          ) : (
            t('companyProfile.officialDocs.selectFile')
          )}
        </Button>
        <input
          ref={addDocRef}
          type="file"
          className="hidden"
          accept={DOC_ACCEPT}
          onChange={(event) => void onOtherFileSelected(event)}
        />
        <UploadErrorBanner
          message={uploadState.errors.OTHER}
          onDismiss={() => uploadState.dismissError('OTHER')}
          className="w-full max-w-[520px]"
        />
      </div>
    </div>
  )
}

export function CabClientCompanyProfilePage() {
  const mayEdit = useMay()('CLIENTS')
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { clientId = '' } = useParams()
  const tourSteps = useClientCompanyProfileTourSteps()
  const [activeStep, setActiveStep] = useState<StepKey>('basicData')
  const [form, setForm] = useState<ProfileFormValues>(EMPTY_PROFILE_FORM)
  const [profileStatus, setProfileStatus] = useState('DRAFT')
  const [branches, setBranches] = useState<OrgBranch[]>([])
  const [documents, setDocuments] = useState<OrgDocument[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [notification, setNotification] = useState<ProfileNotification | null>(null)
  const ipLocation = useIpLocation()
  const apiCountryCodeRef = useRef(false)
  const apiAddressRef = useRef(false)
  const countryCodeTouchedRef = useRef(false)

  // Save / upload results are shown as toasts.
  useEffect(() => {
    if (notification) toast[notification.type](notification.message)
  }, [notification])

  const applyProfile = useCallback((data: Awaited<ReturnType<typeof getCabClientProfile>>) => {
    const values = formValuesFromProfile(data)
    if (!data.profile?.nationalAddress) {
      values.nationalAddress = { ...values.nationalAddress, hasNationalAddress: false }
    }
    if (data.profile?.phoneCountryCode) apiCountryCodeRef.current = true
    if (data.address?.country) apiAddressRef.current = true
    setForm(values)
    setProfileStatus(data.status ?? 'DRAFT')
    setBranches(data.branches ?? [])
    setDocuments(data.documents ?? [])
  }, [])

  const refreshProfile = useCallback(async () => {
    applyProfile(await getCabClientProfile(clientId))
  }, [applyProfile, clientId])

  const handleError = useCallback(
    (error: unknown) => {
      setNotification({
        type: 'error',
        message: getUserErrorMessage(error, t, { fieldLabels: CLIENT_REGISTRATION_FIELD_LABELS }),
      })
    },
    [t]
  )

  useEffect(() => {
    let cancelled = false
    getCabClientProfile(clientId)
      .then((data) => {
        if (!cancelled) applyProfile(data)
      })
      .catch((error) => {
        if (!cancelled) handleError(error)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [applyProfile, clientId, handleError])

  useEffect(() => {
    if (loading || !ipLocation?.countryCode) return
    const detected = ipLocation.countryCode as CountryCode
    if (!getCountryOptions('en').some((c) => c.code === detected)) return
    setForm((previous) => ({
      ...previous,
      countryCode:
        apiCountryCodeRef.current || countryCodeTouchedRef.current || previous.phoneNumber.trim()
          ? previous.countryCode
          : detected,
      country: apiAddressRef.current || previous.country ? previous.country : detected,
      city: apiAddressRef.current || previous.city ? previous.city : (ipLocation.city ?? previous.city),
    }))
  }, [ipLocation, loading])

  const update = useCallback(
    <K extends keyof ProfileFormValues>(key: K, value: ProfileFormValues[K]) => {
      if (key === 'countryCode') countryCodeTouchedRef.current = true
      setForm((previous) => ({ ...previous, [key]: value }))
    },
    []
  )

  const saveDraft = useCallback(async () => {
    if (hasProfileFormatErrors(form, false)) {
      setNotification({ type: 'error', message: t('validation.fixErrors') })
      return false
    }
    setSaving(true)
    setNotification(null)
    try {
      await saveCabClientCompanyProfile(clientId, payloadFromForm(form))
      setNotification({ type: 'success', message: t('companyProfile.messages.draftSaved') })
      return true
    } catch (error) {
      handleError(error)
      return false
    } finally {
      setSaving(false)
    }
  }, [clientId, form, handleError, t])

  const submit = async () => {
    if (hasProfileFormatErrors(form, false)) {
      setNotification({ type: 'error', message: t('validation.fixErrors') })
      return
    }
    setSubmitting(true)
    setNotification(null)
    try {
      await saveCabClientCompanyProfile(clientId, payloadFromForm(form))
      await submitCabClientProfile(clientId)
      setProfileStatus('COMPLETED')
      setNotification({ type: 'success', message: t('companyProfile.messages.submitted') })
      navigate(ROUTES.cabAuditClients)
    } catch (error) {
      handleError(error)
    } finally {
      setSubmitting(false)
    }
  }

  const refreshBranches = useCallback(async () => {
    const data = await getCabClientProfile(clientId)
    setBranches(data.branches ?? [])
  }, [clientId])

  const refreshDocuments = useCallback(async () => {
    const data = await getCabClientProfile(clientId)
    setDocuments(data.documents ?? [])
  }, [clientId])

  const contextValue = useMemo(
    () => ({
      form,
      update,
      profileStatus,
      branches,
      refreshBranches,
      documents,
      refreshDocuments,
      editingBranch: null,
      setEditingBranch: () => undefined,
      refreshProfile,
      saveDraft,
      saving,
      notify: setNotification,
      handleApiError: handleError,
    }),
    [
      branches,
      documents,
      form,
      handleError,
      profileStatus,
      refreshBranches,
      refreshDocuments,
      refreshProfile,
      saveDraft,
      saving,
      update,
    ]
  )

  const commercialRegisterUploaded = documents.some(
    (document) => document.documentType === 'COMMERCIAL_REGISTER'
  )
  const stepComplete: Record<StepKey, boolean> = {
    basicData: isBasicProfileComplete(form),
    address: isAddressComplete(form) && isNationalAddressComplete(form),
    branches: true,
    officialDocs: commercialRegisterUploaded,
  }
  const isLastStep = activeStep === STEPS[STEPS.length - 1]
  const allRequiredComplete =
    stepComplete.basicData && stepComplete.address && stepComplete.officialDocs

  const goNext = () => {
    const index = STEPS.indexOf(activeStep)
    if (index < STEPS.length - 1) setActiveStep(STEPS[index + 1])
  }
  const goBack = () => {
    const index = STEPS.indexOf(activeStep)
    if (index > 0) setActiveStep(STEPS[index - 1])
  }

  return (
    <CabLayout sidebarVariant="clients" tourId="cab-client-company-profile" tourSteps={tourSteps}>
      <CabHeader title={t('cab.clientCompanyProfile.title')} notificationCount={3} />
      <ProfileFormContext.Provider value={contextValue}>
        <main className="flex flex-1 flex-col gap-5 overflow-auto p-6">
          <CabTourStep steps={tourSteps} stepId="client-profile-header">
            <div className="flex flex-col gap-2">
              <nav className="flex items-center gap-2 text-[13px]">
                <Link to={ROUTES.cabAuditClients} className="text-neutral-400 hover:text-primary">
                  {t('cab.clientRegistration.breadcrumbClientRegister')}
                </Link>
                <span className="text-neutral-400">/</span>
                <span className="font-medium text-neutral-700">
                  {t('cab.clientCompanyProfile.title')}
                </span>
              </nav>
              <div>
                <h1 className="text-[26px] font-bold text-neutral-900">
                  {t('cab.clientCompanyProfile.title')}
                </h1>
                <p className="mt-1 text-[14px] text-neutral-500">
                  {t('companyProfile.stepSubtitles.' + activeStep)}
                </p>
              </div>
            </div>
          </CabTourStep>

          <CabTourStep steps={tourSteps} stepId="client-profile-stepper">
            <div>
              <Stepper activeStep={activeStep} onStepClick={setActiveStep} />
            </div>
          </CabTourStep>

          <CabTourStep steps={tourSteps} stepId="client-profile-form">
            <div>
              {loading ? (
                <ProfileLoadingSkeleton />
              ) : (
                <fieldset disabled={!mayEdit} className="m-0 min-w-0 border-0 p-0">
                  {activeStep === 'basicData' && <CabBasicDataStep />}
                  {activeStep === 'address' && <AddressStep />}
                  {activeStep === 'branches' && (
                    <CabBranchesStep
                      clientId={clientId}
                      branches={branches}
                      refresh={refreshBranches}
                      notify={setNotification}
                      handleError={handleError}
                    />
                  )}
                  {activeStep === 'officialDocs' && (
                    <CabDocumentsStep
                      clientId={clientId}
                      documents={documents}
                      refresh={refreshDocuments}
                      notify={setNotification}
                      handleError={handleError}
                    />
                  )}
                </fieldset>
              )}
            </div>
          </CabTourStep>
        </main>
        <CabTourStep steps={tourSteps} stepId="client-profile-footer">
          <footer className="flex shrink-0 flex-wrap items-center justify-end gap-3 border-t border-[#ececec] bg-white px-6 py-3">
            <Button variant="tertiary" size="lg" onClick={() => void saveDraft()} disabled={!mayEdit || saving || loading}>
              {saving ? t('common.loading') : t('companyProfile.footer.saveDraft')}
            </Button>
            <Button variant="secondary" size="lg" onClick={goBack} disabled={activeStep === STEPS[0]}>
              {t('companyProfile.footer.back')}
            </Button>
            <Button
              variant="primary"
              size="lg"
              onClick={isLastStep ? submit : goNext}
              disabled={
                loading ||
                submitting ||
                (isLastStep ? !mayEdit || !allRequiredComplete : mayEdit && !stepComplete[activeStep])
              }
            >
              {isLastStep
                ? submitting
                  ? t('common.loading')
                  : t('companyProfile.footer.submit')
                : t('companyProfile.footer.next')}
            </Button>
          </footer>
        </CabTourStep>
      </ProfileFormContext.Provider>
    </CabLayout>
  )
}
