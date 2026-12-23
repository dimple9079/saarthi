import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import type { ApiError } from '../lib/api'
import { useAnnounce } from '../lib/a11y'

export function Loading({ what }: { what: string }) {
  return (
    <p role="status" aria-live="polite" className="flex items-center gap-3 text-muted py-6">
      <span aria-hidden="true" className="inline-block w-5 h-5 rounded-full border-2 border-[var(--accent)] border-r-transparent animate-spin" />
      Loading {what}…
    </p>
  )
}

export function ErrorMessage({ error }: { error: ApiError }) {
  const announce = useAnnounce()
  useEffect(() => announce(error.message, 'assertive'), [error, announce])
  return (
    <div className="notice notice-bad my-4 pop-in">
      <h2 className="h3">Could not load this page</h2>
      <p>{error.message}</p>
      <p className="mt-2">
        <Link to="/">Return to dashboard</Link>
      </p>
    </div>
  )
}

export function Breadcrumbs({ items }: { items: { label: string; to?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-5 text-sm text-muted">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {items.map((item, i) => (
          <li key={i} className="flex gap-2">
            {item.to ? <Link to={item.to}>{item.label}</Link> : <span aria-current="page" className="font-semibold text-ink">{item.label}</span>}
            {i < items.length - 1 && <span aria-hidden="true" className="text-[var(--accent-text)]">/</span>}
          </li>
        ))}
      </ol>
    </nav>
  )
}
