import { API_BASE_URL } from '@/lib/api/config'

/** Fired when the server refuses a CAB request because of its plan or account status. */
export const ACCESS_DENIED_EVENT = 'icasco:access-denied'

export class ApiError extends Error {
  readonly status: number
  readonly errors?: string[]

  constructor(message: string, status: number, errors?: string[]) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.errors = errors
  }
}

interface ApiSuccessResponse<T> {
  success: true
  data: T
}

interface ApiErrorResponse {
  success: false
  message?: string
  errors?: string[]
}

type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse

/** The validation middleware answers `{ message, validationArr: [[{ message, path }]] }` instead of `errors[]`. */
function validationLines(body: unknown): string[] | undefined {
  const rows = (body as { validationArr?: { message?: string }[][] } | null)?.validationArr
  const lines = Array.isArray(rows) ? rows.flat().map((row) => row?.message).filter((line): line is string => Boolean(line)) : []
  return lines.length ? lines : undefined
}

async function parseResponse<T>(response: Response): Promise<T> {
  let body: ApiResponse<T> | null = null

  try {
    body = (await response.json()) as ApiResponse<T>
  } catch {
    // Non-JSON response
  }

  if (!response.ok) {
    const message =
      body && 'message' in body && body.message
        ? body.message
        : response.statusText || 'Request failed'
    const errors = (body && 'errors' in body ? body.errors : undefined) ?? validationLines(body)
    if ((body as { details?: { code?: string } } | null)?.details?.code === 'CAB_ACCESS') window.dispatchEvent(new Event(ACCESS_DENIED_EVENT))
    throw new ApiError(message, response.status, errors)
  }

  if (body && 'success' in body && body.success === false) {
    throw new ApiError(body.message ?? 'Request failed', response.status, body.errors)
  }

  if (body && 'data' in body) {
    return body.data
  }

  return body as T
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers)

  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
  })

  return parseResponse<T>(response)
}

export async function apiRequestWithAuth<T>(
  path: string,
  token: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers)
  headers.set('Authorization', `Bearer ${token}`)
  return apiRequest<T>(path, { ...init, headers })
}
