import type { MouseEvent, ReactNode } from 'react'
import { useAnnounce } from '../lib/a11y'
import { ApiError, downloadWithSession, hasMemoryToken } from '../lib/api'
import { Download } from './Icons'

/**
 * A normal download link. In the hosted preview (in-memory session token, no cookies) the click is handled with
 * an authenticated fetch instead, because a plain link cannot send the session header. Markup and text are
 * unchanged, so screen readers announce it as the same link.
 */
export function DownloadLink({ href, filename, children }: { href: string; filename: string; children: ReactNode }) {
  const announce = useAnnounce()
  const onClick = async (e: MouseEvent<HTMLAnchorElement>) => {
    if (!hasMemoryToken()) return // normal deployment: native download with the HttpOnly cookie
    e.preventDefault()
    try {
      const name = await downloadWithSession(href, filename)
      announce(`Download started: ${name}`)
    } catch (err) {
      announce(err instanceof ApiError ? err.message : 'The download failed. Please try again.', 'assertive')
    }
  }
  return (
    <a href={href} download="" onClick={onClick} className="btn btn-outline btn-sm !justify-start text-left">
      <Download className="shrink-0" />
      <span>{children}</span>
    </a>
  )
}
