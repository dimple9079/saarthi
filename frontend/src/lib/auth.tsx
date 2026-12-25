import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, ApiError, clearMemoryToken } from './api'
import type { User } from './types'

interface AuthState {
  user: User | null
  loading: boolean
  /** True after an explicit sign-out, so the next sign-in starts at the dashboard. */
  signedOut: boolean
  login: (email: string, password: string) => Promise<User>
  register: (displayName: string, email: string, password: string, classLevel: 11 | 12) => Promise<User>
  logout: () => Promise<void>
  setUser: (u: User) => void
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [signedOut, setSignedOut] = useState(false)

  useEffect(() => {
    api
      .get<User>('/api/auth/me')
      .then(setUser)
      .catch((e) => {
        if (!(e instanceof ApiError) || e.status !== 401) console.error(e)
      })
      .finally(() => setLoading(false))
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const u = await api.post<User>('/api/auth/login', { email, password })
    setUser(u)
    setSignedOut(false)
    return u
  }, [])

  const register = useCallback(async (displayName: string, email: string, password: string, classLevel: 11 | 12) => {
    const u = await api.post<User>('/api/auth/register', {
      display_name: displayName,
      email,
      password,
      class_level: classLevel,
    })
    setUser(u)
    setSignedOut(false)
    return u
  }, [])

  const logout = useCallback(async () => {
    await api.post('/api/auth/logout')
    clearMemoryToken()
    setSignedOut(true)
    setUser(null)
  }, [])

  return <AuthContext.Provider value={{ user, loading, signedOut, login, register, logout, setUser }}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth outside AuthProvider')
  return ctx
}
