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

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(apiUrl(path), {
      method,
      credentials: 'same-origin',
      headers: {
        'X-Requested-With': 'saarthi',
        ...(memoryToken ? { Authorization: `Bearer ${memoryToken}`, 'X-Saarthi-Session': memoryToken } : {}),
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError(0, 'Cannot reach the SAARTHI server. Check your internet connection and try again.')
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
  post: <T,>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  patch: <T,>(path: string, body: unknown) => request<T>('PATCH', path, body),
}

export const CLASS_LABEL: Record<number, string> = { 11: 'Class XI', 12: 'Class XII' }

export const AVAILABILITY_LABEL = {
  available: 'Available',
  under_development: 'Under development',
  coming_soon: 'Coming soon',
} as const
