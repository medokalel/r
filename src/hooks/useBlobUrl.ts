import { useEffect, useState } from 'react'
import { fetchFile } from '@/lib/downloadRemoteFile'

interface BlobUrlState {
  blobUrl: string | null
  /** The file's media type, once it is loaded. */
  type: string
  loading: boolean
  error: boolean
}

/**
 * Downloads a remote file and exposes it as a local blob: URL.
 *
 * Needed for inline previews (iframe/embed) of files served by the API host,
 * which sends `X-Frame-Options: sameorigin` and therefore refuses to be framed
 * directly. That header only blocks framing — a regular fetch still works, and
 * a blob: URL belongs to the app's own origin so the iframe renders it fine.
 */
export function useBlobUrl(url?: string | null): BlobUrlState {
  const [state, setState] = useState<BlobUrlState>({
    blobUrl: null,
    type: '',
    loading: false,
    error: false,
  })

  useEffect(() => {
    if (!url) {
      setState({ blobUrl: null, type: '', loading: false, error: false })
      return
    }

    let cancelled = false
    let objectUrl: string | null = null
    setState({ blobUrl: null, type: '', loading: true, error: false })

    ;(async () => {
      try {
        const blob = await fetchFile(url)
        if (cancelled) return
        objectUrl = URL.createObjectURL(blob)
        setState({ blobUrl: objectUrl, type: blob.type, loading: false, error: false })
      } catch {
        if (!cancelled) setState({ blobUrl: null, type: '', loading: false, error: true })
      }
    })()

    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [url])

  return state
}
