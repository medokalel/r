import { useState, type ReactNode } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { useTranslation } from 'react-i18next'
import { FileUploadField } from '@/components/auth/FileUploadField'
import { parseIsoDate, toIsoDate } from '@/components/dashboard/companyProfile/mappers'
import { AppIcon, DocumentTextOutlineIcon, DownloadTrayIcon, EyeIcon } from '@/components/icons'
import { FormField, TextField } from '@/components/ui'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { DatePicker } from '@/components/ui/DatePicker'
import { FieldError } from '@/components/ui/FieldError'
import { useBlobUrl } from '@/hooks/useBlobUrl'
import type { BankTransferDetails } from '@/lib/api/cabQuotationApi'
import type { CabBankAccount } from '@/lib/api/clientQuotationsApi'
import { formatQuotationDate, formatQuotationDateTime } from '@/lib/clientQuotationFormat'
import { downloadRemoteFile, sameOriginUploadUrl } from '@/lib/downloadRemoteFile'
import { toEnglishDigits } from '@/lib/englishDigits'
import { formatUploadedFileName } from '@/lib/files'
import { cn } from '@/lib/utils'

const label = (field: keyof BankTransferDetails) => `clientQuotations.receipt.bank.${field}`

/** The bank transfer behind a receipt, as it was sent. Receipts from before these were asked for have none. */
function BankTransferFacts({ details }: { details?: BankTransferDetails | null }) {
  const { t, i18n } = useTranslation()
  if (!details) return null
  const facts: [keyof BankTransferDetails, string | null][] = [
    ['bankName', details.bankName],
    ['accountHolder', details.accountHolder],
    ['accountNumber', details.accountNumber],
    ['transferDate', formatQuotationDate(details.transferDate, i18n.language)],
    ['transferReference', details.transferReference],
  ]
  return <BankFacts title={t('clientQuotations.receipt.bank.title')} facts={facts.map(([field, value]) => [t(label(field)), value])} />
}

