/**
 * Downloads a remote asset (including cross-origin API uploads) to the user's device
 * by fetching it as a Blob and triggering an object-URL anchor click.
 */
export async function downloadRemoteFile(url: string, filename: string): Promise<void> {
  try {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const blob = await response.blob()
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
