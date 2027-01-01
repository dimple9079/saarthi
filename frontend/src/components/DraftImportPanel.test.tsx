import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AnnouncerProvider } from '../lib/a11y'
import { DraftImportPanel } from './DraftImportPanel'

const postMock = vi.fn()

vi.mock('../lib/api', () => ({
  ApiError: class ApiError extends Error {
    status: number
    constructor(status: number, message: string) {
      super(message)
      this.status = status
    }
  },
  api: {
    post: (...args: unknown[]) => postMock(...args),
  },
}))

const VALID_PKG = JSON.stringify({
  subject: 'physics',
  class_level: 11,
  chapter_title: 'Laws of Motion',
  provenance: 'Internal draft awaiting independent teacher review.',
  status: 'draft',
  topics: [{
    slug: 'newtons-laws',
    order: 1,
    title: 'Newtons Laws',
    status: 'draft',
    sources: ['Draft syllabus scope'],
    summary: 'Overview of Newtons three laws of motion.',
    learning_objectives: ['State Newtons three laws.'],
  }],
  questions: [],
})

function renderPanel() {
  return render(
    <AnnouncerProvider>
      <DraftImportPanel />
    </AnnouncerProvider>,
  )
}

describe('DraftImportPanel', () => {
  beforeEach(() => {
    postMock.mockReset()
  })
  afterEach(() => {
    cleanup()
  })

  it('validates and imports a valid draft package showing exact counts and draft status', async () => {
    postMock.mockResolvedValueOnce({
      imported: true,
      chapter_id: 4,
      chapter_title: 'Laws of Motion',
      status: 'draft',
      topics_created: 1,
      topics_skipped: 0,
      questions_created: 0,
      questions_skipped: 0,
    })
    renderPanel()
    const region = screen.getByRole('region', { name: /Import draft chapter package/i })
    fireEvent.change(within(region).getByLabelText(/ChapterDraftPackage JSON/i), { target: { value: VALID_PKG } })
    fireEvent.click(within(region).getByRole('button', { name: /Validate & import as draft/i }))

    await waitFor(() => {
      expect(within(region).getByRole('status')).toHaveTextContent(/Laws of Motion.*status:\s*draft.*1 topic\(s\) created/i)
    })
    expect(postMock).toHaveBeenCalledTimes(1)
    expect(postMock).toHaveBeenCalledWith('/api/review/import-draft', JSON.parse(VALID_PKG))
  })

  it('blocks malformed JSON and self-approved packages before calling the API', async () => {
    renderPanel()
    const region = screen.getByRole('region', { name: /Import draft chapter package/i })
    fireEvent.change(within(region).getByLabelText(/ChapterDraftPackage JSON/i), { target: { value: '{bad json' } })
    fireEvent.click(within(region).getByRole('button', { name: /Validate & import as draft/i }))
    expect(within(region).getByRole('alert')).toHaveTextContent(/could not be parsed/i)
    expect(postMock).not.toHaveBeenCalled()

    const selfApproved = JSON.stringify({ ...JSON.parse(VALID_PKG), status: 'approved' })
    fireEvent.change(within(region).getByLabelText(/ChapterDraftPackage JSON/i), { target: { value: selfApproved } })
    fireEvent.click(within(region).getByRole('button', { name: /Validate & import as draft/i }))
    expect(within(region).getByRole('alert')).toHaveTextContent(/cannot specify status="approved"/i)
    expect(postMock).not.toHaveBeenCalled()
  })

  it('shows explicit error and never shows success when API fails', async () => {
    const { ApiError } = await import('../lib/api')
    postMock.mockRejectedValueOnce(new ApiError(403, 'Reviewer access only.'))
    renderPanel()
    const region = screen.getByRole('region', { name: /Import draft chapter package/i })
    fireEvent.change(within(region).getByLabelText(/ChapterDraftPackage JSON/i), { target: { value: VALID_PKG } })
    fireEvent.click(within(region).getByRole('button', { name: /Validate & import as draft/i }))

    await waitFor(() => {
      expect(within(region).getByRole('alert')).toHaveTextContent(/Reviewer access only/i)
    })
    expect(within(region).queryByRole('status')).not.toBeInTheDocument()
  })
})
