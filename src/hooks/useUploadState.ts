import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  acceptedFormatsLabel,
  type FileUploadLimits,
  type FileUploadRejection,
} from '@/lib/fileUpload'

/**
 * Upload bookkeeping shared by every file picker: which slot is in flight, and
 * the message kept under that slot until the next attempt or a dismiss.
 *
 * Errors stay on screen on purpose. A toast that clears after five seconds
 * leaves the picker looking idle after a rejected file, so the user cannot
 * tell whether the upload started.
 */
export interface UploadState<Id extends string> {
  uploadingIds: Id[]
  errors: Partial<Record<Id, string>>
  isUploading: (id: Id) => boolean
  setError: (id: Id, message: string) => void
  dismissError: (id: Id) => void
  /** Marks the slot busy for the length of the task, whatever the outcome. */
  run: (id: Id, task: () => Promise<void>) => Promise<void>
}

export function useUploadState<Id extends string = string>(): UploadState<Id> {
  const [uploadingIds, setUploadingIds] = useState<Id[]>([])
  const [errors, setErrors] = useState<Partial<Record<Id, string>>>({})

  const isUploading = useCallback(
    (id: Id) => uploadingIds.includes(id),
    [uploadingIds]
  )

  const setError = useCallback((id: Id, message: string) => {
    setErrors((prev) => ({ ...prev, [id]: message }))
  }, [])

  const dismissError = useCallback((id: Id) => {
    setErrors((prev) => {
      if (!(id in prev)) return prev
      const next = { ...prev }
      delete next[id]
      return next
    })
  }, [])

  const run = useCallback(async (id: Id, task: () => Promise<void>) => {
    setUploadingIds((prev) => (prev.includes(id) ? prev : [...prev, id]))
    try {
      await task()
    } finally {
      setUploadingIds((prev) => prev.filter((entry) => entry !== id))
    }
  }, [])

  return { uploadingIds, errors, isUploading, setError, dismissError, run }
}

/**
 * The one wording for a file the picker refuses, so every surface names the
 * file and the limit instead of failing silently.
 */
export function useUploadRejectionMessage() {
  const { t } = useTranslation()
  return useCallback(
    (
      rejection: FileUploadRejection,
      file: File,
      limits: FileUploadLimits
    ): string =>
      rejection === 'tooLarge'
        ? t('upload.errors.tooLarge', {
            name: file.name,
            maxSizeMb: limits.maxSizeMb,
          })
        : t('upload.errors.unsupportedType', {
            name: file.name,
            formats: acceptedFormatsLabel(limits),
          }),
    [t]
  )
}
