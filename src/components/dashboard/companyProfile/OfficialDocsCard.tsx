import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import {
  AppIcon,
  EyeIcon,
  DocumentFileIcon,
  DocumentTextOutlineIcon,
  DownloadIcon,
  TrashIcon,
} from '@/components/icons'
import {
  DocumentUploadField,
  type UploadedDocumentFile,
} from '@/components/dashboard/DocumentUploadField'
import { SectionTitle } from '@/components/dashboard/SectionTitle'
import { formatFileSize, formatUploadedFileName, rememberUploadedFileName } from '@/lib/files'
import { getUserErrorMessage } from '@/lib/errorMessages'
import { ApiError } from '@/lib/api/client'
import { fileUploadRejection } from '@/lib/fileUpload'
import { useUploadRejectionMessage, useUploadState } from '@/hooks/useUploadState'
import { UploadErrorBanner, UploadingStatus } from '@/components/ui/UploadFeedback'
import {
  uploadOrganizationDocument,
  deleteOrganizationDocument,
  type OrgDocument,
  type OrgDocumentType,
} from '@/lib/api/organizationProfileApi'
import {
  DOC_ACCEPT,
  DOC_TYPE_BY_KEY,
  DOC_UPLOAD_LIMITS,
  profileCardClassName,
} from './constants'
import { CardHeader } from './Primitives'
import { useProfileForm } from './ProfileFormContext'

/**
 * Upload and delete one organization document. Upload state is keyed by
 * document type, so the field that is working shows the spinner and its own
 * message while the other fields stay usable.
 */
export function useDocumentActions() {
  const { t } = useTranslation()
  const { refreshDocuments, notify, handleApiError } = useProfileForm()
  const [removing, setRemoving] = useState(false)
  const uploadState = useUploadState<OrgDocumentType>()
  const rejectionMessage = useUploadRejectionMessage()

  const upload = async (documentType: OrgDocumentType, file: File) => {
    // Same limits the API enforces, checked before the request leaves
    const rejection = fileUploadRejection(file, DOC_UPLOAD_LIMITS)
    if (rejection) {
      uploadState.setError(
        documentType,
        rejectionMessage(rejection, file, DOC_UPLOAD_LIMITS)
      )
      return
    }
    uploadState.dismissError(documentType)
    await uploadState.run(documentType, async () => {
      try {
        const created = await uploadOrganizationDocument(documentType, file)
        rememberUploadedFileName(created?.fileUrl || created?.fileName, file.name)
        await refreshDocuments()
        notify({ type: 'success', message: t('companyProfile.messages.documentUploaded') })
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          handleApiError(error)
          return
        }
        uploadState.setError(documentType, getUserErrorMessage(error, t))
      }
    })
  }

  const remove = async (id: string) => {
    setRemoving(true)
    try {
      await deleteOrganizationDocument(id)
      await refreshDocuments()
      notify({ type: 'success', message: t('companyProfile.messages.documentDeleted') })
    } catch (error) {
      handleApiError(error)
    } finally {
      setRemoving(false)
    }
  }

  return {
    upload,
    remove,
    removing,
    isUploading: uploadState.isUploading,
    errors: uploadState.errors,
    dismissError: uploadState.dismissError,
  }
}

function toUploadedFile(doc: OrgDocument, locale: string): UploadedDocumentFile {
  return {
    id: doc.id,
    name: doc.originalName ?? doc.fileName ?? '',
    sizeLabel: formatFileSize(doc.fileSize),
    dateLabel: doc.createdAt ? new Date(doc.createdAt).toLocaleDateString(locale) : undefined,
    url: doc.fileUrl,
  }
}

function openDocumentUrl(file: UploadedDocumentFile) {
  if (file.url) window.open(file.url, '_blank')
}

function DocumentTypeField({ docKey, documents }: { docKey: string; documents: OrgDocument[] }) {
  const { t, i18n } = useTranslation()
  const { upload, remove, removing, isUploading, errors, dismissError } = useDocumentActions()
  const documentType = DOC_TYPE_BY_KEY[docKey]

  // Newest first — the API appends new uploads while keeping history
  const files = [...documents].reverse().map((doc) => toUploadedFile(doc, i18n.language))

  return (
    <DocumentUploadField
      title={t(`companyProfile.officialDocs.docs.${docKey}`)}
      required
      files={files}
      busy={removing}
      uploading={isUploading(documentType)}
      error={errors[documentType]}
      onDismissError={() => dismissError(documentType)}
      accept={DOC_ACCEPT}
      onSelectFile={(file) => upload(documentType, file)}
      onDeleteFile={remove}
      onOpenFile={openDocumentUrl}
    />
  )
}

