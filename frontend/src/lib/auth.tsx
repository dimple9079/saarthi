import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { api, ApiError, clearMemoryToken } from './api'
import type { User } from './types'
import { clearAllDraftBackups } from './assessmentDraftBackup'
import { clearAllLessonPositionBackups } from './lessonPositionBackup'
import { clearAllAssessmentSubmissionKeys } from './assessmentSubmission'
import { clearOfflineGrant, readOfflineGrant, saveOfflineGrant } from './offline'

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
  const hasUserRef = useRef(false)
  const signedOutRef = useRef(false)
  const checkingSessionRef = useRef(false)
  const retrySessionRef = useRef(false)
  const mountedRef = useRef(true)
  hasUserRef.current = Boolean(user)
  signedOutRef.current = signedOut

  useEffect(() => {
    mountedRef.current = true
    const checkSession = async (initial = false) => {
      if (checkingSessionRef.current || signedOutRef.current) return
      if (!initial && !retrySessionRef.current) return
      checkingSessionRef.current = true
      if (!hasUserRef.current) setLoading(true)
      try {
        const current = await api.get<User>('/api/auth/me')
        if (mountedRef.current) {
          retrySessionRef.current = false
          saveOfflineGrant(current)
          setUser(current)
          setSignedOut(false)
        }
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          retrySessionRef.current = false
          clearOfflineGrant()
          if (mountedRef.current && !hasUserRef.current) setUser(null)
        } else {
          // A transport/server failure is not proof that the saved session expired.
          retrySessionRef.current = true
          if (mountedRef.current && !hasUserRef.current && typeof navigator !== 'undefined' && !navigator.onLine) {
            const grant = readOfflineGrant()
            if (grant) {
              setUser({
                id: grant.user_id,
                email: '',
                display_name: grant.display_name,
                role: 'student',
                class_level: grant.class_level,
                content_language: 'en',
                explanation_language: 'en',
                voice_command_language: 'en',
                voice_response_language: 'en',
              })
            }
          }
          if (mountedRef.current) console.error(e)
        }
      } finally {
        checkingSessionRef.current = false
        if (mountedRef.current) setLoading(false)
      }
    }
    const retryWhenOnline = () => { void checkSession() }
    window.addEventListener('online', retryWhenOnline)
    window.addEventListener('focus', retryWhenOnline)
    void checkSession(true)
    return () => {
      mountedRef.current = false
      window.removeEventListener('online', retryWhenOnline)
      window.removeEventListener('focus', retryWhenOnline)
    }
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
          clearAllLessonPositionBackups()
          clearAllAssessmentSubmissionKeys()
          clearOfflineGrant()
          signedOutRef.current = true
          retrySessionRef.current = false
          setSignedOut(true)
          setUser(null)
        } else if (event.data?.type === 'login') {
          api
            .get<User>('/api/auth/me')
            .then((u) => {
              retrySessionRef.current = false
              signedOutRef.current = false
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
    retrySessionRef.current = false
    signedOutRef.current = false
    saveOfflineGrant(u)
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
    retrySessionRef.current = false
    signedOutRef.current = false
    saveOfflineGrant(u)
    setUser(u)
    setSignedOut(false)
    broadcastAuth('login')
    return u
  }, [])

  const logout = useCallback(async () => {
    await api.post('/api/auth/logout')
    clearMemoryToken()
    clearAllDraftBackups()
    clearAllLessonPositionBackups()
    clearAllAssessmentSubmissionKeys()
    clearOfflineGrant()
    signedOutRef.current = true
    retrySessionRef.current = false
    setSignedOut(true)
    setUser(null)
    broadcastAuth('logout')
  }, [])

  const logoutAll = useCallback(async () => {
    await api.post('/api/auth/logout-all')
    clearMemoryToken()
    clearAllDraftBackups()
    clearAllLessonPositionBackups()
    clearAllAssessmentSubmissionKeys()
    clearOfflineGrant()
    signedOutRef.current = true
    retrySessionRef.current = false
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
