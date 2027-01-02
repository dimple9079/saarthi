import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AnnouncerProvider } from '../lib/a11y'
import AskTeacherPage from './AskTeacherPage'

const postMock = vi.fn()
const getMock = vi.fn()
const speakMock = vi.fn((..._args: unknown[]) => true)

vi.mock('../lib/auth', () => ({
  useAuth: () => ({
    user: { id: 1, email: 's@saarthi.app', display_name: 'Student', class_level: 11, explanation_language: 'hinglish', voice_response_language: 'en' },
    setUser: vi.fn(),
  }),
}))

vi.mock('../lib/voice/VoiceProvider', () => ({
  speak: (...args: unknown[]) => speakMock(...args),
  useVoice: () => ({ tell: vi.fn(), register: () => () => {} }),
  usePageCommands: () => {},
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
      put: vi.fn().mockResolvedValue({}),
      patch: vi.fn().mockResolvedValue({}),
      delete: vi.fn().mockResolvedValue({}),
    },
  }
})

vi.mock('../components/LearningProfilePanel', () => ({
  default: () => <div data-testid="mock-profile" />,
}))

function renderAsk() {
  return render(
    <AnnouncerProvider>
      <MemoryRouter initialEntries={['/topics/1/ask']}>
        <Routes>
          <Route path="/topics/:topicId/ask" element={<AskTeacherPage />} />
        </Routes>
      </MemoryRouter>
    </AnnouncerProvider>,
  )
}

