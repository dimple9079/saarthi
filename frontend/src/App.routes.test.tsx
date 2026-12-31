import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { AnnouncerProvider } from './lib/a11y'
import { parseCommand } from './lib/voice/intents'

let mockUser: { id: number; display_name: string; role: 'student' | 'reviewer'; class_level: number; voice_command_language: 'en'; voice_response_language: 'en'; content_language: 'en'; explanation_language: 'en' } | null = null

vi.mock('./lib/auth', () => ({
  useAuth: () => ({
    user: mockUser,
    loading: false,
    signedOut: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    logoutAll: vi.fn(),
    setUser: vi.fn(),
  }),
}))

vi.mock('./pages/DashboardPage', () => ({ default: () => <div>Dashboard Mock</div> }))
vi.mock('./pages/LoginPage', () => ({ default: () => <div>Login Mock</div> }))

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AnnouncerProvider>
        <App />
      </AnnouncerProvider>
    </MemoryRouter>,
  )
}

describe('App routing & voice demo intent', () => {
  afterEach(() => {
    cleanup()
    mockUser = null
  })

  it('redirects unauthenticated access on protected routes (including /progress and /dashboard) to login, not 404', () => {
    for (const path of [
      '/',
      '/dashboard',
      '/progress',
      '/class/11/physics',
      '/chapters/1',
      '/topics/1',
      '/topics/1/practice',
      '/topics/1/assessment',
      '/topics/1/formats',
      '/settings',
      '/ask',
    ]) {
      renderAt(path)
      expect(screen.getByText('Login Mock')).toBeTruthy()
      expect(screen.queryByText('Page not found')).toBeNull()
      cleanup()
    }
  })

  it('routes authenticated /progress and /dashboard to Dashboard instead of Page not found', () => {
    mockUser = {
      id: 1,
      display_name: 'Student',
      role: 'student',
      class_level: 11,
      voice_command_language: 'en',
      voice_response_language: 'en',
      content_language: 'en',
      explanation_language: 'en',
    }
    for (const path of ['/', '/dashboard', '/progress']) {
      renderAt(path)
      expect(screen.getByText('Dashboard Mock')).toBeTruthy()
      expect(screen.queryByText('Page not found')).toBeNull()
      cleanup()
    }
  })

  it('still renders Page not found for genuinely invalid routes', () => {
    renderAt('/this-route-does-not-exist')
    expect(screen.getByText('Page not found')).toBeTruthy()
  })

  it('recognizes safe voice demo login intents without speaking passwords', () => {
    for (const phrase of [
      'use demo',
      'demo use',
      'demo login',
      'login with demo',
      'demo account',
      'fill demo',
      'demo use karo',
      'demo se login karo',
      'डेमो लॉगिन',
      'डेमो यूज़ करो',
      'डेमो से लॉगिन करो',
    ]) {
      expect(parseCommand(phrase)).toEqual({ type: 'use_demo' })
    }
  })
})
