import { getAuthSession, isAuditClientSession } from '@/lib/authStorage'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AppLayout } from '@/components/layout/AppLayout'
import { AccreditationHeader } from '@/components/dashboard/AccreditationHeader'
import { Button } from '@/components/ui/Button'
import { toast } from '@/lib/toast'
import { ProfileFormContext } from '@/components/dashboard/companyProfile/ProfileFormContext'
import { Breadcrumb, Stepper } from '@/components/dashboard/companyProfile/Primitives'
import {
  BasicDataStep,
  AddressStep,
  BranchesStep,
  OfficialDocsStep,
} from '@/components/dashboard/companyProfile/steps'
import { ProfileLoadingSkeleton } from '@/components/dashboard/companyProfile/ProfileLoadingSkeleton'
import { STEPS, type StepKey } from '@/components/dashboard/companyProfile/types'
import { getStepMissingFields, isStepComplete } from '@/components/dashboard/companyProfile/validation'
import { useCompanyProfileState } from '@/components/dashboard/companyProfile/useCompanyProfileState'

export function CompanyProfilePage() {
  const { t } = useTranslation()
  const [activeStep, setActiveStep] = useState<StepKey>('basicData')
  const { contextValue, loading, saving, submitting, notification, saveDraft, submitProfile } =
    useCompanyProfileState()

  // Save / submit results are shown as toasts.
  useEffect(() => {
    if (notification) toast[notification.type](notification.message)
  }, [notification])

  const stepData = {
    form: contextValue.form,
    branches: contextValue.branches,
    documents: contextValue.documents,
  }

  const isLastStep = activeStep === STEPS[STEPS.length - 1]
  const currentStepComplete = isStepComplete(activeStep, stepData)
  const allStepsComplete = STEPS.every((step) => isStepComplete(step, stepData))

  const showMissingFieldsToast = (stepToCheck: StepKey) => {
    const missing = getStepMissingFields(stepToCheck, stepData, t)
    if (missing.length === 0) {
      toast.error(t('validation.fixErrors', 'Please complete all required fields before continuing.'))
      return
    }
    const header = [
      t('cab.setup.review.issues.required'),
      missing.length > 1 ? t('cab.companyProfile.issues.missingListHint') : '',
    ]
      .filter(Boolean)
      .join('\n')
    toast.error(header, {
      fields: missing.map((label) => ({ label })),
    })
  }

  const goNext = () => {
    if (!currentStepComplete) {
      showMissingFieldsToast(activeStep)
      return
    }
    const idx = STEPS.indexOf(activeStep)
    if (idx < STEPS.length - 1) setActiveStep(STEPS[idx + 1])
  }

  const handleFinalSubmit = () => {
    if (!allStepsComplete) {
      const firstIncomplete = STEPS.find((step) => !isStepComplete(step, stepData)) ?? activeStep
      if (firstIncomplete !== activeStep) setActiveStep(firstIncomplete)
      showMissingFieldsToast(firstIncomplete)
      return
    }
    void submitProfile()
  }

  const goBack = () => {
    const idx = STEPS.indexOf(activeStep)
    if (idx > 0) setActiveStep(STEPS[idx - 1])
  }

  return (
    <AppLayout>
      <AccreditationHeader titleKey="companyProfile.title" />

      <ProfileFormContext.Provider value={contextValue}>
        <div className="flex min-w-0 flex-1 flex-col gap-5 overflow-x-hidden overflow-y-auto p-3 sm:p-5">
          <Breadcrumb />

          <div className="flex flex-col gap-1">
            <h2 className="text-[24px] font-medium leading-[1.6] tracking-[-0.6px] text-neutral-900">
              {t('companyProfile.title')}
            </h2>
            <p className="text-[18px] font-light leading-[1.6] text-[#666]">
              {t(`companyProfile.stepSubtitles.${activeStep}`)}
            </p>
          </div>

          {isAuditClientSession() && getAuthSession()?.organization?.onboardingCompleted === false && (
            <p role="status" className="rounded-[8px] border border-[#fde68a] bg-[#fffbeb] px-4 py-3 text-[13px] text-[#8a5a00]">
              {t('companyProfile.requiredNotice', 'Please complete and submit your company profile to continue. The rest of the portal opens once it is submitted.')}
            </p>
          )}

          <Stepper activeStep={activeStep} onStepClick={setActiveStep} />

          {loading ? (
            <ProfileLoadingSkeleton />
          ) : (
            <>
              {activeStep === 'basicData' && <BasicDataStep />}
              {activeStep === 'address' && <AddressStep />}
              {activeStep === 'branches' && <BranchesStep />}
              {activeStep === 'officialDocs' && <OfficialDocsStep />}
            </>
          )}
        </div>

        <footer className="flex shrink-0 flex-col gap-3 border-t border-[#ececec] bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="min-w-0 flex-1" />
          <div className="flex flex-wrap gap-3">
            <Button
              variant="tertiary"
              size="lg"
              onClick={saveDraft}
              disabled={saving || loading}
              className="min-w-[120px] flex-1 bg-[#F3F6FD] sm:min-w-[180px] sm:flex-none"
            >
              {saving ? t('common.loading') : t('companyProfile.footer.saveDraft')}
            </Button>
            <Button
              variant="secondary"
              size="lg"
              onClick={goBack}
              disabled={activeStep === STEPS[0]}
              className="min-w-[120px] flex-1 sm:min-w-[180px] sm:flex-none"
            >
              {t('companyProfile.footer.back')}
            </Button>
            <Button
              variant="primary"
              size="lg"
              onClick={isLastStep ? handleFinalSubmit : goNext}
              disabled={loading || submitting}
              className="min-w-[120px] flex-1 sm:min-w-[180px] sm:flex-none"
            >
              {isLastStep
                ? submitting
                  ? t('common.loading')
                  : t('companyProfile.footer.submit')
                : t('companyProfile.footer.next')}
            </Button>
          </div>
        </footer>
      </ProfileFormContext.Provider>
    </AppLayout>
  )
}