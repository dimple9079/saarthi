import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react'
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

describe('authentication network recovery', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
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
})