describe('AskTeacherPage neuro-symbolic Socratic hint integration', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sessionStorage.clear()
    getMock.mockImplementation(async (path: string) => {
      if (path.includes('/practice')) return { topic_id: 1, topic_title: 'Inclined planes', chapter_title: 'Laws of Motion', questions: [] }
      if (path.includes('/status')) return { configured: true }
      if (path.includes('/history')) return { items: [] }
      if (path.includes('/socratic/session/')) return null
      return {}
    })
  })

  afterEach(() => {
    cleanup()
  })

  it('sends student_answer + selected language and shows Verified badge ONLY when genai_verified && spoiler_checked', async () => {
    postMock.mockImplementation(async (path: string, body: Record<string, unknown>) => {
      if (path === '/api/ai-teacher/teach/question') {
        return {
          question_id: 10,
          topic_id: 1,
          qtype: 'numeric',
          prompt: 'Find normal reaction on a 30° incline (g = 10 m/s²).',
          unit: 'N',
          remaining_count: 1,
        }
      }
      if (path === '/api/ai-teacher/socratic/hint') {
        expect(body.student_answer).toBe('50')
        expect(body.language).toBe('hinglish')
        return {
          level: 1,
          hint_label: 'Conceptual nudge',
          hint: 'Tumne sine component nikal diya. Perpendicular normal reaction ke liye kaunsa trig function lagega?',
          stage: 'hinting',
          reveals_answer: false,
          next_hint_level: 2,
          source: 'genai_verified',
          spoiler_checked: true,
        }
      }
      return {}
    })

    renderAsk()
    fireEvent.click(await screen.findByRole('button', { name: /Quiz me interactively/i }))
    const input = await screen.findByLabelText(/Your answer/i)
    fireEvent.change(input, { target: { value: '50' } })
    fireEvent.click(screen.getByRole('button', { name: /Get progressive hint/i }))

    expect(await screen.findByText(/Verified zero-spoiler AI hint/i)).toBeInTheDocument()
    expect(screen.getByText(/Tumne sine component nikal diya/i)).toBeInTheDocument()
  })

  it('does NOT show Verified badge when spoiler_checked is false or when fallback is returned', async () => {
    let hit = 0
    postMock.mockImplementation(async (path: string) => {
      if (path === '/api/ai-teacher/teach/question') {
        return { question_id: 11, topic_id: 1, qtype: 'numeric', prompt: 'Find acceleration.', unit: 'm/s²', remaining_count: 1 }
      }
      if (path === '/api/ai-teacher/socratic/hint') {
        hit += 1
        if (hit === 1) {
          return {
            level: 1,
            hint_label: 'Conceptual nudge',
            hint: 'Unchecked hint.',
            stage: 'hinting',
            reveals_answer: false,
            next_hint_level: 2,
            source: 'genai_verified',
            spoiler_checked: false,
          }
        }
        return {
          level: 2,
          hint_label: 'Relevant principle',
          hint: 'Safe deterministic fallback cue.',
          stage: 'hinting',
          reveals_answer: false,
          next_hint_level: 3,
          source: 'genai_fallback_spoiler_blocked',
          spoiler_checked: true,
        }
      }
      return {}
    })

    renderAsk()
    fireEvent.click(await screen.findByRole('button', { name: /Quiz me interactively/i }))
    fireEvent.click(await screen.findByRole('button', { name: /Get progressive hint/i }))

    await waitFor(() => expect(screen.getByText(/Unchecked hint\./i)).toBeInTheDocument())
    expect(screen.queryByText(/Verified zero-spoiler AI hint/i)).toBeNull()
    expect(screen.getByText(/Deterministic guided hint/i)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Next hint/i }))
    await waitFor(() => expect(screen.getByText(/Safe deterministic fallback cue\./i)).toBeInTheDocument())
    expect(screen.queryByText(/Verified zero-spoiler AI hint/i)).toBeNull()
    expect(screen.getByText(/Deterministic fallback hint \(AI spoiler blocked\)/i)).toBeInTheDocument()
  })

  it('exposes accessible explanation strategy selector and sends analogy/guided/alternative to the API', async () => {
    const sentModes: unknown[] = []
    postMock.mockImplementation(async (path: string, body: Record<string, unknown>) => {
      if (path === '/api/ai-teacher/ask') {
        sentModes.push(body.explanation_mode)
        return {
          outcome: 'answered',
          message: 'Answered from approved lessons.',
          answer: 'Grounded answer.',
          sources: [],
          lesson_passages: [],
          explanation_language: 'hinglish',
          explanation_mode: String(body.explanation_mode),
        }
      }
      return {}
    })

    renderAsk()
    const select = await screen.findByLabelText(/Explanation style/i)
    expect(select).toHaveAttribute('aria-describedby', 'ai-mode-hint')
    expect(screen.getByRole('option', { name: /Analogy/i })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /Guided/i })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /Alternative/i })).toBeInTheDocument()

    const qBox = screen.getByLabelText(/Your question/i)
    for (const mode of ['analogy', 'guided', 'alternative'] as const) {
      fireEvent.change(select, { target: { value: mode } })
      expect(select).toHaveValue(mode)
      fireEvent.change(qBox, { target: { value: `Explain with ${mode}` } })
      fireEvent.click(screen.getByRole('button', { name: /^Ask$/i }))
      await waitFor(() => expect(sentModes).toContain(mode))
    }
    expect(sentModes).toEqual(['analogy', 'guided', 'alternative'])
  })

  it('reads the active interactive Socratic quiz question and options aloud via VoiceProvider speak()', async () => {
    postMock.mockImplementation(async (path: string) => {
      if (path === '/api/ai-teacher/teach/question') {
        return {
          question_id: 42,
          topic_id: 1,
          qtype: 'mcq',
          prompt: 'Which quantity has both magnitude and direction?',
          options: [
            { id: 'a', text: 'Speed' },
            { id: 'b', text: 'Velocity' },
          ],
          unit: null,
          remaining_count: 1,
        }
      }
      return {}
    })

    renderAsk()
    fireEvent.click(await screen.findByRole('button', { name: /Quiz me interactively/i }))
    fireEvent.click(await screen.findByRole('button', { name: /Read Question Aloud/i }))

    expect(speakMock).toHaveBeenCalledWith(
      'Diagnostic question: Which quantity has both magnitude and direction? Options: Option A: Speed. Option B: Velocity.',
      'en',
    )
  })
})
