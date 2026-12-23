import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { useAnnounce } from '../lib/a11y'
import { VoiceProvider } from '../lib/voice/VoiceProvider'
import CommandBar from './CommandBar'

export default function Layout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const announce = useAnnounce()

  async function handleLogout() {
    await logout()
    announce('You have signed out.')
    navigate('/login', { replace: true, state: null })
  }

  return (
    <VoiceProvider>
      <a href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus() }} className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:bg-white focus:text-brand focus:p-3 focus:font-semibold">
        Skip to main content
      </a>
      <header className="bg-brand text-white">
        <div className="max-w-4xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <Link to="/" className="text-2xl font-bold text-white no-underline">
            SAARTHI<span className="sr-only">, home</span>
          </Link>
          {user && (
            <nav aria-label="Main">
              <ul className="flex flex-wrap items-center gap-4">
                <li>
                  <NavLink to="/" end className="text-white">
                    Dashboard
                  </NavLink>
                </li>
                <li>
                  <NavLink to="/ask" end className="text-white">
                    AI Teacher
                  </NavLink>
                </li>
                <li>
                  <NavLink to="/settings" end className="text-white">
                    Settings
                  </NavLink>
                </li>
                {user.role === 'reviewer' && (
                  <li>
                    <NavLink to="/review" className="text-white">
                      Content review
                    </NavLink>
                  </li>
                )}
                <li>
                  <span className="sr-only">Signed in as </span>
                  <span>{user.display_name}</span>
                </li>
                <li>
                  <button type="button" onClick={handleLogout} className="bg-white text-brand font-semibold px-3 py-1 rounded border-2 border-white">
                    Sign out
                  </button>
                </li>
              </ul>
            </nav>
          )}
        </div>
        {user && (
          <div className="max-w-4xl mx-auto px-4 pb-3">
            <CommandBar />
          </div>
        )}
      </header>
      <main id="main" tabIndex={-1} className="max-w-4xl mx-auto px-4 py-6">
        <Outlet />
      </main>
      <footer className="max-w-4xl mx-auto px-4 py-6 text-muted text-sm border-t border-gray-300">
        <p>SAARTHI prototype. Lessons are aligned to NCERT textbooks and the CBSE syllabus; explanations are original.</p>
      </footer>
    </VoiceProvider>
  )
}
