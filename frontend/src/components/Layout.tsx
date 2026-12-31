import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { clearUserOfflineData, syncPendingEvents } from '../lib/offline'
import { useAnnounce } from '../lib/a11y'
import { useTheme } from '../lib/theme'
import { useScrollReveal } from '../lib/reveal'
import { VoiceProvider } from '../lib/voice/VoiceProvider'
import CommandBar from './CommandBar'
import { Close, Logo, MenuIcon, Moon, Sun } from './Icons'

type Item = { to: string; label: string; end?: boolean }

export default function Layout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const announce = useAnnounce()
  const { theme, toggle } = useTheme()
  const menuRef = useRef<HTMLDialogElement>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine))
  useScrollReveal('main', location.pathname)

  useEffect(() => {
    const runSync = async () => {
      if (!user) return
      const res = await syncPendingEvents(user.id, (endpoint, payload) => api.post(endpoint, payload))
      if (res.synced > 0 || res.failed > 0) {
        announce(`Offline sync: ${res.synced} synced, ${res.failed} pending retry.`)
      }
    }
    const goOnline = () => {
      setOnline(true)
      announce('Back online. Live AI Teacher and sync are available again.')
      void runSync()
    }
    const goOffline = () => { setOnline(false); announce('You are offline. Saved lessons remain available, while live AI Teacher requires connectivity.', 'assertive') }
    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)
    if (user && typeof navigator !== 'undefined' && navigator.onLine) void runSync()
    return () => {
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
    }
  }, [announce, user])

  // Close the mobile menu whenever the route changes (a link inside it was followed).
  useEffect(() => { if (menuRef.current?.open) menuRef.current.close() }, [location.pathname])

  async function handleLogout() {
    menuRef.current?.close()
    if (user) clearUserOfflineData(user.id)
    await logout()
    announce('You have signed out.')
    navigate('/login', { replace: true, state: null })
  }

  function toggleTheme() {
    toggle()
    announce(theme === 'dark' ? 'Light theme on.' : 'Dark theme on.')
  }

  const items: Item[] = user
    ? [
        { to: '/', label: 'Dashboard', end: true },
        { to: '/exams', label: 'Mock exams', end: true },
        { to: '/stem', label: 'STEM Lab', end: true },
        { to: '/ask', label: 'AI Teacher', end: true },
        { to: '/settings', label: 'Settings', end: true },
        ...(user.role === 'reviewer' ? [{ to: '/review', label: 'Content review' }] : []),
      ]
    : []

  const themeButton = (
    <button type="button" onClick={toggleTheme} aria-pressed={theme === 'dark'}
      className="btn btn-outline btn-sm !px-3" title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>
      {theme === 'dark' ? <Sun /> : <Moon />}
      <span className="sr-only">Dark theme</span>
    </button>
  )

  return (
    <VoiceProvider>
      <a href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus() }}
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 btn btn-dark">
        Skip to main content
      </a>

      <header className="wrap pt-3 sm:pt-4">
        <div className="atlas-header flex items-center gap-3 px-3 py-2 sm:px-4 !rounded-full">
          <Link to="/" className="flex items-center gap-2 no-underline font-display font-extrabold text-lg tracking-tight shrink-0 rounded-full">
            <Logo />
            <span className="atlas-wordmark">SAART<span className="text-[var(--accent-text)]">HI</span><span className="atlas-kicker">Learning Atlas</span></span>
            <span className="sr-only">, home</span>
          </Link>

          {user && (
            <nav aria-label="Main" className="hidden lg:block mx-auto">
              <ul className="flex items-center gap-7">
                {items.map((i) => (
                  <li key={i.to}><NavLink to={i.to} end={i.end} className="nav-link">{i.label}</NavLink></li>
                ))}
              </ul>
            </nav>
          )}

          <div className="ml-auto lg:ml-0 flex items-center gap-2">
            {user && (
              <p className="hidden xl:block text-sm text-muted mr-1"><span className="sr-only">Signed in as </span>{user.display_name}</p>
            )}
            {themeButton}
            {user && (
              <>
                <button type="button" onClick={handleLogout} className="hidden lg:inline-flex btn btn-dark btn-sm">Sign out</button>
                <button ref={menuButtonRef} type="button" className="lg:hidden btn btn-dark btn-sm" aria-haspopup="dialog"
                  onClick={() => menuRef.current?.showModal()}>
                  <MenuIcon /> Menu
                </button>
              </>
            )}
          </div>
        </div>

        {user && (
          <div className="mt-3">
            <CommandBar />
          </div>
        )}
      </header>

      {user && (
        <dialog ref={menuRef} className="sheet" aria-labelledby="menu-title"
          onClick={(e) => { if (e.target === e.currentTarget) menuRef.current?.close() }}
          onClose={() => menuButtonRef.current?.focus()}>
          <div className="flex flex-col h-full p-5 gap-6">
            <div className="flex items-center justify-between">
              <h2 id="menu-title" className="h2 !mb-0">Menu</h2>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => menuRef.current?.close()}>
                <Close /> Close
              </button>
            </div>
            <p className="text-muted">Signed in as {user.display_name}</p>
            <nav aria-label="Main menu">
              <ul className="flex flex-col gap-2">
                {items.map((i) => (
                  <li key={i.to}>
                    <NavLink to={i.to} end={i.end}
                      className="flex items-center justify-between rounded-2xl border-[1.5px] border-[var(--line)] px-4 py-3 no-underline font-semibold aria-[current=page]:bg-[var(--accent)] aria-[current=page]:text-[var(--accent-ink)]">
                      {i.label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </nav>
            <button type="button" onClick={handleLogout} className="btn btn-dark mt-auto">Sign out</button>
          </div>
        </dialog>
      )}

      <main id="main" tabIndex={-1} className="wrap atlas-main py-8 sm:py-10 outline-none">
        {!online && (
          <div role="status" aria-live="polite" className="notice notice-warn mb-6">
            You are currently offline. Previously saved lessons work locally; live Gemini AI Teacher and server sync require an internet connection.
          </div>
        )}
        <div key={location.pathname} className="page-enter">
          <Outlet />
        </div>
      </main>

      <footer className="wrap pb-8">
        <div className="atlas-footer pt-5 flex flex-wrap items-center justify-between gap-3 text-sm">
          <p>SAARTHI Learning Atlas · approved CBSE science lessons</p>
          <p className="eyebrow !text-[0.68rem]">Class XI–XII · 4 chapters · 11 topics</p>
        </div>
      </footer>
    </VoiceProvider>
  )
}
