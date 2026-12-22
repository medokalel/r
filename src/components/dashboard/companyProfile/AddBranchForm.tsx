import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type CountryCode } from '@/components/auth/CountryCodeSelect'
import { Button } from '@/components/ui/Button'
import { AppIcon, AddCircleIcon } from '@/components/icons'
import { collectErrors } from '@/hooks/useFieldValidation'
import { useIpLocation } from '@/hooks/useIpLocation'
import { createBranch } from '@/lib/api/organizationProfileApi'
import { toast } from '@/lib/toast'
import { BranchFormFields } from './BranchFormFields'
import { branchPayloadFrom } from './mappers'
import { profileCardClassName } from './constants'
import { useProfileForm } from './ProfileFormContext'
import { EMPTY_BRANCH_FORM, type BranchFormValues } from './types'
import { branchRules, isBranchFormComplete } from './validation'

interface AddBranchFormProps {
  onSaved?: () => void
  onCancel?: () => void
}

export function AddBranchForm({ onSaved, onCancel }: AddBranchFormProps = {}) {
  const { t } = useTranslation()
  const ipLocation = useIpLocation()
  const { form: profileForm, refreshBranches, notify, handleApiError } = useProfileForm()
  const [form, setForm] = useState<BranchFormValues>(EMPTY_BRANCH_FORM)
  const [saving, setSaving] = useState(false)

  const set = <K extends keyof BranchFormValues>(key: K, value: BranchFormValues[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }))

  const countryCode: CountryCode =
    form.countryCode ??
    profileForm.country ??
    profileForm.countryCode ??
    (ipLocation?.countryCode as CountryCode | undefined) ??
    'SA'

  const getMissingBranchFields = (): string[] => {
    const missing: string[] = []
    const errs = collectErrors(form, branchRules(t, countryCode))
    if (errs.branchName) missing.push(t('companyProfile.addBranch.branchName', 'Branch Name'))
    if (errs.commercialRegisterNumber) {
      missing.push(t('companyProfile.addBranch.commercialRegister', 'Branch Commercial Registry'))
    }
    if (errs.address) missing.push(t('companyProfile.addBranch.address', 'Branch Address'))
    if (errs.googleMapUrl) missing.push(t('companyProfile.address.googleMapUrl', 'Google Maps Link'))
    if (errs.branchManagerName) missing.push(t('companyProfile.addBranch.managerName', 'Branch Manager'))
    if (errs.phoneNumber) missing.push(t('companyProfile.basicData.phoneNumber', 'Phone Number'))
    if (form.sectors.length === 0) missing.push(t('companyProfile.addBranch.sector', 'Sector'))
    if (errs.employeeCount) missing.push(t('companyProfile.basicData.employeeCount', 'Number of Employees'))
    return missing
  }

  const onSave = async () => {
    if (!isBranchFormComplete(form, countryCode)) {
      const missing = getMissingBranchFields()
      if (missing.length > 0) {
        const header = [
          t('cab.setup.review.issues.required'),
          missing.length > 1 ? t('cab.companyProfile.issues.missingListHint') : '',
        ]
          .filter(Boolean)
          .join('\n')
        toast.error(header, {
          fields: missing.map((label) => ({ label })),
        })
      } else {
        toast.error(t('validation.fixErrors', 'Please complete all required fields.'))
      }
      return
    }
    setSaving(true)
    try {
      await createBranch(branchPayloadFrom(form, countryCode))
      await refreshBranches()
      setForm(EMPTY_BRANCH_FORM)
      notify({ type: 'success', message: t('companyProfile.messages.branchSaved') })
      onSaved?.()
    } catch (error) {
      handleApiError(error)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className={profileCardClassName}>
      <div className="flex items-center gap-2">
        <AppIcon icon={AddCircleIcon} size={22} className="text-primary" />
        <p className="text-[18px] font-bold leading-[1.6] text-primary">
          {t('companyProfile.addBranch.title')}
        </p>
      </div>

      <div className="flex flex-col gap-5">
        <BranchFormFields form={form} set={set} countryCode={countryCode} />

        <div className="flex flex-col gap-3 sm:flex-row">
          {onCancel && (
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="w-full sm:w-auto sm:min-w-[140px]"
              onClick={onCancel}
              disabled={saving}
            >
              {t('companyProfile.addBranch.cancelButton', 'Cancel')}
            </Button>
          )}
          <Button
            variant="primary"
            size="lg"
            className="w-full flex-1"
            onClick={onSave}
            disabled={saving}
          >
            {saving ? t('common.loading') : t('companyProfile.addBranch.saveButton')}
          </Button>
        </div>
      </div>
    </div>
  )
}
