import { StrictMode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react'
import { MemoryRouter, Navigate, Route, Routes } from 'react-router-dom'
import { api } from './api'
import { AuthProvider, useAuth } from './auth'
import type { User } from './types'

const recoveredUser = {
  id: 17,
  email: 'resume@example.com',
  display_name: 'Resume Student',
  role: 'student',
  class_level: 11,
  content_language: 'en',
  explanation_language: 'en',
  voice_command_language: 'en',
  voice_response_language: 'en',
} as User

function Probe() {
  const { user, loading } = useAuth()
  return (
    <div>
      <span>{loading ? 'loading' : 'ready'}</span>
      <span>{user?.email ?? 'anonymous'}</span>
    </div>
  )
}

function RoutedApp() {
  const { user, loading } = useAuth()
  if (loading) return <div>Loading your account…</div>
  return (
    <Routes>
      <Route path="/login" element={<div>Login page</div>} />
      <Route path="/" element={user ? <div>Dashboard: {user.display_name}</div> : <Navigate to="/login" replace />} />
    </Routes>
  )
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

describe('authentication bootstrap & network recovery', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('rechecks the existing cookie session when connectivity returns after a transient startup failure', async () => {
    const get = vi.spyOn(api, 'get')
      .mockRejectedValueOnce(new TypeError('network unavailable'))
      .mockResolvedValueOnce(recoveredUser)

    render(<AuthProvider><Probe /></AuthProvider>)
    await waitFor(() => expect(screen.getByText('ready')).toBeTruthy())
    expect(screen.getByText('anonymous')).toBeTruthy()
    expect(get).toHaveBeenCalledTimes(1)

    fireEvent(window, new Event('online'))
    await waitFor(() => expect(screen.getByText('resume@example.com')).toBeTruthy())
    expect(get).toHaveBeenCalledTimes(2)
  })

  it('resolves loading and renders login page under React StrictMode when /me and /refresh return 401', async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('/api/auth/me')) return Promise.resolve(json({ detail: 'Not authenticated' }, 401))
      if (url.endsWith('/api/auth/refresh')) return Promise.resolve(json({ detail: 'Please sign in' }, 401))
      return Promise.reject(new Error(`Unexpected fetch: ${url}`))
    })
    vi.stubGlobal('fetch', fetchMock)

    render(
      <StrictMode>
        <MemoryRouter initialEntries={['/']}>
          <AuthProvider><RoutedApp /></AuthProvider>
        </MemoryRouter>
      </StrictMode>,
    )

    await waitFor(() => expect(screen.getByText('Login page')).toBeTruthy())
    expect(fetchMock.mock.calls.filter(([u]) => String(u).endsWith('/api/auth/me'))).toHaveLength(1)
    expect(fetchMock.mock.calls.filter(([u]) => String(u).endsWith('/api/auth/refresh'))).toHaveLength(1)
  })

  it('restores session and renders dashboard when /me returns 401 and /refresh succeeds', async () => {
    let meCalls = 0
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('/api/auth/me')) {
        meCalls += 1
        return meCalls === 1
          ? Promise.resolve(json({ detail: 'Expired' }, 401))
          : Promise.resolve(json(recoveredUser, 200))
      }
      if (url.endsWith('/api/auth/refresh')) {
        return Promise.resolve(json(recoveredUser, 200))
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`))
    })
    vi.stubGlobal('fetch', fetchMock)

    render(
      <StrictMode>
        <MemoryRouter initialEntries={['/']}>
          <AuthProvider><RoutedApp /></AuthProvider>
        </MemoryRouter>
      </StrictMode>,
    )

    await waitFor(() => expect(screen.getByText('Dashboard: Resume Student')).toBeTruthy())
    expect(meCalls).toBe(2)
  })

  it('resolves loading and retries on online when /refresh encounters a network error', async () => {
    let online = false
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('/api/auth/me')) {
        return online
          ? Promise.resolve(json(recoveredUser, 200))
          : Promise.resolve(json({ detail: 'Expired' }, 401))
      }
      if (url.endsWith('/api/auth/refresh')) {
        return Promise.reject(new TypeError('Failed to fetch'))
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`))
    })
    vi.stubGlobal('fetch', fetchMock)

    render(
      <StrictMode>
        <AuthProvider><Probe /></AuthProvider>
      </StrictMode>,
    )

    await waitFor(() => expect(screen.getByText('ready')).toBeTruthy())
    expect(screen.getByText('anonymous')).toBeTruthy()
    expect(errSpy).toHaveBeenCalled()

    online = true
    fireEvent(window, new Event('online'))
    await waitFor(() => expect(screen.getByText('resume@example.com')).toBeTruthy())
  })
})
