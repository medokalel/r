import { useRef } from 'react'
import { sameOriginUploadUrl } from '@/lib/downloadRemoteFile'
import { useTranslation } from 'react-i18next'
import { AppIcon, DownloadIcon, EyeIcon, TrashIcon } from '@/components/icons'
import { DocumentIcon, type DocumentIconKey } from '@/components/icons/documentIcons'
import {
  DocumentUploadField,
  type UploadedDocumentFile,
} from '@/components/dashboard/DocumentUploadField'
import { DocumentsSectionHeader } from '@/components/dashboard/entityData/DocumentsSectionHeader'
import { useApplicationForm } from '@/components/dashboard/entityData/ApplicationFormContext'
import type { ApplicationDocumentEntry } from '@/components/dashboard/entityData/applicationTypes'
import {
  documentAnswersSlot,
  DOCUMENT_SLOTS,
  slotAppliesToCountry,
  slotAppliesToStandards,
  unstampedOriginalName,
} from '@/lib/documentSlots'
import { fieldBodyTextClassName, fieldTitleClassName } from '@/components/ui'
import { formatFileSize, formatUploadedFileName } from '@/lib/files'
import { cn } from '@/lib/utils'

interface DocumentItem {
  id: string
  titleKey: string
  noteKey?: string
  icon: DocumentIconKey
}

const requiredDocuments: DocumentItem[] = [
  { id: 'documentarySystem', titleKey: 'documentarySystem', icon: 'documentarySystem' },
  { id: 'organizationalStructure', titleKey: 'organizationalStructure', icon: 'organizationalStructure' },
  { id: 'commercialRegistry', titleKey: 'commercialRegistry', icon: 'commercialRegistry' },
  { id: 'vatCertificate', titleKey: 'vatCertificate', icon: 'vatCertificate' },
  { id: 'brandImage', titleKey: 'brandImage', noteKey: 'brandImageNote', icon: 'brandImage' },
  { id: 'nationalAddress', titleKey: 'nationalAddress', icon: 'nationalAddress' },
  // policies and records each standard asks for
  ...DOCUMENT_SLOTS.filter((slot) => slot.standards).map(
    ({ id }): DocumentItem => ({ id, titleKey: id, icon: 'qualityPolicy' }),
  ),
]

