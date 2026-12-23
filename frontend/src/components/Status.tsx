import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import type { ApiError } from '../lib/api'
import { useAnnounce } from '../lib/a11y'

export function Loading({ what }: { what: string }) {
  return (
    <p role="status" aria-live="polite" className="text-muted">
      Loading {what}…
    </p>
  )
}

export function ErrorMessage({ error }: { error: ApiError }) {
  const announce = useAnnounce()
  useEffect(() => announce(error.message, 'assertive'), [error, announce])
  return (
    <div className="border-l-4 border-red-700 bg-red-50 p-4 my-4">
      <h2 className="font-bold text-red-900">Could not load this page</h2>
      <p>{error.message}</p>
      <p className="mt-2">
        <Link to="/">Return to dashboard</Link>
      </p>
    </div>
  )
}

export function Breadcrumbs({ items }: { items: { label: string; to?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-4 text-muted">
      <ol className="flex flex-wrap gap-2">
        {items.map((item, i) => (
          <li key={i} className="flex gap-2">
            {item.to ? <Link to={item.to}>{item.label}</Link> : <span aria-current="page">{item.label}</span>}
            {i < items.length - 1 && <span aria-hidden="true">›</span>}
          </li>
        ))}
      </ol>
    </nav>
  )
}
