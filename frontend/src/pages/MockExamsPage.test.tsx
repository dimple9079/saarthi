import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AnnouncerProvider } from '../lib/a11y'
import MockExamsPage, { formatExamQuestionSpeech } from './MockExamsPage'

const getMock = vi.fn()
const postMock = vi.fn()
const speakMock = vi.fn((..._args: unknown[]) => true)
const tellMock = vi.fn((..._args: unknown[]) => true)
let capturedHandlers: Record<string, (arg?: string) => string | void> = {}

vi.mock('../lib/auth', () => ({
  useAuth: () => ({
    user: { id: 1, email: 's@saarthi.app', display_name: 'Student', class_level: 11, voice_response_language: 'en' },
  }),
}))

vi.mock('../lib/voice/VoiceProvider', () => ({
  speak: (...args: unknown[]) => speakMock(...args),
  useVoice: () => ({ tell: (...args: unknown[]) => tellMock(...args), sessionActive: () => true }),
  usePageCommands: (handlers: Record<string, (arg?: string) => string | void>) => {
    capturedHandlers = handlers
  },
  useVoiceContext: () => {},
}))

vi.mock('../lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/api')>()
  return {
    ...actual,
    api: {
      ...actual.api,
      get: (...args: unknown[]) => getMock(...args),
      post: (...args: unknown[]) => postMock(...args),
    },
  }
})

describe('MockExamsPage spoken question reading', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    capturedHandlers = {}
    getMock.mockImplementation(async (path: string) => {
      if (path === '/api/exams/readiness') {
        return {
          status: 'insufficient_evidence',
          readiness_percent: null,
          confidence: 'low',
          assessment_attempts: 0,
          mock_exams_submitted: 0,
          practice_attempts: 0,
          limitations: [],
          disclaimer: 'Advisory estimate.',
        }
      }
      if (path === '/api/exams') return []
      return {}
    })
  })

  afterEach(() => {
    cleanup()
  })

  it('auto-reads question 1 when exam starts, speaks on Read Question Aloud, and handles repeat/next_question', async () => {
    const q1 = {
      id: 101,
      order: 1,
      qtype: 'mcq' as const,
      prompt: 'SI unit of force is?',
      options: [
        { id: 'a', text: 'Joule' },
        { id: 'b', text: 'Newton' },
      ],
      unit: null,
    }
    const q2 = {
      id: 102,
      order: 2,
      qtype: 'numeric' as const,
      prompt: 'Find acceleration when F = 10 N and m = 2 kg.',
      options: null,
      unit: 'm/s²',
    }
    postMock.mockResolvedValue({
      id: 55,
      title: 'Physics Mock Exam',
      subject_slug: 'physics',
      class_level: 11,
      duration_minutes: 15,
      total_marks: 2,
      status: 'in_progress',
      answers: {},
      score: null,
      passed: null,
      results: null,
      remaining_seconds: 900,
      questions: [q1, q2],
    })

    expect(formatExamQuestionSpeech(q1)).toBe(
      'Question 1: SI unit of force is? Options: Option A: Joule. Option B: Newton.',
    )

    render(
      <AnnouncerProvider>
        <MemoryRouter initialEntries={['/exams']}>
          <MockExamsPage />
        </MemoryRouter>
      </AnnouncerProvider>,
    )

    fireEvent.click(await screen.findByRole('button', { name: /Create & start mock exam/i }))
    const readBtn = await screen.findByRole('button', { name: /Read question 1 aloud/i })

    expect(tellMock).toHaveBeenCalledWith(
      expect.stringContaining('Question 1: SI unit of force is? Options: Option A: Joule. Option B: Newton.'),
      false,
    )

    fireEvent.click(readBtn)
    expect(speakMock).toHaveBeenCalledWith(
      'Question 1: SI unit of force is? Options: Option A: Joule. Option B: Newton.',
      'en',
    )

    expect(capturedHandlers.repeat?.()).toBe(
      'Question 1: SI unit of force is? Options: Option A: Joule. Option B: Newton.',
    )
    expect(capturedHandlers.next_question?.()).toContain('Question 2: Find acceleration')
  })
})
