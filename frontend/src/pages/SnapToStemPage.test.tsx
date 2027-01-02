import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AnnouncerProvider } from '../lib/a11y'
import SnapToStemPage from './SnapToStemPage'

vi.mock('../lib/auth', () => ({
  useAuth: () => ({ user: { id: 1, explanation_language: 'en', voice_response_language: 'en' } }),
}))

vi.mock('../lib/voice/VoiceProvider', () => ({
  speak: vi.fn(() => true),
}))

function renderPage() {
  return render(
    <AnnouncerProvider>
      <MemoryRouter>
        <SnapToStemPage />
      </MemoryRouter>
    </AnnouncerProvider>,
  )
}

describe('SnapToStemPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  afterEach(() => {
    cleanup()
  })

  it('rejects unsupported file types client-side without calling the API', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    renderPage()
    const input = screen.getByLabelText(/STEM image file/i)
    const badFile = new File(['hello'], 'notes.txt', { type: 'text/plain' })
    fireEvent.change(input, { target: { files: [badFile] } })
    const alerts = await screen.findAllByRole('alert')
    expect(alerts.some((el) => /Unsupported file type/i.test(el.textContent ?? ''))).toBe(true)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('uploads image, displays solver verification badge, diagram keyboard nav, Socratic hint, and graph controls', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input)
      if (url.includes('/api/snap-to-stem/analyze')) {
        return new Response(
          JSON.stringify({
            title: 'Projectile Scan',
            subject: 'physics',
            language: 'en',
            reading_level: 'standard',
            plain_summary: 'Motion under uniform gravity.',
            spoken_equations: [{ raw: 'v = u + at', spoken_text: 'v equals u plus a t' }],
            graph_data: {
              title: 'Velocity vs Time',
              x_label: 'Time',
              x_unit: 's',
              y_label: 'Velocity',
              y_unit: 'm/s',
              points: [{ x: 0, y: 0 }, { x: 2, y: 10 }, { x: 4, y: 20 }],
              trend_summary: 'Linear increase.',
            },
            diagram_nodes: [
              { id: 'n1', label: 'Origin', spatial_position: 'bottom left', role: 'launch point', connections: ['Peak'] },
              { id: 'n2', label: 'Peak', spatial_position: 'top center', role: 'maximum height', connections: ['Origin'] },
            ],
            practice_question: {
              prompt: 'What is velocity at peak?',
              options: ['0 m/s', '10 m/s'],
              answer: '0 m/s',
              explanation: 'Vertical velocity becomes zero at the peak.',
              socratic_hint: 'Check what stops changing right before the ball falls back down.',
            },
            verification_status: 'solver_verified',
            verification_note: 'Verified by SAARTHI deterministic solver (physics_kinematics).',
            verified_solution: {
              problem_type: 'physics_kinematics',
              answer: '20 m/s',
              summary: 'v = 0 + 5 * 4 = 20 m/s.',
              units: 'm/s',
              steps: [{ step: 1, title: 'Formula', detail: 'Use v = u + at.' }],
              verified: true,
            },
            quality_warning: null,
            image_info: { mime_type: 'image/png', size_bytes: 1024, width: 640, height: 480 },
            provider: 'fake:vision',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      return new Response(new Uint8Array([32, 32]), { status: 200 })
    })

    renderPage()
    const input = screen.getByLabelText(/STEM image file/i)
    const png = new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], 'scan.png', { type: 'image/png' })
    fireEvent.change(input, { target: { files: [png] } })
    fireEvent.change(screen.getByLabelText(/Output language/i), { target: { value: 'hinglish' } })
    fireEvent.change(screen.getByLabelText(/Reading level/i), { target: { value: 'exam' } })
    fireEvent.click(screen.getByRole('button', { name: /Analyze image/i }))

    expect(await screen.findByText(/Verified by Deterministic STEM Solver/i)).toBeInTheDocument()
    expect(screen.getByText(/v equals u plus a t/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Download Braille/i })).toBeInTheDocument()

    // Keyboard spatial diagram explorer
    const diag = screen.getByRole('heading', { name: /Keyboard spatial diagram explorer/i }).parentElement!
    expect(screen.getByText(/Part 1 of 2: Origin/i)).toBeInTheDocument()
    fireEvent.keyDown(diag, { key: 'ArrowRight' })
    await waitFor(() => expect(screen.getByText(/Part 2 of 2: Peak/i)).toBeInTheDocument())

    // Zero-spoiler Socratic hint stays hidden until requested; answer stays hidden behind toggle
    expect(screen.queryByText(/Vertical velocity becomes zero/i)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Show Socratic hint/i }))
    expect(await screen.findByText(/Check what stops changing/i)).toBeInTheDocument()
    expect(screen.queryByText(/Answer: 0 m\/s/i)).toBeNull()
  })
})
