import { type ReactNode, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AppIcon, TrashIcon, UploadOutlineIcon } from '@/components/icons'
import { uploadOnboardingAsset } from '@/lib/api/uploadsApi'
import { formatUploadedFileName, rememberUploadedFileName } from '@/lib/files'
import { resolvePublicAssetUrl } from '@/lib/publicAssetUrl'
import { getUserErrorMessage } from '@/lib/errorMessages'
import { fileUploadLimits, fileUploadRejection } from '@/lib/fileUpload'
import { useUploadRejectionMessage, useUploadState } from '@/hooks/useUploadState'
import { UploadErrorBanner, UploadingStatus } from '@/components/ui/UploadFeedback'
import { cn } from '@/lib/utils'

/** POST /uploads/onboarding-asset: 10 MB, PDF/PNG/JPEG/WebP/SVG/DOC/DOCX/XLS/XLSX. */
const SETUP_ASSET_LIMITS = fileUploadLimits(
  '.pdf,.png,.jpg,.jpeg,.webp,.svg,.doc,.docx,.xls,.xlsx',
  10,
  [
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/svg+xml',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ]
)
/** The mark field renders its file as an image, so only images are taken there. */
const SETUP_MARK_LIMITS = fileUploadLimits(
  '.svg,.png,.webp,.jpg,.jpeg',
  10,
  ['image/svg+xml', 'image/png', 'image/webp', 'image/jpeg']
)

/** Tinted info panel aligned with iCasco card sections. */
export function SetupSection({
  title,
  help,
  action,
  children,
  className,
}: {
  title?: string
  help?: ReactNode
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section
      className={cn(
        'rounded-[12px] border border-[#ececec] bg-[#f8faff] p-5',
        className
      )}
    >
      {(title || action) && (
        <div className="mb-3.5 flex items-center justify-between gap-3">
          {title && (
            <div className="flex items-center gap-1.5">
              <p className="text-[15px] font-semibold text-neutral-900">{title}</p>
              {help}
            </div>
          )}
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

/** Single/multi-select card styled identically to iCasco's CabOptionCard. */
export function SetupOptionCard({
  title,
  description,
  selected,
  onSelect,
}: {
  title: string
  description: string
  selected: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        'relative flex min-h-[104px] w-full flex-col items-start justify-center gap-2 rounded-[var(--radius-sm)] border-2 bg-white p-5 pe-10 text-start transition-all duration-200',
        selected
          ? 'border-dashed border-primary bg-primary-subtle shadow-sm'
          : 'border-neutral-200 hover:border-neutral-300'
      )}
    >
      <span
        className={cn(
          'text-[15px] font-semibold leading-[1.4]',
          selected ? 'text-primary' : 'text-neutral-900'
        )}
      >
        {title}
      </span>
      <span className="text-[12.5px] leading-[1.6] text-neutral-500">{description}</span>
      <span
        className={cn(
          'absolute end-4 top-4 flex size-4 shrink-0 items-center justify-center rounded-[3px] border text-[10px] leading-none text-white transition-all duration-200',
          selected
            ? 'scale-100 border-primary bg-primary opacity-100'
            : 'scale-75 border-neutral-300 bg-neutral-300 opacity-80'
        )}
        aria-hidden
      >
        ✓
      </span>
    </button>
  )
}

/** Rounded grey pill used for secondary row actions ("Edit"). */
export function SetupPill({ label, onClick }: { label: string; onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-full border border-[var(--cab-border)] bg-[var(--cab-chip)] px-5 py-1.5 text-[11px] font-bold text-[var(--cab-muted)] hover:bg-white"
    >
      {label}
    </button>
  )
}

/** Outlined dashed primary action button ("+ Add location", "+ Add another"). */
export function SetupAddLink({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-10 items-center gap-1.5 rounded-[var(--radius-sm)] border border-dashed border-primary/50 bg-[#f8faff] px-4 text-[13.5px] font-semibold leading-none text-primary transition-colors hover:border-primary hover:bg-primary-subtle"
    >
      {label}
    </button>
  )
}

/** The pill switch used for every "rule" toggle in the deck. */
export function SetupSwitch({
  checked,
  onChange,
  ariaLabel,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  ariaLabel?: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors',
        checked ? 'bg-primary' : 'bg-neutral-200'
      )}
    >
      <span
        className={cn(
          'inline-block size-4 transform rounded-full bg-white transition-transform',
          checked ? 'translate-x-6 rtl:-translate-x-6' : 'translate-x-1 rtl:-translate-x-1'
        )}
      />
    </button>
  )
}

/** Label + switch row, e.g. "Block mark use after expiry". */
export function SetupToggleRow({
  label,
  help,
  description,
  checked,
  onChange,
}: {
  label: string
  help?: ReactNode
  description?: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <p className="text-[13px] text-[var(--cab-ink)]">{label}</p>
          {help}
        </div>
        {description && <p className="mt-0.5 text-[12px] text-[var(--cab-muted)]">{description}</p>}
      </div>
      <SetupSwitch checked={checked} onChange={onChange} ariaLabel={label} />
    </div>
  )
}

/**
 * Inline note. The deck sets these as plain coloured text (primary for hints,
 * amber for cautions) rather than a filled callout.
 */
export function SetupNote({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warning' }) {
  return (
    <p
      className={cn(
        'text-[13px] font-medium',
        tone === 'warning' ? 'text-[#b45309]' : 'text-primary'
      )}
    >
      {children}
    </p>
  )
}

/** A repeatable record (location, accreditation, scope) with a remove control. */
export function SetupRecordCard({
  title,
  onRemove,
  removeLabel,
  children,
}: {
  title: string
  onRemove?: () => void
  removeLabel?: string
  children: ReactNode
}) {
  return (
    <div className="rounded-[12px] border border-[#ececec] bg-[#f8faff] p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="text-[14px] font-semibold text-primary">{title}</p>
        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            aria-label={removeLabel}
            className="flex items-center gap-1 rounded-[var(--radius-sm)] px-2.5 py-1 text-[12px] font-medium text-error-500 hover:bg-[#fef2f2]"
          >
            <AppIcon icon={TrashIcon} size={14} />
            {removeLabel}
          </button>
        )}
      </div>
      <div className="space-y-5">{children}</div>
    </div>
  )
}

export function SetupFileInput({
  id,
  fileName,
  onFileNameChange,
  accept = '.pdf',
  selectLabel,
  changeLabel,
  removeLabel,
}: {
  id: string
  fileName: string
  onFileNameChange: (fileName: string) => void
  accept?: string
  selectLabel: string
  changeLabel: string
  removeLabel: string
}) {
  const { t } = useTranslation()
  const inputRef = useRef<HTMLInputElement>(null)
  const [displayName, setDisplayName] = useState('')
  const upload = useUploadState<'file'>()
  const rejectionMessage = useUploadRejectionMessage()
  // The picker suggests `accept`, but the check follows the endpoint, so a
  // file the API would take is never blocked here.
  const limits = SETUP_ASSET_LIMITS
  const uploading = upload.isUploading('file')

  const handleSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    const rejection = fileUploadRejection(file, limits)
    if (rejection) {
      upload.setError('file', rejectionMessage(rejection, file, limits))
      return
    }
    upload.dismissError('file')

    await upload.run('file', async () => {
      try {
        const uploaded = await uploadOnboardingAsset(file)
        rememberUploadedFileName(uploaded.fileUrl, file.name)
        setDisplayName(file.name)
        onFileNameChange(uploaded.fileUrl)
      } catch (uploadError) {
        upload.setError('file', getUserErrorMessage(uploadError, t))
      }
    })
  }

  const persistedName = formatUploadedFileName(fileName, fileName)

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {fileName ? (
          <>
            <a
              href={resolvePublicAssetUrl(fileName)}
              target="_blank"
              rel="noopener noreferrer"
              className="max-w-[220px] truncate rounded-[var(--radius-sm)] bg-primary-subtle px-3 py-2 text-body-3 text-primary"
            >
              {displayName || persistedName}
            </a>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={uploading}
              className="rounded-[var(--radius-sm)] border border-neutral-200 px-3 py-2 text-body-3-medium text-primary hover:bg-neutral-50 disabled:opacity-50"
            >
              {uploading ? <UploadingStatus /> : changeLabel}
            </button>
            <button
              type="button"
              onClick={() => {
                setDisplayName('')
                onFileNameChange('')
              }}
              disabled={uploading}
              className="rounded-[var(--radius-sm)] px-3 py-2 text-body-3-medium text-error-500 hover:bg-[#fef2f2] disabled:opacity-50"
            >
              {removeLabel}
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-dashed border-[#7594f0] px-4 py-2 text-body-3-medium text-primary hover:bg-primary-subtle disabled:opacity-50"
          >
            {uploading ? (
              <UploadingStatus />
            ) : (
              <>
                <AppIcon icon={UploadOutlineIcon} size={18} />
                {selectLabel}
              </>
            )}
          </button>
        )}
        <input
          ref={inputRef}
          id={id}
          type="file"
          accept={accept}
          className="sr-only"
          onChange={(event) => void handleSelect(event)}
        />
      </div>
      <UploadErrorBanner
        message={upload.errors.file}
        onDismiss={() => upload.dismissError('file')}
      />
    </div>
  )
}

