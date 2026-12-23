import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DownloadLink } from './DownloadLink'
import { AnnouncerProvider } from '../lib/a11y'
import { api, clearMemoryToken, filenameFromDisposition, hasMemoryToken } from '../lib/api'

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })

describe('filenameFromDisposition', () => {
  it('extracts a safe filename and rejects path tricks', () => {
    expect(filenameFromDisposition('attachment; filename="motion-topic.brf"')).toBe('motion-topic.brf')
    expect(filenameFromDisposition('attachment; filename=graph.svg')).toBe('graph.svg')
    expect(filenameFromDisposition('attachment; filename="../etc/passwd"')).toBeNull()
    expect(filenameFromDisposition(null)).toBeNull()
  })
})

describe('DownloadLink', () => {
  let fetchMock: ReturnType<typeof vi.fn>
  beforeEach(() => {
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    URL.createObjectURL = vi.fn(() => 'blob:test')
    URL.revokeObjectURL = vi.fn()
  })
  afterEach(() => { cleanup(); clearMemoryToken(); vi.unstubAllGlobals() })

  const renderLink = () => render(
    <AnnouncerProvider><DownloadLink href="/api/topics/8/braille?format=brf" filename="topic-8.brf">Download BRF</DownloadLink></AnnouncerProvider>,
  )

  it('is a plain native download link when no preview token exists (cookie auth)', () => {
    renderLink()
    const link = screen.getByRole('link', { name: 'Download BRF' })
    expect(link).toHaveAttribute('href', '/api/topics/8/braille?format=brf')
    expect(link).toHaveAttribute('download')
    const ev = new MouseEvent('click', { bubbles: true, cancelable: true })
    link.dispatchEvent(ev)
    expect(ev.defaultPrevented).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('with an in-memory preview token, fetches with the session header and saves a blob', async () => {
    fetchMock.mockResolvedValueOnce(json({ id: 1, session_token: 'tok123' }))
    await api.post('/api/auth/login', {})
    expect(hasMemoryToken()).toBe(true)
    fetchMock.mockResolvedValueOnce(new Response('BRF BYTES', {
      status: 200, headers: { 'Content-Type': 'application/octet-stream', 'Content-Disposition': 'attachment; filename="matrices.brf"' },
    }))
    const clicked: string[] = []
    const orig = HTMLAnchorElement.prototype.click
    HTMLAnchorElement.prototype.click = function () { clicked.push(this.download) }
    try {
      renderLink()
      fireEvent.click(screen.getByRole('link', { name: 'Download BRF' }))
      await waitFor(() => expect(clicked).toEqual(['matrices.brf']))
    } finally { HTMLAnchorElement.prototype.click = orig }
    const [, init] = fetchMock.mock.calls[1]
    expect(init.headers['X-Saarthi-Session']).toBe('tok123')
    expect(init.headers.Authorization).toBe('Bearer tok123')
    await waitFor(() => expect(screen.getByTestId('announcer')).toHaveTextContent('Download started: matrices.brf'))
    // Never persisted anywhere but memory.
    expect(window.localStorage.length).toBe(0)
    expect(window.sessionStorage.length).toBe(0)
  })

  it('announces a failed download and does not save anything', async () => {
    fetchMock.mockResolvedValueOnce(json({ id: 1, session_token: 'tok123' }))
    await api.post('/api/auth/login', {})
    fetchMock.mockResolvedValueOnce(new Response('{"detail":"Please sign in"}', { status: 401 }))
    renderLink()
    fireEvent.click(screen.getByRole('link', { name: 'Download BRF' }))
    await waitFor(() => expect(document.body).toHaveTextContent('Please sign in again to download this file.'))
    expect(URL.createObjectURL).not.toHaveBeenCalled()
  })

  it('clearMemoryToken (logout) returns links to native behaviour', async () => {
    fetchMock.mockResolvedValueOnce(json({ id: 1, session_token: 'tok123' }))
    await api.post('/api/auth/login', {})
    clearMemoryToken()
    expect(hasMemoryToken()).toBe(false)
  })
})
