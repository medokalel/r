import { API_BASE_URL } from '@/lib/api/config'
import { getAuthToken } from '@/lib/authStorage'

/** A stored file. Uploads are public; anything else is private, and only our own API gets the sign-in. */
export async function fetchFile(url: string): Promise<Blob> {
  const { origin, pathname } = new URL(url, window.location.href)
  const isPrivate = origin === new URL(API_BASE_URL, window.location.href).origin && !pathname.startsWith('/uploads/')
  const response = await fetch(url, isPrivate ? { headers: { Authorization: `Bearer ${getAuthToken()}` } } : undefined)
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return response.blob()
}

/**
 * Stored upload links are absolute to the API host (e.g. http://server:5000/uploads/x.pdf). On an
 * https page that host is cross-origin and blocked as mixed content, so open the same /uploads path
 * on the page's own origin (the web server proxies it) instead.
 */
export function sameOriginUploadUrl(url: string): string {
  try {
    const parsed = new URL(url, window.location.href)
    if (parsed.pathname.startsWith('/uploads/') && parsed.origin !== window.location.origin && window.location.protocol === 'https:') {
      return parsed.pathname + parsed.search
    }
  } catch {
    /* not a URL: use it as given */
  }
  return url
}

/**
 * Downloads a remote asset (including cross-origin API uploads) to the user's device
 * by fetching it as a Blob and triggering an object-URL anchor click.
 */
export async function downloadRemoteFile(rawUrl: string, filename: string): Promise<void> {
  const url = sameOriginUploadUrl(rawUrl)
  try {
    const blob = await fetchFile(url)
    const objectUrl = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = objectUrl
    link.download = filename
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(objectUrl)
  } catch {
    // Fallback if the host rejects CORS fetch: let the browser handle the URL directly.
    window.open(url, '_blank', 'noopener,noreferrer')
  }
}
