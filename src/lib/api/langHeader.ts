import i18n from '@/i18n'
import { API_BASE_URL } from '@/lib/api/config'

// Every API call carries the UI language, so the backend sends emails in English or Arabic to match.
const nativeFetch = window.fetch.bind(window)
window.fetch = (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  if (!url.startsWith(API_BASE_URL) && !url.includes('/api/v1')) return nativeFetch(input, init)
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined))
  headers.set('X-Lang', i18n.language?.startsWith('ar') ? 'ar' : 'en')
  return nativeFetch(input, { ...init, headers })
}
