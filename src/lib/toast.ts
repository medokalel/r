/**
 * Tiny global toast store (same idea as react-hot-toast, without a new dependency).
 *
 *   toast.success('Saved')
 *   toast.error(getUserErrorMessage(error, t))
 *   toast.warning('The domain is not verified yet')
 *   toast.error('Fix this', { action: { label: 'Go to the field', onClick: focusField } })
 *
 * Works from anywhere (components, hooks, plain functions). Render <Toaster /> once at the app root.
 */
/** Fired on window for every error toast, so the page can scroll to and redden the field it is about (see ValidationFocus). */
export const TOAST_ERROR_EVENT = 'icasco:error-toast'

export type ToastType = 'success' | 'warning' | 'error'

/** A quick link rendered under the message, e.g. "Go to the field". */
export interface ToastAction {
  label: string
  onClick: () => void
}

/** An individual missing/invalid field chip rendered inside a validation toast. */
export interface ToastFieldItem {
  label: string
  onClick?: () => void
}

export interface ToastOptions {
  action?: ToastAction
  fields?: ToastFieldItem[]
}

export interface ToastItem {
  id: number
  type: ToastType
  message: string
  /** How long the toast stays, in ms (also drives the progress bar). */
  duration: number
  action?: ToastAction
  fields?: ToastFieldItem[]
}

const SUCCESS_MS = 3500
const ERROR_MS = 6000
// Warnings need to be read, so they stay as long as errors.
const WARNING_MS = ERROR_MS
const EXTRA_MS_PER_LINE = 1500
const MAX_MS = 12000
// A toast with an action link stays a little longer so there is time to click it.
const ACTION_EXTRA_MS = 3000
const MAX_VISIBLE = 4

let items: ToastItem[] = []
let nextId = 1
const timers = new Map<number, ReturnType<typeof setTimeout>>()
const listeners = new Set<() => void>()

function emit() {
  listeners.forEach((listener) => listener())
}

export function subscribeToasts(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getToasts(): ToastItem[] {
  return items
}

function dismiss(id: number) {
  const timer = timers.get(id)
  if (timer) clearTimeout(timer)
  timers.delete(id)
  items = items.filter((item) => item.id !== id)
  emit()
}

function push(type: ToastType, message: string, options?: ToastOptions) {
  const text = message.trim()
  if (!text) return

  // The same message shown again replaces the old one instead of piling up.
  const duplicate = items.find((item) => item.type === type && item.message === text)
  if (duplicate) dismiss(duplicate.id)

  const lines = text.split('\n').length
  const base = type === 'success' ? SUCCESS_MS : type === 'warning' ? WARNING_MS : ERROR_MS
  const fieldCount = options?.fields?.length ?? 0
  const extra =
    (options?.action || fieldCount > 0 ? ACTION_EXTRA_MS : 0) +
    Math.min(fieldCount * 600, 3000)
  const duration = Math.min(base + (lines - 1) * EXTRA_MS_PER_LINE + extra, MAX_MS)

  if (type === 'error' && typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(TOAST_ERROR_EVENT, { detail: text }))

  const id = nextId++
  items = [
    ...items,
    { id, type, message: text, duration, action: options?.action, fields: options?.fields },
  ].slice(-MAX_VISIBLE)
  emit()
  timers.set(id, setTimeout(() => dismiss(id), duration))
}

export const toast = {
  success: (message: string, options?: ToastOptions) => push('success', message, options),
  warning: (message: string, options?: ToastOptions) => push('warning', message, options),
  error: (message: string, options?: ToastOptions) => push('error', message, options),
  dismiss,
}