export function EntityDataDocumentsStep() {
  const { t, i18n } = useTranslation()
  const {
    form,
    uploadDocument,
    removeDocument,
    uploading,
    uploadingSlots = [],
    documentUploadErrors = {},
    dismissDocumentUploadError,
  } = useApplicationForm()
  const otherInputRef = useRef<HTMLInputElement>(null)

  const docKey = (key: string) => t(`accreditation.entityData.documents.items.${key}`)

  const toUploadedFile = (doc: ApplicationDocumentEntry): UploadedDocumentFile => ({
    id: doc.localId,
    name: unstampedOriginalName(doc.originalName, doc.documentType) || doc.fileName,
    sizeLabel: formatFileSize(doc.fileSize),
    dateLabel: new Date().toLocaleDateString(i18n.language),
    url: doc.fileUrl,
  })

  // A document uploaded once answers every slot that asks for it, so the same file
  // is not requested again on another slot.
  const filesForSlot = (slotId: string) =>
    form.documents.filter((doc) => documentAnswersSlot(doc, slotId)).map(toUploadedFile)

  const otherDocuments = form.documents.filter((doc) => doc.slotId === 'other')
  const otherUploading = uploadingSlots.includes('other')
  const otherError = documentUploadErrors.other

  const onSelectOtherFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) void uploadDocument('other', file)
    event.target.value = ''
  }

  return (
    <div className="flex-1 space-y-5">
      <div className="overflow-hidden rounded-[var(--radius-md)] border border-[#ececec] bg-white py-5">
        <div className="px-5">
          <DocumentsSectionHeader
            title={t('accreditation.entityData.documents.requiredTitle')}
            subtitle={t('accreditation.entityData.documents.requiredSubtitle')}
          />
        </div>

        <div className="mx-5 flex flex-col gap-3 rounded-[var(--radius-md)] border border-dashed border-[#a3b8f5] p-3">
          {requiredDocuments
            .filter(
              (doc) =>
                (slotAppliesToCountry(doc.id, form.country) && slotAppliesToStandards(doc.id, form.selectedStandards)) ||
                filesForSlot(doc.id).length > 0,
            )
            .map((doc) => (
            <DocumentUploadField
              key={doc.id}
              title={docKey(doc.titleKey)}
              note={doc.noteKey ? docKey(doc.noteKey) : undefined}
              files={filesForSlot(doc.id)}
              renderIcon={(uploaded) => (
                <DocumentIcon icon={doc.icon} uploaded={uploaded} className="size-6" />
              )}
              onSelectFile={(file) => void uploadDocument(doc.id, file)}
              onDeleteFile={(fileId) => void removeDocument(fileId)}
              onOpenFile={(file) => file.url && window.open(file.url, '_blank', 'noopener')}
              uploading={uploadingSlots.includes(doc.id)}
              error={documentUploadErrors[doc.id]}
              onDismissError={
                dismissDocumentUploadError
                  ? () => dismissDocumentUploadError(doc.id)
                  : undefined
              }
            />
          ))}
        </div>
      </div>

      <div className="space-y-5 rounded-[var(--radius-md)] border border-[#ececec] bg-white py-5">
        <div className="px-5">
          <DocumentsSectionHeader
            title={t('accreditation.entityData.documents.otherTitle')}
            subtitle={t('accreditation.entityData.documents.otherSubtitle')}
          />
        </div>

        <div className="mx-5 flex flex-col items-center gap-4 rounded-[var(--radius-md)] border border-dashed border-[#7594f0] px-8 py-4">
          <DocumentIcon icon="other" className="size-10" />
          <p className={cn(fieldTitleClassName, 'text-center text-neutral-900')}>
            {t('accreditation.entityData.documents.attachAdditional')}
          </p>
          <button
            type="button"
            onClick={() => otherInputRef.current?.click()}
            disabled={uploading}
            className="flex h-12 min-w-[170px] items-center justify-center gap-2 rounded-[var(--radius-sm)] border border-[#e6e6e6] bg-white px-6 text-[16px] font-semibold text-primary hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {otherUploading && (
              <span
                className="size-4 shrink-0 animate-spin rounded-full border-2 border-primary border-t-transparent"
                aria-hidden
              />
            )}
            {otherUploading
              ? t('accreditation.entityData.documents.uploading')
              : t('accreditation.entityData.documents.selectFile')}
          </button>
          {otherError && (
            <div
              role="alert"
              className="flex w-full items-start justify-between gap-3 rounded-[8px] border border-[#f5c0b8] bg-[#fceae8] px-3 py-2 text-start"
            >
              <p className="text-[14px] leading-[1.6] text-error-500">{otherError}</p>
              <button
                type="button"
                onClick={() => dismissDocumentUploadError?.('other')}
                aria-label={t('common.close')}
                className="shrink-0 text-[16px] leading-none text-error-500 hover:opacity-70"
              >
                <span aria-hidden>×</span>
              </button>
            </div>
          )}
          <input
            ref={otherInputRef}
            type="file"
            className="hidden"
            accept=".pdf,.jpg,.jpeg,.png"
            onChange={onSelectOtherFile}
          />
        </div>

        {otherDocuments.map((doc) => (
          <div
            key={doc.localId}
            className="mx-5 flex min-h-[102px] flex-wrap items-center gap-4 rounded-[12px] border-b border-[#82e3aa] bg-[#f4fcf7] px-8 py-2"
          >
            <span className="flex size-12 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[#eafaf1]">
              <DocumentIcon icon="other" uploaded className="size-6" />
            </span>

            <div className="min-w-0 flex-1">
              <p className={cn(fieldTitleClassName, 'text-neutral-900')}>
                {formatUploadedFileName(doc.originalName || doc.fileName, doc.fileUrl, t('accreditation.entityData.documents.otherTitle'))}
              </p>
              <p className="text-[14px] leading-[1.6] text-neutral-600">
                {formatFileSize(doc.fileSize)}
              </p>
            </div>

            <span className="shrink-0 px-6 py-2.5 text-[16px] font-medium text-[#2ecc70]">
              {t('accreditation.entityData.documents.uploaded')}
            </span>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => doc.fileUrl && window.open(doc.fileUrl, '_blank', 'noopener')}
                className="flex size-[42px] items-center justify-center rounded-[var(--radius-sm)] border border-[#ececec] bg-white hover:bg-neutral-50"
                aria-label={t('accreditation.form.view')}
              >
                <AppIcon icon={EyeIcon} size={20} />
              </button>
              <a
                href={doc.fileUrl ? sameOriginUploadUrl(doc.fileUrl) : undefined}
                download={doc.originalName || doc.fileName}
                target="_blank"
                rel="noopener"
                className="flex size-[42px] items-center justify-center rounded-[var(--radius-sm)] border border-[#ececec] bg-white hover:bg-neutral-50"
                aria-label={t('accreditation.form.download')}
              >
                <AppIcon icon={DownloadIcon} size={20} />
              </a>
              <button
                type="button"
                onClick={() => void removeDocument(doc.localId)}
                className="flex size-[42px] items-center justify-center rounded-[var(--radius-sm)] border border-[#ececec] bg-white hover:bg-neutral-50"
                aria-label={t('accreditation.entityData.documents.delete')}
              >
                <AppIcon icon={TrashIcon} size={20} />
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-[var(--radius-md)] border border-[#ececec] bg-white p-6">
        <div className={cn(fieldBodyTextClassName, 'rounded-[var(--radius-sm)] bg-[rgba(254,249,231,0.25)] p-3')}>
          <ul className="list-disc space-y-1 ps-5 text-[#917508]">
            <li>{t('accreditation.entityData.documents.guideline1')}</li>
            <li>{t('accreditation.entityData.documents.guideline2')}</li>
            <li>{t('accreditation.entityData.documents.guideline3')}</li>
          </ul>
        </div>
      </div>
    </div>
  )
}
