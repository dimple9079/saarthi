import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const okDownload = (filename = 'topic-8.brf') =>
  new Response('BRF BYTES', {
    status: 200,
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  })

async function loadApi(base: string) {
  vi.resetModules()
  vi.stubEnv('VITE_API_BASE', base)
  return import('./api')
}

describe('downloadWithSession URL resolution', () => {
  let fetchMock: ReturnType<typeof vi.fn>
  let origClick: typeof HTMLAnchorElement.prototype.click

  beforeEach(() => {
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    URL.createObjectURL = vi.fn(() => 'blob:test')
    URL.revokeObjectURL = vi.fn()
    origClick = HTMLAnchorElement.prototype.click
    HTMLAnchorElement.prototype.click = () => {}
  })

  afterEach(() => {
    HTMLAnchorElement.prototype.click = origClick
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('uses relative API path directly when VITE_API_BASE is empty', async () => {
    const { downloadWithSession } = await loadApi('')
    fetchMock.mockResolvedValueOnce(okDownload())

    await downloadWithSession('/api/topics/8/braille?format=brf', 'topic-8.brf')

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/topics/8/braille?format=brf',
      expect.objectContaining({
        credentials: 'same-origin',
        headers: expect.objectContaining({ 'X-Requested-With': 'saarthi' }),
      }),
    )
  })

  it('prepends VITE_API_BASE for relative API download paths', async () => {
    const { downloadWithSession } = await loadApi('https://api.example.com')
    fetchMock.mockResolvedValueOnce(okDownload())

    await downloadWithSession('/api/topics/8/braille?format=brf', 'topic-8.brf')

    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.example.com/api/topics/8/braille?format=brf',
      expect.objectContaining({
        credentials: 'same-origin',
        headers: expect.objectContaining({ 'X-Requested-With': 'saarthi' }),
      }),
    )
  })

  it('does not double-prefix already-prefixed URLs from apiUrl() callers', async () => {
    const { apiUrl, downloadWithSession } = await loadApi('https://api.example.com')
    fetchMock.mockResolvedValueOnce(okDownload('diagram.svg'))

    const href = apiUrl('/api/topics/8/tactile/g1?format=svg')
    await downloadWithSession(href, 'g1.svg')

    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.example.com/api/topics/8/tactile/g1?format=svg',
      expect.objectContaining({ credentials: 'same-origin' }),
    )
  })

  it('preserves absolute URLs without prepending VITE_API_BASE', async () => {
    const { downloadWithSession } = await loadApi('https://api.example.com')
    fetchMock.mockResolvedValueOnce(okDownload('external.pdf'))

    await downloadWithSession('https://cdn.example.com/files/external.pdf', 'external.pdf')

    expect(fetchMock).toHaveBeenCalledWith(
      'https://cdn.example.com/files/external.pdf',
      expect.objectContaining({ credentials: 'same-origin' }),
    )
  })
})
