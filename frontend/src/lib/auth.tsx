import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, ApiError, clearMemoryToken } from './api'
import type { User } from './types'
import { clearAllDraftBackups } from './assessmentDraftBackup'

interface AuthState {
  user: User | null
  loading: boolean
  /** True after an explicit sign-out, so the next sign-in starts at the dashboard. */
  signedOut: boolean
  login: (email: string, password: string) => Promise<User>
  register: (displayName: string, email: string, password: string, classLevel: 11 | 12) => Promise<User>
  logout: () => Promise<void>
  logoutAll: () => Promise<void>
  setUser: (u: User) => void
}

const AuthContext = createContext<AuthState | null>(null)
const AUTH_CHANNEL = 'saarthi-auth'

function broadcastAuth(type: 'login' | 'logout') {
  try {
    if (typeof BroadcastChannel === 'undefined') return
    const ch = new BroadcastChannel(AUTH_CHANNEL)
    ch.postMessage({ type })
    ch.close()
  } catch {
    /* BroadcastChannel may be unavailable in restricted contexts. */
  }
}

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

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return
    let ch: BroadcastChannel | null = null
    try {
      ch = new BroadcastChannel(AUTH_CHANNEL)
      ch.onmessage = (event: MessageEvent<{ type?: string }>) => {
        if (event.data?.type === 'logout') {
          clearMemoryToken()
          clearAllDraftBackups()
          setSignedOut(true)
          setUser(null)
        } else if (event.data?.type === 'login') {
          api
            .get<User>('/api/auth/me')
            .then((u) => {
              setUser(u)
              setSignedOut(false)
            })
            .catch(() => { /* Ignore transient cross-tab refresh failures. */ })
        }
      }
    } catch {
      return
    }
    return () => { ch?.close() }
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const u = await api.post<User>('/api/auth/login', { email, password })
    setUser(u)
    setSignedOut(false)
    broadcastAuth('login')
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
    broadcastAuth('login')
    return u
  }, [])

  const logout = useCallback(async () => {
    await api.post('/api/auth/logout')
    clearMemoryToken()
    clearAllDraftBackups()
    setSignedOut(true)
    setUser(null)
    broadcastAuth('logout')
  }, [])

  const logoutAll = useCallback(async () => {
    await api.post('/api/auth/logout-all')
    clearMemoryToken()
    clearAllDraftBackups()
    setSignedOut(true)
    setUser(null)
    broadcastAuth('logout')
  }, [])

  return <AuthContext.Provider value={{ user, loading, signedOut, login, register, logout, logoutAll, setUser }}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth outside AuthProvider')
  return ctx
}
