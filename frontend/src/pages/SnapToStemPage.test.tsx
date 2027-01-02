import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AnnouncerProvider } from '../lib/a11y'
import SnapToStemPage, { assessFrameQuality } from './SnapToStemPage'

vi.mock('../lib/auth', () => ({
  useAuth: () => ({ user: { id: 1, explanation_language: 'en', voice_response_language: 'en' } }),
}))

vi.mock('../lib/voice/VoiceProvider', () => ({
  speak: vi.fn(() => true),
  useVoice: () => ({ sessionActive: () => false }),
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

  it('assesses frame quality accurately for too_dark, blurry, and clear frames', () => {
    const w = 16
    const h = 16
    const dark = new Uint8ClampedArray(w * h * 4)
    for (let i = 0; i < w * h * 4; i += 4) {
      dark[i] = 10; dark[i + 1] = 10; dark[i + 2] = 10; dark[i + 3] = 255
    }
    expect(assessFrameQuality(dark, w, h)).toBe('too_dark')

    const blurry = new Uint8ClampedArray(w * h * 4)
    for (let i = 0; i < w * h * 4; i += 4) {
      blurry[i] = 180; blurry[i + 1] = 180; blurry[i + 2] = 180; blurry[i + 3] = 255
    }
    expect(assessFrameQuality(blurry, w, h)).toBe('blurry')

    const clear = new Uint8ClampedArray(w * h * 4)
    for (let row = 0; row < h; row++) {
      for (let col = 0; col < w; col++) {
        const v = (row + col) % 2 === 0 ? 20 : 235
        const idx = (row * w + col) * 4
        clear[idx] = v; clear[idx + 1] = v; clear[idx + 2] = v; clear[idx + 3] = 255
      }
    }
    expect(assessFrameQuality(clear, w, h)).toBe('clear')
  })

  it('attaches pasted clipboard image on Ctrl+V, announces readiness, and focuses Analyze', async () => {
    renderPage()
    expect(screen.getByText(/press Ctrl\+V to paste/i)).toBeInTheDocument()

    const pasted = new File([new Uint8Array([137, 80, 78, 71])], 'clipboard.png', { type: 'image/png' })
    const pasteEvent = new Event('paste', { bubbles: true, cancelable: true }) as Event & {
      clipboardData: { items: Array<{ kind: string; type: string; getAsFile: () => File }>; files: File[] }
    }
    pasteEvent.clipboardData = {
      items: [{ kind: 'file', type: 'image/png', getAsFile: () => pasted }],
      files: [pasted],
    }
    window.dispatchEvent(pasteEvent)

    await waitFor(() => {
      expect(screen.getByTestId('announcer')).toHaveTextContent(/Image pasted from clipboard\. Ready to analyze\./i)
    })
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Analyze image/i })).toHaveFocus()
    })
  })

  it('handles Guided Camera gracefully when getUserMedia is unavailable or permission is denied', async () => {
    const origMediaDevices = navigator.mediaDevices
    Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true })

    renderPage()
    const camBtn = screen.getByRole('button', { name: /Use Guided Camera/i })
    expect(camBtn).toBeDisabled()
    expect(screen.getByText(/Camera is unavailable on this browser/i)).toBeInTheDocument()
    cleanup()

    Object.defineProperty(navigator, 'mediaDevices', {
      value: { getUserMedia: vi.fn().mockRejectedValue(new Error('Permission denied')) },
      configurable: true,
    })
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /Use Guided Camera/i }))
    expect(await screen.findByText(/Camera permission was denied/i)).toBeInTheDocument()

    Object.defineProperty(navigator, 'mediaDevices', { value: origMediaDevices, configurable: true })
  })
})
