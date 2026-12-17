/**
 * One pre-upload check for every file picker in the app.
 *
 * The API rejects a wrong type or an oversized file with a generic error, and
 * by then the request has already left the browser. Each surface checks the
 * same limits here first, so a rejected file never reaches the network and the
 * message can name the file and the limit instead of "request failed".
 */

/** Why a picked file cannot be uploaded; null means it is within the limits. */
export type FileUploadRejection = 'unsupportedType' | 'tooLarge'

export interface FileUploadLimits {
  /** Limit shown in the message, in whole MB; null when the endpoint declares none. */
  maxSizeMb: number | null
  /** Extensions including the dot, e.g. ['.pdf', '.png']. */
  acceptedExtensions: string[]
  /** MIME types the API accepts. Empty means the extension decides. */
  acceptedMimeTypes: string[]
}

/** Browsers report these for files they cannot type; the extension decides instead. */
const UNTYPED_MIME_TYPES = ['', 'application/octet-stream', 'binary/octet-stream']

export function fileUploadLimits(
  accept: string,
  maxSizeMb: number | null,
  acceptedMimeTypes: string[] = []
): FileUploadLimits {
  return {
    maxSizeMb,
    acceptedExtensions: accept
      .split(',')
      .map((extension) => extension.trim().toLowerCase())
      .filter(Boolean),
    acceptedMimeTypes: acceptedMimeTypes.map((type) => type.toLowerCase()),
  }
}

export function fileUploadMaxBytes(limits: FileUploadLimits): number {
  if (limits.maxSizeMb === null) return Number.POSITIVE_INFINITY
  return Math.round(limits.maxSizeMb * 1024 * 1024)
}

export function fileUploadRejection(
  file: File,
  limits: FileUploadLimits
): FileUploadRejection | null {
  const mimeType = (file.type || '').toLowerCase()
  const fileName = file.name.toLowerCase()
  const dotIndex = fileName.lastIndexOf('.')
  const extension = dotIndex === -1 ? '' : fileName.slice(dotIndex)

  const extensionAccepted = limits.acceptedExtensions.includes(extension)
  const typeAccepted = UNTYPED_MIME_TYPES.includes(mimeType)
    ? extensionAccepted
    : limits.acceptedMimeTypes.length === 0
      ? extensionAccepted
      : limits.acceptedMimeTypes.includes(mimeType) || extensionAccepted

  if (!typeAccepted) return 'unsupportedType'
  if (file.size > fileUploadMaxBytes(limits)) return 'tooLarge'
  return null
}

/**
 * The formats a picker takes, written the way a person reads them:
 * "PDF, JPG, PNG". JPG and JPEG are the same format, so it appears once.
 */
export function acceptedFormatsLabel(limits: FileUploadLimits): string {
  const labels: string[] = []
  for (const extension of limits.acceptedExtensions) {
    const label = extension.replace('.', '').toUpperCase()
    const normalized = label === 'JPEG' ? 'JPG' : label
    if (!labels.includes(normalized)) labels.push(normalized)
  }
  return labels.join(', ')
}
