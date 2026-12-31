import { useTranslation } from 'react-i18next'
import { SetupNote, SetupSection } from '@/components/auth/cab/setup/CabSetupPrimitives'
import { TextField } from '@/components/ui'
import { toEnglishDigits } from '@/lib/englishDigits'
import {
  CAB_TAX_FIELD_IDS,
  type CabTaxField,
  type CabTaxForm,
} from '@/lib/cabTaxProfile'

interface CabTaxInvoiceSectionProps {
  value: CabTaxForm
  onChange: (next: CabTaxForm) => void
  errors: Partial<Record<CabTaxField, string>>
}

/** The account the CAB's clients transfer to, printed on its invoices. */
export function CabTaxInvoiceSection({ value, onChange, errors }: CabTaxInvoiceSectionProps) {
  const { t } = useTranslation()

  const setField = (field: CabTaxField, next: string) => onChange({ ...value, [field]: next })

  const bankField = (field: 'bankName' | 'bankAccountHolder' | 'bankAccountNumber' | 'bankSwiftCode', maxLength: number, ltr = false) => (
    <TextField
      id={CAB_TAX_FIELD_IDS[field]}
      label={t(`cab.companyProfile.tax.${field}`)}
      dir={ltr ? 'ltr' : 'auto'}
      autoComplete="off"
      maxLength={maxLength}
      value={value[field]}
      onChange={(event) => setField(field, ltr ? toEnglishDigits(event.target.value) : event.target.value)}
      error={errors[field]}
    />
  )

  return (
    <SetupSection title={t('cab.companyProfile.tax.bankTitle')}>
      <div className="space-y-6">
        <SetupNote>{t('cab.companyProfile.tax.bankHint')}</SetupNote>
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2">
          {bankField('bankName', 120)}
          {bankField('bankAccountHolder', 150)}
          {bankField('bankAccountNumber', 60, true)}
          {bankField('bankSwiftCode', 11, true)}
        </div>
      </div>
    </SetupSection>
  )
}
