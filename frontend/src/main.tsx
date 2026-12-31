import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, HashRouter } from 'react-router-dom'

// The hosted preview serves a single entry file, so it uses hash routes; normal deployments use real paths.
const Router = import.meta.env.VITE_ROUTER === 'hash' ? HashRouter : BrowserRouter
import '@fontsource-variable/archivo/wdth.css'
import '@fontsource-variable/instrument-sans'
import '@fontsource/instrument-serif/400-italic.css'
import './index.css'
import App from './App'
import { AuthProvider } from './lib/auth'
import { AnnouncerProvider } from './lib/a11y'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Router>
      <AnnouncerProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </AnnouncerProvider>
    </Router>
  </StrictMode>,
)

if (import.meta.env.PROD && typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Service worker registration is progressive; never block app startup.
    })
  })
}
