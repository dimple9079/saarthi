export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

// Empty for the normal single-service deployment (same origin). The hosted preview build sets
// VITE_API_BASE to a proxy placeholder that the preview host rewrites.
export const API_BASE: string = import.meta.env.VITE_API_BASE ?? ''
export const apiUrl = (path: string) => API_BASE + path

// Hosted preview only: if the server sends X-Session-Token (cookies dropped by the preview proxy), keep it in
// memory (never localStorage) and send it as a bearer token. Normal deployments use the HttpOnly cookie only.
let memoryToken: string | null = null
export const clearMemoryToken = () => { memoryToken = null }
export const hasMemoryToken = () => memoryToken !== null

// Single-flight refresh hook so concurrent 401s rotate the refresh cookie exactly once.
type RefreshOutcome = 'ok' | 'unauthenticated' | 'network_error'
let refreshInFlight: Promise<RefreshOutcome> | null = null
const AUTH_NO_REFRESH = new Set(['/api/auth/login', '/api/auth/register', '/api/auth/refresh', '/api/auth/logout'])

async function tryRefreshSession(): Promise<RefreshOutcome> {
  if (!refreshInFlight) {
    refreshInFlight = fetch(apiUrl('/api/auth/refresh'), {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'X-Requested-With': 'saarthi', ...sessionHeaders() },
    })
      .then((res): RefreshOutcome => {
        const issued = res.headers.get('X-Session-Token')
        if (issued) memoryToken = issued
        return res.ok ? 'ok' : 'unauthenticated'
      })
      .catch((): RefreshOutcome => 'network_error')
      .finally(() => { refreshInFlight = null })
  }
  return refreshInFlight
}

const sessionHeaders = (): Record<string, string> =>
  memoryToken ? { Authorization: `Bearer ${memoryToken}`, 'X-Saarthi-Session': memoryToken } : {}

/** Filename from a Content-Disposition header, or null. Only a plain safe basename is accepted. */
export function filenameFromDisposition(header: string | null): string | null {
  const m = header?.match(/filename="?([^";]+)"?/i)
  const name = m?.[1]?.trim()
  return name && /^[\w.-]+$/.test(name) ? name : null
}

/**
 * Hosted-preview download: a plain <a href download> cannot carry the in-memory session header (and the
 * preview proxy strips cookies), so fetch the file with the header and save it from a Blob. Used only when a
 * preview token exists; normal deployments keep the native link (HttpOnly cookie).
 */
export async function downloadWithSession(path: string, fallbackName: string): Promise<string> {
  const isAbsoluteOrPrefixed = /^(?:[a-z][a-z\d+.-]*:)?\/\//i.test(path) || (API_BASE !== '' && path.startsWith(API_BASE))
  const urlToFetch = isAbsoluteOrPrefixed ? path : apiUrl(path)
  let res: Response
  try {
    res = await fetch(urlToFetch, { credentials: 'same-origin', headers: { 'X-Requested-With': 'saarthi', ...sessionHeaders() } })
  } catch {
    throw new ApiError(0, 'Cannot reach the SAARTHI server. Check your internet connection and try again.')
  }
  if (!res.ok) throw new ApiError(res.status, res.status === 401 ? 'Please sign in again to download this file.' : 'The download failed. Please try again.')
  const name = filenameFromDisposition(res.headers.get('Content-Disposition')) ?? fallbackName
  const type = res.headers.get('Content-Type') ?? 'application/octet-stream'
  const blob = new Blob([await res.arrayBuffer()], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.hidden = true
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return name
}

async function request<T>(method: string, path: string, body?: unknown, retried = false, signal?: AbortSignal): Promise<T> {
  let res: Response
  try {
    res = await fetch(apiUrl(path), {
      method,
      credentials: 'same-origin',
      headers: {
        'X-Requested-With': 'saarthi',
        ...sessionHeaders(),
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      ...(signal ? { signal } : {}),
    })
  } catch {
    throw new ApiError(0, 'Cannot reach the SAARTHI server. Check your internet connection and try again.')
  }
  if (res.status === 401 && !retried && !AUTH_NO_REFRESH.has(path)) {
    const refreshed = await tryRefreshSession()
    if (refreshed === 'ok') return request<T>(method, path, body, true, signal)
    if (refreshed === 'network_error') {
      throw new ApiError(0, 'Cannot reach the SAARTHI server. Check your internet connection and try again.')
    }
  }
  const issued = res.headers.get('X-Session-Token')
  if (issued) memoryToken = issued
  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    let message = 'Something went wrong. Please try again.'
    if (data && typeof data.detail === 'string') message = data.detail
    else if (res.status === 422) message = 'Please check the information you entered.'
    throw new ApiError(res.status, message)
  }
  if (data && typeof data === 'object' && typeof data.session_token === 'string') memoryToken = data.session_token
  return data as T
}

export const api = {
  get: <T,>(path: string) => request<T>('GET', path),
  post: <T,>(path: string, body?: unknown, opts?: { signal?: AbortSignal }) => request<T>('POST', path, body ?? {}, false, opts?.signal),
  patch: <T,>(path: string, body: unknown) => request<T>('PATCH', path, body),
  put: <T,>(path: string, body: unknown) => request<T>('PUT', path, body),
  delete: <T,>(path: string) => request<T>('DELETE', path),
}

export const CLASS_LABEL: Record<number, string> = { 11: 'Class XI', 12: 'Class XII' }

export const AVAILABILITY_LABEL = {
  available: 'Available',
  under_development: 'Under development',
  coming_soon: 'Coming soon',
} as const