function OtherDocumentsList({ documents }: { documents: OrgDocument[] }) {
  const { remove } = useDocumentActions()

  if (documents.length === 0) return null

  return (
    <div className="flex flex-col divide-y divide-[#f0f0f0] rounded-[12px] border border-[#ececec] p-3">
      {documents.map((doc) => (
        <div key={doc.id} className="flex items-center justify-between gap-3 p-4 sm:gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-[10px] bg-[#eef0fb] text-primary">
              <AppIcon icon={DocumentFileIcon} size={20} />
            </span>
            <div className="flex min-w-0 flex-col gap-0.5">
              <p dir="auto" className="truncate text-[18px] font-medium leading-[1.6] text-neutral-900">
                {formatUploadedFileName(doc.originalName ?? doc.fileName, doc.fileUrl)}
              </p>
              <span dir="ltr" className="text-[12px] font-light text-[#666]">
                {formatFileSize(doc.fileSize)}
              </span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              aria-label="delete"
              onClick={() => remove(doc.id)}
              className="flex size-9 items-center justify-center rounded-[8px] border border-[#ececec] bg-white text-neutral-600 transition-colors hover:text-error-500"
            >
              <AppIcon icon={TrashIcon} size={16} />
            </button>
            <button
              type="button"
              aria-label="download"
              onClick={() => doc.fileUrl && window.open(doc.fileUrl, '_blank')}
              className="flex size-9 items-center justify-center rounded-[8px] border border-[#ececec] bg-white text-neutral-600 transition-colors hover:text-primary"
            >
              <AppIcon icon={DownloadIcon} size={16} />
            </button>
            <button
              type="button"
              aria-label="preview"
              onClick={() => doc.fileUrl && window.open(doc.fileUrl, '_blank')}
              className="flex size-9 items-center justify-center rounded-[8px] border border-[#ececec] bg-white text-neutral-600 transition-colors hover:text-primary"
            >
              <AppIcon icon={EyeIcon} size={16} />
            </button>
          </div>
        </div>
      ))}
    </div>
  )
}

export function OfficialDocsCard() {
  const { t } = useTranslation()
  const addDocRef = useRef<HTMLInputElement>(null)
  const { documents } = useProfileForm()
  const { upload, isUploading, errors, dismissError } = useDocumentActions()
  const uploadingOther = isUploading('OTHER')

  const documentsOfType = (type: OrgDocumentType) =>
    documents.filter((doc) => doc.documentType === type)

  const onOtherFileSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    await upload('OTHER', file)
  }

  return (
    <div className={profileCardClassName}>
      {/* Required documents — one accordion per type, multiple files supported */}
      <CardHeader title={t('companyProfile.officialDocs.title')} />
      <div className="flex flex-col gap-3 rounded-[12px] border border-dashed border-primary/30 p-3">
        {Object.keys(DOC_TYPE_BY_KEY).map((docKey) => (
          <DocumentTypeField
            key={docKey}
            docKey={docKey}
            documents={documentsOfType(DOC_TYPE_BY_KEY[docKey])}
          />
        ))}
      </div>

      {/* Other documents */}
      <SectionTitle
        title={t('companyProfile.officialDocs.otherDocsTitle')}
        subtitle={t('companyProfile.officialDocs.otherDocsSubtitle')}
      />
      <OtherDocumentsList documents={documentsOfType('OTHER')} />
      <div className="flex flex-col items-center justify-center gap-4 rounded-[12px] border border-dashed border-primary/30 py-10">
        <AppIcon icon={DocumentTextOutlineIcon} size={40} className="text-primary" />
        <p className="text-[18px] font-medium text-neutral-900">
          {t('companyProfile.officialDocs.addDocLabel')}
        </p>
        <Button
          variant="secondary"
          className="h-12 min-w-[160px] rounded-[8px] border-neutral-200"
          onClick={() => addDocRef.current?.click()}
          disabled={uploadingOther}
        >
          {uploadingOther ? (
            <UploadingStatus />
          ) : (
            t('companyProfile.officialDocs.selectFile')
          )}
        </Button>
        <input
          ref={addDocRef}
          type="file"
          className="hidden"
          accept={DOC_ACCEPT}
          onChange={onOtherFileSelected}
        />
        <UploadErrorBanner
          message={errors.OTHER}
          onDismiss={() => dismissError('OTHER')}
          className="w-full max-w-[520px]"
        />
      </div>
    </div>
  )
}