export function SetupMarkUpload({
  id,
  label,
  help,
  caption,
  imageUrl,
  onImageUrlChange,
  uploadLabel,
  removeLabel,
}: {
  id: string
  label: string
  help?: ReactNode
  caption: ReactNode
  imageUrl: string | null
  onImageUrlChange: (url: string | null) => void
  uploadLabel: string
  removeLabel: string
}) {
  const { t } = useTranslation()
  const inputRef = useRef<HTMLInputElement>(null)
  const upload = useUploadState<'image'>()
  const rejectionMessage = useUploadRejectionMessage()
  const uploading = upload.isUploading('image')

  const handleSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    const rejection = fileUploadRejection(file, SETUP_MARK_LIMITS)
    if (rejection) {
      upload.setError(
        'image',
        rejectionMessage(rejection, file, SETUP_MARK_LIMITS)
      )
      return
    }
    upload.dismissError('image')

    await upload.run('image', async () => {
      try {
        const uploaded = await uploadOnboardingAsset(file)
        onImageUrlChange(uploaded.fileUrl)
      } catch (uploadError) {
        upload.setError('image', getUserErrorMessage(uploadError, t))
      }
    })
  }

  return (
    <div className="flex flex-col items-center gap-2 rounded-[var(--radius-sm)] border border-dashed border-[#7594f0] bg-[#f3f6fd] p-4 text-center">
      <div className="flex items-center gap-1.5">
        <p className="text-[13px] font-bold text-[var(--cab-ink)]">{label}</p>
        {help}
      </div>

      {imageUrl ? (
        <img src={resolvePublicAssetUrl(imageUrl)} alt={label} className="h-12 max-w-[140px] object-contain" />
      ) : (
        <AppIcon icon={UploadOutlineIcon} size={28} className="text-primary" />
      )}

      <p className="text-[12px] text-[var(--cab-muted)]">{caption}</p>

      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="rounded-[var(--radius-sm)] border border-neutral-200 bg-white px-3 py-1.5 text-body-3-medium text-primary hover:bg-neutral-50 disabled:opacity-50"
        >
          {uploading ? (
            <UploadingStatus />
          ) : imageUrl ? (
            t('common.changeFile')
          ) : (
            uploadLabel
          )}
        </button>
        {imageUrl && (
          <button
            type="button"
            onClick={() => onImageUrlChange(null)}
            className="rounded-[var(--radius-sm)] px-3 py-1.5 text-body-3-medium text-error-500 hover:bg-[#fef2f2]"
          >
            {removeLabel}
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        id={id}
        type="file"
        accept="image/svg+xml,image/png,image/webp,image/jpeg"
        className="sr-only"
        onChange={(event) => void handleSelect(event)}
      />
      <UploadErrorBanner
        message={upload.errors.image}
        onDismiss={() => upload.dismissError('image')}
      />
    </div>
  )
}

/** Multi-select rendered as a wrapping row of toggleable chips (services, document use). */
export function SetupChipGroup({
  options,
  selected,
  onToggle,
}: {
  options: { value: string; label: string }[]
  selected: string[]
  onToggle: (value: string) => void
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((option) => {
        const isSelected = selected.includes(option.value)
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onToggle(option.value)}
            className={cn(
              'rounded-full border px-4 py-2 text-[13px] font-medium transition-colors',
              isSelected
                ? 'border-primary bg-primary-subtle text-primary'
                : 'border-neutral-200 bg-white text-neutral-600 hover:border-primary/40'
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
