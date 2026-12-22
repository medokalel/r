/**
 * Tiny global toast store (same idea as react-hot-toast, without a new dependency).
 *
 *   toast.success('Saved')
 *   toast.error(getUserErrorMessage(error, t))
 *   toast.warning('Saved as draft')
 *   toast.info('Link copied')
 *
 * Works from anywhere (components, hooks, plain functions). Render <Toaster /> once at the app root.
 */
/** Fired on window for every error toast, so the page can scroll to and redden the field it is about (see ValidationFocus). */
export const TOAST_ERROR_EVENT = 'icasco:error-toast'

export type ToastType = 'success' | 'warning' | 'error' | 'info'

/** A quick link rendered under the message, e.g. "Go to field". */
export interface ToastAction {
  label: string
  onClick: () => void
}

/** An individual missing/invalid field chip rendered inside a validation summary. */
export interface ToastFieldItem {
  id?: string
  label: string
  onClick?: () => void
}

export interface ToastOptions {
  action?: ToastAction
  fields?: ToastFieldItem[]
  /** Keep visible until dismissed manually or via field/action click. */
  persistent?: boolean
}

export interface ToastItem {
  id: number
  type: ToastType
  message: string
  /** 0 means persistent (no auto-dismiss timer). */
  duration: number
  action?: ToastAction
  fields?: ToastFieldItem[]
}

const TOAST_MS = 5000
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

  const hasValidationFields = (options?.fields?.length ?? 0) > 0
  const isPersistent = options?.persistent ?? hasValidationFields
  const duration = isPersistent ? 0 : TOAST_MS

  if (type === 'error' && typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(TOAST_ERROR_EVENT, { detail: text }))

  const id = nextId++
  items = [
    ...items,
    { id, type, message: text, duration, action: options?.action, fields: options?.fields },
  ].slice(-MAX_VISIBLE)
  emit()

  if (duration > 0) {
    timers.set(id, setTimeout(() => dismiss(id), duration))
  }
}

export const toast = {
  success: (message: string, options?: ToastOptions) => push('success', message, options),
  warning: (message: string, options?: ToastOptions) => push('warning', message, options),
  error: (message: string, options?: ToastOptions) => push('error', message, options),
  info: (message: string, options?: ToastOptions) => push('info', message, options),
  dismiss,
}