function BankFacts({ title, facts }: { title: string; facts: [string, string | null][] }) {
  return (
    <div className="rounded-[12px] border border-[#ececec] bg-[#fafbfd] px-4 py-3">
      <h3 className="text-[14px] font-semibold text-neutral-900">{title}</h3>
      <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
        {facts.map(([name, value]) => (
          <div key={name} className="min-w-0">
            <dt className="text-[12px] text-neutral-500">{name}</dt>
            <dd className="mt-0.5 break-words text-start text-[14px] font-medium text-neutral-900"><bdi>{value || '—'}</bdi></dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

/** The CAB's account, next to the amount the client transfers to it. */
export function TransferTo({ account }: { account?: CabBankAccount | null }) {
  const { t } = useTranslation()
  if (!account) return <Alert tone="warning" title={t('clientQuotations.receipt.noAccount')} />
  return (
    <BankFacts
      title={t('clientQuotations.receipt.transferTo')}
      facts={[
        [t(label('bankName')), account.bankName],
        [t(label('accountHolder')), account.bankAccountHolder],
        [t(label('accountNumber')), account.bankAccountNumber],
        ...(account.bankSwiftCode ? [[t('clientQuotations.receipt.bank.swift'), account.bankSwiftCode] as [string, string]] : []),
      ]}
    />
  )
}

/** The receipt itself. It is loaded into the page, so its storage link is never shown. */
function ReceiptContent({ url, name }: { url: string; name: string }) {
  const { t } = useTranslation()
  const { blobUrl, type, error } = useBlobUrl(sameOriginUploadUrl(url))
  if (error) return <p role="alert" className="p-6 text-[14px] text-error-700">{t('errors.generic')}</p>
  if (!blobUrl) return <p role="status" className="p-6 text-[14px] text-neutral-500">{t('common.loading')}</p>
  return type.startsWith('image/') ? (
    <img src={blobUrl} alt={name} className="max-h-full max-w-full object-contain" />
  ) : (
    <iframe src={`${blobUrl}#navpanes=0&view=FitH`} title={name} className="size-full" />
  )
}

/** A payment that was sent, the same for whoever paid and whoever reviews it. */
export function SentPayment({ details, ...receipt }: ReceiptProps & { details?: BankTransferDetails | null }) {
  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <ReceiptFile {...receipt} />
      <BankTransferFacts details={details} />
    </div>
  )
}

interface ReceiptProps {
  url: string
  name?: string | null
  uploadedAt?: string | null
}

/** The receipt by its file name; the name opens it on the page. */
function ReceiptFile({ url, name, uploadedAt }: ReceiptProps) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const fileName = formatUploadedFileName(name, url, t('clientQuotations.receipt.defaultFileName'))
  const download = (
    <Button type="button" variant="secondary" size="sm" onClick={() => void downloadRemoteFile(url, fileName)}>
      <AppIcon icon={DownloadTrayIcon} size={16} />
      {t('cab.quotationFlow.receipt.downloadFile')}
    </Button>
  )
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#ececec] bg-[#fafbfd] px-4 py-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-[#eef2fd] text-primary">
          <AppIcon icon={DocumentTextOutlineIcon} size={20} />
        </span>
        <div className="min-w-0">
          <button type="button" dir="auto" onClick={() => setOpen(true)} className="block max-w-full truncate text-start text-[14px] font-semibold text-primary underline underline-offset-2">
            {fileName}
          </button>
          {uploadedAt && (
            <p className="text-[12px] text-neutral-500">
              {t('clientQuotations.receipt.uploadedAt')}: <bdi>{formatQuotationDateTime(uploadedAt, i18n.language)}</bdi>
            </p>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
          <AppIcon icon={EyeIcon} size={16} />
          {t('cab.quotationFlow.receipt.previewFile')}
        </Button>
        {download}
      </div>
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
          <Dialog.Content aria-describedby={undefined} className="fixed start-1/2 top-1/2 z-50 flex h-[85vh] w-[min(900px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-[var(--radius-md)] bg-white p-5 shadow-xl focus:outline-none rtl:translate-x-1/2">
            <Dialog.Title dir="auto" className="truncate text-start text-[16px] font-semibold text-neutral-900">{fileName}</Dialog.Title>
            <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-[8px] border border-[#ececec] bg-[#f9fafc]">
              <ReceiptContent url={url} name={fileName} />
            </div>
            <div className="flex flex-wrap justify-end gap-3">
              {download}
              <Button type="button" size="sm" onClick={() => setOpen(false)}>{t('common.close')}</Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  )
}

/**
 * Paying, the same for a quotation and a subscription: what is paid (`children`), the bank transfer details and the
 * receipt, sent together.
 */
export function PaymentForm({ previous, onSend, onCancel, className, children }: { previous?: BankTransferDetails | null; onSend: (file: File, details: BankTransferDetails) => Promise<void>; onCancel?: () => void; className?: string; children?: ReactNode }) {
  const { t } = useTranslation()
  const [details, setDetails] = useState<BankTransferDetails>(
    previous ?? { bankName: '', accountHolder: '', accountNumber: '', transferDate: '', transferReference: '' },
  )
  const [file, setFile] = useState<File | null>(null)
  const [tried, setTried] = useState(false)
  const [sending, setSending] = useState(false)

  const required = t('validation.required')
  // the same rules as the backend's receiptBankDetailsSchema
  const errors: Partial<Record<keyof BankTransferDetails | 'file', string>> = {
    bankName: details.bankName.trim().length < 2 ? required : undefined,
    accountHolder: details.accountHolder.trim().length < 2 ? required : undefined,
    accountNumber: !details.accountNumber.trim()
      ? required
      : /^[A-Z0-9]{5,34}$/i.test(details.accountNumber.replace(/[\s-]/g, '')) ? undefined : t('clientQuotations.receipt.bank.accountNumberInvalid'),
    transferDate: details.transferDate ? undefined : required,
    file: file ? undefined : required,
  }
  const shown = tried ? errors : {}

  const send = async (event: React.FormEvent) => {
    event.preventDefault()
    setTried(true)
    if (sending || !file || Object.values(errors).some(Boolean)) return
    setSending(true)
    await onSend(file, details)
    setSending(false)
  }

  const field = (name: 'bankName' | 'accountHolder' | 'accountNumber' | 'transferReference', maxLength: number) => (
    <TextField
      id={`payment-${name}`}
      label={t(label(name))}
      required={name !== 'transferReference'}
      maxLength={maxLength}
      dir={name === 'accountNumber' || name === 'transferReference' ? 'ltr' : 'auto'}
      autoComplete="off"
      value={details[name] ?? ''}
      error={name === 'transferReference' ? undefined : shown[name]}
      disabled={sending}
      onChange={(e) => setDetails({ ...details, [name]: name === 'accountNumber' ? toEnglishDigits(e.target.value) : e.target.value })}
    />
  )

  return (
    <form noValidate onSubmit={(e) => void send(e)} className={cn('flex flex-col', className)}>
      <div className="flex flex-col gap-5 overflow-y-auto p-6 max-sm:flex-1">
        {children}
        <h3 className="text-body-2-semibold text-neutral-900">{t('clientQuotations.receipt.bank.yours')}</h3>
        <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
          {field('bankName', 120)}
          {field('accountHolder', 150)}
          {field('accountNumber', 60)}
          <FormField label={t(label('transferDate'))} required>
            <div role="group" aria-label={t(label('transferDate'))}>
              <DatePicker className={shown.transferDate && '[&>button]:border-error-500 [&>button]:shadow-[0_0_0_3px_var(--color-error-50)]'} value={parseIsoDate(details.transferDate) ?? null} maxDate={new Date()} disabled={sending} onChange={(date) => setDetails({ ...details, transferDate: toIsoDate(date) })} />
              <FieldError>{shown.transferDate}</FieldError>
            </div>
          </FormField>
          {field('transferReference', 100)}
        </div>
        <FileUploadField label={t('subscription.receipt')} required accept=".pdf,.jpg,.jpeg,.png" hint={t('subscription.receiptHint')} file={file} onChange={setFile} error={shown.file} />
      </div>
      <div className="flex justify-end gap-3 border-t border-neutral-100 px-6 py-4">
        {onCancel && <Button type="button" variant="secondary" onClick={onCancel} disabled={sending}>{t('common.cancel')}</Button>}
        <Button type="submit" disabled={sending}>{sending ? t('common.saving') : t('subscription.send')}</Button>
      </div>
    </form>
  )
}
