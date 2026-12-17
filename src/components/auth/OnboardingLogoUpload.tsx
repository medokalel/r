import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { AppIcon, UploadOutlineIcon } from '@/components/icons'
import {
  deleteOrganizationLogo,
  getOrganizationProfile,
  uploadOrganizationLogo,
} from '@/lib/api/organizationProfileApi'
import { deleteCabLogo, getCabProfile, uploadCabLogo } from '@/lib/api/cabApi'
import {
  CAB_LOGO_UPLOAD_LIMITS,
  LOGO_ACCEPT,
  LOGO_UPLOAD_LIMITS,
} from '@/components/dashboard/companyProfile/constants'
import { getUserErrorMessage } from '@/lib/errorMessages'
import { toast } from '@/lib/toast'
import { fileUploadRejection } from '@/lib/fileUpload'
import { useUploadRejectionMessage, useUploadState } from '@/hooks/useUploadState'
import { UploadErrorBanner, UploadingStatus } from '@/components/ui/UploadFeedback'
import { resolvePublicAssetUrl } from '@/lib/publicAssetUrl'

interface OnboardingLogoUploadProps {
  logoUrl: string | null
  onLogoUrlChange: (logoUrl: string | null) => void
  /** Organization onboarding uses /organizations/profile/logo; CAB uses /uploads/onboarding-asset then PATCH /cab-setup/draft. */
  target?: 'organization' | 'cab'
}

export function OnboardingLogoUpload({
  logoUrl,
  onLogoUrlChange,
  target = 'organization',
}: OnboardingLogoUploadProps) {
  const { t } = useTranslation()
  const logoInputRef = useRef<HTMLInputElement>(null)
  const logoUpload = useUploadState<'logo'>()
  const rejectionMessage = useUploadRejectionMessage()
  const uploadingLogo = logoUpload.isUploading('logo')
  // /organizations/profile/logo is 5 MB; the CAB logo goes through
  // /uploads/onboarding-asset, which declares 10 MB.
  const limits =
    target === 'cab' ? CAB_LOGO_UPLOAD_LIMITS : LOGO_UPLOAD_LIMITS

  useEffect(() => {
    let cancelled = false

    const loadExistingLogo =
      target === 'cab'
        ? getCabProfile().then((data) => data.cab.logoUrl ?? null)
        : getOrganizationProfile().then((data) => data.profile?.logoUrl ?? null)

    loadExistingLogo
      .then((existingLogoUrl) => {
        if (!cancelled && existingLogoUrl && !logoUrl) {
          onLogoUrlChange(existingLogoUrl)
        }
      })
      .catch(() => undefined)

    return () => {
      cancelled = true
    }
  }, [target])

  const onLogoSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    const rejection = fileUploadRejection(file, limits)
    if (rejection) {
      logoUpload.setError('logo', rejectionMessage(rejection, file, limits))
      return
    }
    logoUpload.dismissError('logo')

    await logoUpload.run('logo', async () => {
      try {
        const result =
          target === 'cab' ? await uploadCabLogo(file) : await uploadOrganizationLogo(file)
        onLogoUrlChange(result.logoUrl ?? null)
      } catch (uploadError) {
        logoUpload.setError('logo', getUserErrorMessage(uploadError, t))
      }
    })
  }

  const onDeleteLogo = async () => {
    try {
      if (target === 'cab') {
        await deleteCabLogo()
      } else {
        await deleteOrganizationLogo()
      }
      onLogoUrlChange(null)
    } catch (deleteError) {
      toast.error(getUserErrorMessage(deleteError, t))
    }
  }

  return (
    <div className="space-y-2">
      <div className="relative flex flex-col items-center gap-4 rounded-[16px] bg-[#f3f6fd] px-6 py-5">
        <svg
          aria-hidden
          className="pointer-events-none absolute inset-0 h-full w-full"
          xmlns="http://www.w3.org/2000/svg"
        >
          <rect
            x="0.5"
            y="0.5"
            width="calc(100% - 1px)"
            height="calc(100% - 1px)"
            rx="15.5"
            fill="none"
            stroke="#1236a3"
            strokeOpacity="0.6"
            strokeWidth="1"
            strokeDasharray="14 8"
          />
        </svg>

        {logoUrl ? (
          <>
            <img
              src={resolvePublicAssetUrl(logoUrl)}
              alt={t('companyProfile.profileHeader.companyLogoLabel')}
              className="h-[72px] max-w-[200px] object-contain"
            />
            <div className="z-10 flex flex-wrap items-center justify-center gap-2">
              <Button
                variant="outline"
                size="lg"
                onClick={() => logoInputRef.current?.click()}
                disabled={uploadingLogo}
                className="min-w-[120px] border-[#E6E6E6]"
              >
                {t('companyProfile.profileHeader.changeFile')}
              </Button>
              <Button
                variant="outline"
                size="lg"
                onClick={() => void onDeleteLogo()}
                className="min-w-[120px] border-[#E6E6E6] text-error-500"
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
              variant="outline"
              size="lg"
              onClick={() => logoInputRef.current?.click()}
              disabled={uploadingLogo}
              className="z-10 w-[170px] border-[#E6E6E6]"
            >
              {uploadingLogo ? (
                <UploadingStatus />
              ) : (
                t('companyProfile.profileHeader.selectFile')
              )}
            </Button>
          </>
        )}

        <input
          ref={logoInputRef}
          type="file"
          className="hidden"
          accept={LOGO_ACCEPT}
          onChange={(event) => void onLogoSelected(event)}
        />
        <UploadErrorBanner
          message={logoUpload.errors.logo}
          onDismiss={() => logoUpload.dismissError('logo')}
          className="z-10 w-full"
        />
      </div>

    </div>
  )
}
