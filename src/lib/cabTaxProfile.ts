import type { TFunction } from 'i18next'
import type { CabProfile, CabProfileUpdatePayload } from '@/lib/api/cabApi'

/** The bank account the CAB's clients pay to. Saved with PATCH /cab-profile. */
export interface CabTaxForm {
  bankName: string
  bankAccountHolder: string
  bankAccountNumber: string
  bankSwiftCode: string
}

export type CabTaxField = keyof CabTaxForm

export const emptyCabTaxForm: CabTaxForm = {
  bankName: '',
  bankAccountHolder: '',
  bankAccountNumber: '',
  bankSwiftCode: '',
}

export const CAB_TAX_FIELDS = Object.keys(emptyCabTaxForm) as CabTaxField[]

/** DOM ids of the inputs, used to focus a field from an error toast. */
export const CAB_TAX_FIELD_IDS: Record<CabTaxField, string> = {
  bankName: 'cab-bank-name',
  bankAccountHolder: 'cab-bank-holder',
  bankAccountNumber: 'cab-bank-number',
  bankSwiftCode: 'cab-bank-swift',
}

export function mapCabProfileToTaxForm(cab: CabProfile | null): CabTaxForm {
  return {
    bankName: cab?.bankName ?? '',
    bankAccountHolder: cab?.bankAccountHolder ?? '',
    bankAccountNumber: cab?.bankAccountNumber ?? '',
    bankSwiftCode: cab?.bankSwiftCode ?? '',
  }
}

export function mapTaxFormToPayload(form: CabTaxForm): CabProfileUpdatePayload {
  const orNull = (value: string) => value.trim() || null
  return {
    bankName: orNull(form.bankName),
    bankAccountHolder: orNull(form.bankAccountHolder),
    bankAccountNumber: orNull(form.bankAccountNumber),
    bankSwiftCode: orNull(form.bankSwiftCode),
  }
}

export function isCabTaxFormChanged(current: CabTaxForm, saved: CabTaxForm): boolean {
  return CAB_TAX_FIELDS.some((field) => current[field].trim() !== saved[field].trim())
}

/** Only filled values are checked; every field is optional. */
export function validateCabTaxForm(
  form: CabTaxForm,
  t: TFunction
): Partial<Record<CabTaxField, string>> {
  const errors: Partial<Record<CabTaxField, string>> = {}
  const check = (field: CabTaxField, isValid: boolean, message: string) => {
    if (form[field].trim() && !isValid) errors[field] = message
  }

  // the same rules as the backend; an account is only useful to a client when it is complete
  check('bankAccountNumber', /^[A-Z0-9](?:[ -]?[A-Z0-9]){4,33}$/i.test(form.bankAccountNumber.trim()), t('clientQuotations.receipt.bank.accountNumberInvalid'))
  check('bankSwiftCode', /^[A-Z0-9]{8}(?:[A-Z0-9]{3})?$/i.test(form.bankSwiftCode.trim()), t('cab.companyProfile.tax.errors.swift'))
  const account = ['bankName', 'bankAccountHolder', 'bankAccountNumber'] as const
  if ([...account, 'bankSwiftCode' as const].some((field) => form[field].trim())) {
    for (const field of account) if (!form[field].trim()) errors[field] = t('validation.required')
  }

  return errors
}
