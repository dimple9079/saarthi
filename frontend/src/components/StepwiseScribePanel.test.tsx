import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AnnouncerProvider } from '../lib/a11y'
import StepwiseScribePanel from './StepwiseScribePanel'

const postMock = vi.fn()
const speakMock = vi.fn((..._args: unknown[]) => true)

vi.mock('../lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/api')>()
  return {
    ...actual,
    api: {
      ...actual.api,
      post: (...args: unknown[]) => postMock(...args),
    },
  }
})

vi.mock('../lib/voice/VoiceProvider', () => ({
  speak: (...args: unknown[]) => speakMock(...args),
}))

describe('StepwiseScribePanel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    cleanup()
  })

  it('reads back steps, submits to /api/stem/check-steps, shifts focus, and displays zero-spoiler nudge', async () => {
    postMock.mockResolvedValue({
      overall_status: 'error_found',
      first_error_step: 2,
      steps_audit: [
        { step_number: 1, raw_text: '2x + 6 = 14', spoken_text: '2 x plus 6 equals 14', status: 'valid', error_type: 'none' },
        { step_number: 2, raw_text: '2x = 20', spoken_text: '2 x equals 20', status: 'error', error_type: 'sign_flip' },
      ],
      socratic_nudge: 'Check step 2. Did the sign change when moving across the equals sign?',
      verified_deterministically: true,
    })

    render(
      <AnnouncerProvider>
        <StepwiseScribePanel />
      </AnnouncerProvider>,
    )

    fireEvent.click(screen.getByRole('button', { name: /Read Back My Steps/i }))
    expect(speakMock).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: /Check My Steps \(Zero-Spoiler\)/i }))
    expect(await screen.findByText(/Verified Deterministically/i)).toBeInTheDocument()
    expect(screen.getByText(/Sign flip detected/i)).toBeInTheDocument()
    expect(screen.getByText(/Did the sign change/i)).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('heading', { name: /Step check result/i })).toHaveFocus())
  })
})
