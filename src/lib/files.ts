export function formatFileSize(bytes?: number | null): string {
  if (!bytes && bytes !== 0) return ''
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const FILE_NAME_CACHE_KEY = 'icasco_original_filenames_v1'

const GENERATED_SERVER_FILENAME_RE =
  /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:-\d+)?|[0-9a-f]{24,}(?:-\d+)?|\d{12,}-[0-9a-f-]{8,})(\.[a-z0-9]{2,6})?$/i

function basenameOf(input?: string | null): string {
  if (!input) return ''
  const withoutQuery = input.split('?')[0].split('#')[0]
  return withoutQuery.split('/').pop()?.trim() ?? ''
}

function loadFileNameMap(): Record<string, string> {
  if (typeof localStorage === 'undefined') return {}
  try {
    const raw = localStorage.getItem(FILE_NAME_CACHE_KEY)
    const parsed = raw ? JSON.parse(raw) : null
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {}
  } catch {
    return {}
  }
}

export function rememberUploadedFileName(
  serverUrlOrName: string | null | undefined,
  originalName: string | null | undefined,
): void {
  const cleanOriginal = basenameOf(originalName)
  if (!cleanOriginal || GENERATED_SERVER_FILENAME_RE.test(cleanOriginal)) return
  const base = basenameOf(serverUrlOrName)
  if (!base || typeof localStorage === 'undefined') return
  try {
    const map = loadFileNameMap()
    map[base] = cleanOriginal
    if (serverUrlOrName) map[serverUrlOrName] = cleanOriginal
    localStorage.setItem(FILE_NAME_CACHE_KEY, JSON.stringify(map))
  } catch {
    // Ignore storage quota errors
  }
}

export function isGeneratedServerFileName(name?: string | null): boolean {
  const base = basenameOf(name)
  if (!base) return false
  return GENERATED_SERVER_FILENAME_RE.test(base)
}

function cleanFallbackTitle(fallbackTitle?: string): string {
  if (!fallbackTitle) return 'Document'
  const stripped = fallbackTitle
    .replace(/^(upload|attach|select)\s+/i, '')
    .replace(/^(رفع|إرفاق|اختر)\s+/i, '')
    .trim()
  if (!stripped) return 'Document'
  return stripped.charAt(0).toUpperCase() + stripped.slice(1)
}

export function formatUploadedFileName(
  rawName?: string | null,
  rawUrl?: string | null,
  fallbackTitle?: string,
): string {
  const map = loadFileNameMap()
  const urlBase = basenameOf(rawUrl)
  const nameBase = basenameOf(rawName)

  const cached =
    (rawUrl && map[rawUrl]) ||
    (urlBase && map[urlBase]) ||
    (rawName && map[rawName]) ||
    (nameBase && map[nameBase])
  if (cached) return cached

  const candidate = nameBase || urlBase
  if (!candidate) return cleanFallbackTitle(fallbackTitle)

  const match = GENERATED_SERVER_FILENAME_RE.exec(candidate)
  if (match) {
    const ext = match[1] ?? '.pdf'
    return `${cleanFallbackTitle(fallbackTitle)}${ext}`
  }

  return candidate
}
