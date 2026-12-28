import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SelectField, TextField } from '@/components/ui'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { createCreditNote, invoiceError, invoiceMoney, PAYMENT_METHODS, recordPayment, type CabInvoiceItem, type PaymentMethod } from '@/lib/api/cabInvoiceRegisterApi'
import { toast } from '@/lib/toast'
import { isoToday } from '@/lib/timeZone'

export type InvoiceEntryKind = 'payment' | 'credit'

interface InvoiceEntryDialogProps {
  kind: InvoiceEntryKind
  invoice: CabInvoiceItem
  onClose: () => void
  onSaved: () => void
}

/** Records a payment on an issued invoice, or gives a credit note for it. */
export function InvoiceEntryDialog({ kind, invoice, onClose, onSaved }: InvoiceEntryDialogProps) {
  const { t } = useTranslation()
  const isPayment = kind === 'payment'
  const max = isPayment ? invoice.balance : Math.round((invoice.total - invoice.credited) * 100) / 100
  const [amount, setAmount] = useState(isPayment ? max.toFixed(2) : '')
  const [date, setDate] = useState(isoToday())
  const [method, setMethod] = useState<PaymentMethod>('BANK_TRANSFER')
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)

  const value = Number(amount)
  const amountProblem = !amount
    ? undefined
    : !(value > 0)
      ? t('cab.invoices.register.amountPositiveError')
      : value > max
        ? t('cab.invoices.register.amountExceedsError', { balance: invoiceMoney(max), currency: invoice.currency })
        : undefined
  const ready = value > 0 && !amountProblem && (isPayment ? Boolean(date) && date <= isoToday() : text.trim().length >= 3)

  const save = async () => {
    setError(null)
    try {
      if (isPayment) await recordPayment(invoice.id, { amount: value, date, method, reference: text.trim() })
      else await createCreditNote(invoice.id, { amount: value, reason: text.trim() })
      toast.success(t(isPayment ? 'cab.invoices.details.paymentSuccessToast' : 'cab.invoices.register.creditSuccessNotice'))
      onSaved()
      onClose()
    } catch (err) {
      setError(invoiceError(err, t))
    }
  }

  return (
    <ConfirmDialog
      open
      title={t(isPayment ? 'cab.invoices.register.recordPaymentTitle' : 'cab.invoices.register.creditNoteTitle', { invoiceNumber: invoice.number })}
      description={isPayment ? undefined : t('cab.invoices.register.creditNoteDesc', { invoiceNumber: invoice.number })}
      confirmLabel={t(isPayment ? 'cab.invoices.register.save' : 'cab.invoices.register.creditNoteTitle')}
      confirmDisabled={!ready}
      onConfirm={save}
      onClose={onClose}
    >
      <div className="space-y-4">
        {error && <p role="alert" className="rounded-[8px] border border-error-200 bg-error-50 p-3 text-[13px] font-medium text-error-700">{error}</p>}
        <p className="rounded-[8px] border border-[#c5d7fa] bg-[#e8edfc] p-3 text-[13px] font-medium text-primary" aria-live="polite">
          {t(isPayment ? 'cab.invoices.register.leftAfter' : 'cab.invoices.register.creditLeft', {
            amount: invoiceMoney(Math.max(0, isPayment ? max - (value || 0) : max)),
            currency: invoice.currency,
          })}
        </p>
        <TextField
          id="entry-amount" label={t('cab.invoices.register.amountLabel', { currency: invoice.currency })} required
          type="number" min="0.01" step="0.01" max={max} dir="ltr" value={amount} onChange={(e) => setAmount(e.target.value)} error={amountProblem}
        />
        {isPayment && (
          <>
            <TextField
              id="entry-date" label={t('cab.invoices.register.paymentDateLabel')} required type="date" max={isoToday()} value={date} onChange={(e) => setDate(e.target.value)}
              error={date > isoToday() ? t('cab.invoices.errors.DATE_IN_FUTURE') : undefined}
            />
            <SelectField
              id="entry-method" label={t('cab.invoices.register.paymentMethodLabel')} value={method} onChange={(next) => setMethod(next as PaymentMethod)}
              options={PAYMENT_METHODS.map((m) => ({ value: m, label: t(`cab.invoices.methods.${m}`) }))}
            />
          </>
        )}
        <TextField
          id="entry-text" label={t(isPayment ? 'cab.invoices.register.referenceLabel' : 'cab.invoices.register.creditReasonLabel')} required={!isPayment}
          maxLength={isPayment ? 100 : 500} value={text} onChange={(e) => setText(e.target.value)}
          placeholder={t(isPayment ? 'cab.invoices.register.referencePlaceholder' : 'cab.invoices.register.creditReasonPlaceholder')}
        />
      </div>
    </ConfirmDialog>
  )
}
