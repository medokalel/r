import { API_BASE_URL } from '@/lib/api/config'

/** Marks what this tab saves, so it does not read its own change again (see lib/live.ts). */
export const TAB_ID = Math.random().toString(36).slice(2)

/** The Super Admin switched this account off. */
export const ACCOUNT_DEACTIVATED = 'ACCOUNT_DEACTIVATED'
/** Fired when the server refuses a CAB request because of its plan or account status. */
export const ACCESS_DENIED_EVENT = 'icasco:access-denied'
/** Fired when the server refuses a team member because the plan's limit is reached. */
export const TEAM_LIMIT_EVENT = 'icasco:team-limit'
export const showTeamLimit = () => window.dispatchEvent(new Event(TEAM_LIMIT_EVENT))

export class ApiError extends Error {
  readonly status: number
  readonly errors?: string[]
  readonly code?: string

  constructor(message: string, status: number, errors?: string[], code?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.errors = errors
    this.code = code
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
  if (response.status === 204) return undefined as T // there is nothing to read
  let body: ApiResponse<T> | null = null

  try {
    body = (await response.json()) as ApiResponse<T>
  } catch {
    // An error page of the proxy keeps its status; an answer that says "fine" and cannot be read is not fine.
    if (response.ok) throw new ApiError('The server sent an answer that could not be read', 502)
  }

  if (!response.ok) {
    const message =
      body && 'message' in body && body.message
        ? body.message
        : response.statusText || 'Request failed'
    const errors = (body && 'errors' in body ? body.errors : undefined) ?? validationLines(body)
    const code = (body as { details?: { code?: string } } | null)?.details?.code
    if (code === 'CAB_ACCESS' || code === ACCOUNT_DEACTIVATED) window.dispatchEvent(new Event(ACCESS_DENIED_EVENT))
    if (code === 'TEAM_LIMIT') showTeamLimit()
    throw new ApiError(message, response.status, errors, code)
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
  if (init.method && init.method !== 'GET') headers.set('X-Tab', TAB_ID)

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
