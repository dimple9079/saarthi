export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: {
        'X-Requested-With': 'saarthi',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError(0, 'Cannot reach the SAARTHI server. Check your internet connection and try again.')
  }
  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    let message = 'Something went wrong. Please try again.'
    if (data && typeof data.detail === 'string') message = data.detail
    else if (res.status === 422) message = 'Please check the information you entered.'
    throw new ApiError(res.status, message)
  }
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
