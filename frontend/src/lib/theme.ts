import { useEffect, useState } from 'react'

export type Theme = 'light' | 'dark'
const KEY = 'saarthi-theme' // a display preference only; no account or session data is stored
// The hosted preview (hash routes) runs in a frame without browser storage, so the choice lasts for the visit only.
const PERSIST = import.meta.env.VITE_ROUTER !== 'hash'

function initial(): Theme {
  if (PERSIST) {
    try {
      const saved = localStorage.getItem(KEY)
      if (saved === 'light' || saved === 'dark') return saved
    } catch { /* storage unavailable */ }
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => (typeof window === 'undefined' ? 'light' : initial()))
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    if (PERSIST) { try { localStorage.setItem(KEY, theme) } catch { /* ignore */ } }
  }, [theme])
  return { theme, toggle: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')) }
}
