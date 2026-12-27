import { useRef, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { useTranslation } from 'react-i18next'
import { parseIsoDate, toIsoDate } from '@/components/dashboard/companyProfile/mappers'
import { AppIcon, DocumentTextOutlineIcon, DownloadTrayIcon, EyeIcon } from '@/components/icons'
import { FormField, TextField } from '@/components/ui'
import { Button } from '@/components/ui/Button'
import { DatePicker } from '@/components/ui/DatePicker'
import { FieldError } from '@/components/ui/FieldError'
import { useBlobUrl } from '@/hooks/useBlobUrl'
import type { BankTransferDetails } from '@/lib/api/cabQuotationApi'
import { formatQuotationDate } from '@/lib/clientQuotationFormat'
import { downloadRemoteFile, sameOriginUploadUrl } from '@/lib/downloadRemoteFile'
import { toEnglishDigits } from '@/lib/englishDigits'
import { formatUploadedFileName } from '@/lib/files'

const label = (field: keyof BankTransferDetails) => `clientQuotations.receipt.bank.${field}`

/** The bank transfer behind a receipt, as the client sent it. Receipts from before these were asked for have none. */
export function BankTransferFacts({ details }: { details?: BankTransferDetails | null }) {
  const { t, i18n } = useTranslation()
  if (!details) return null
  const facts: [keyof BankTransferDetails, string | null][] = [
    ['bankName', details.bankName],
    ['accountHolder', details.accountHolder],
    ['accountNumber', details.accountNumber],
    ['transferDate', formatQuotationDate(details.transferDate, i18n.language)],
    ['transferReference', details.transferReference],
  ]
  return (
    <div className="rounded-[12px] border border-[#ececec] bg-[#fafbfd] px-4 py-3">
      <h3 className="text-[14px] font-semibold text-neutral-900">{t('clientQuotations.receipt.bank.title')}</h3>
      <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
        {facts.map(([field, value]) => (
          <div key={field} className="min-w-0">
            <dt className="text-[12px] text-neutral-500">{t(label(field))}</dt>
            <dd className="mt-0.5 break-words text-start text-[14px] font-medium text-neutral-900"><bdi>{value || '—'}</bdi></dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

/** The receipt itself. It is loaded into the page, so its storage link is never shown. */
function ReceiptContent({ url, name }: { url: string; name: string }) {
  const { t } = useTranslation()
  const { blobUrl, error } = useBlobUrl(sameOriginUploadUrl(url))
  if (error) return <p role="alert" className="p-6 text-[14px] text-error-700">{t('errors.generic')}</p>
  if (!blobUrl) return <p role="status" className="p-6 text-[14px] text-neutral-500">{t('common.loading')}</p>
  return /\.(png|jpe?g|webp)$/i.test(url) ? (
    <img src={blobUrl} alt={name} className="max-h-full max-w-full object-contain" />
  ) : (
    <iframe src={`${blobUrl}#navpanes=0&view=FitH`} title={name} className="size-full" />
  )
}

/** A sent receipt by its file name; the name opens it on the page. */
export function PaymentReceiptFile({ url, name, uploadedAt }: { url: string; name?: string | null; uploadedAt?: string | null }) {
  const { t } = useTranslation()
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
              {t('clientQuotations.receipt.uploadedAt')}: <bdi>{uploadedAt}</bdi>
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

/** The client's payment: the bank transfer details and its receipt, sent together. `onSend` resolves to whether it was sent. */
export function PaymentReceiptForm({ previous, again, onSend }: { previous?: BankTransferDetails | null; again: boolean; onSend: (file: File, details: BankTransferDetails) => Promise<boolean> }) {
  const { t } = useTranslation()
  const [details, setDetails] = useState<BankTransferDetails>(
    previous ?? { bankName: '', accountHolder: '', accountNumber: '', transferDate: '', transferReference: '' },
  )
  const [file, setFile] = useState<File | null>(null)
  const [tried, setTried] = useState(false)
  const [sending, setSending] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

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
    if (!file || Object.values(errors).some(Boolean)) return
    setSending(true)
    if (await onSend(file, details)) {
      setFile(null)
      setTried(false)
      if (fileRef.current) fileRef.current.value = ''
    }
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
    <form noValidate onSubmit={(e) => void send(e)} className="flex flex-col gap-4 rounded-[12px] border border-dashed border-[#c7d4f7] bg-[#f8faff] p-4">
      <h3 className="text-[14px] font-semibold text-neutral-900">{t('clientQuotations.receipt.bank.title')}</h3>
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
      <div className="flex flex-col gap-2">
        <label htmlFor="payment-receipt-input" className="text-[13px] font-medium text-neutral-800">
          {t('clientQuotations.receipt.selectFile')}
          <span className="text-error-600"> *</span>
        </label>
        <input
          ref={fileRef}
          id="payment-receipt-input"
          type="file"
          accept="application/pdf,image/png,image/jpeg,image/webp"
          disabled={sending}
          aria-invalid={shown.file ? true : undefined}
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className="block w-full text-[13px] text-neutral-700 file:me-3 file:cursor-pointer file:rounded-[8px] file:border-0 file:bg-[#e8edfc] file:px-4 file:py-2 file:text-[13px] file:font-semibold file:text-primary hover:file:bg-[#dbe4fb]"
        />
        <FieldError>{shown.file}</FieldError>
      </div>
      <Button type="submit" variant="primary" disabled={sending} className="self-start">
        {t(`clientQuotations.receipt.${sending ? 'uploading' : again ? 'reuploadButton' : 'uploadButton'}`)}
      </Button>
    </form>
  )
}
