import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AnnouncerProvider } from '../lib/a11y'
import { getSavedSpeechRate } from '../lib/voice/localTts'
import VoiceCompanionBar, { describeLocation } from './VoiceCompanionBar'

vi.mock('../lib/voice/VoiceProvider', () => ({
  useVoice: () => ({ listening: false, voiceState: 'idle' }),
}))

describe('VoiceCompanionBar', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  afterEach(() => {
    cleanup()
  })

  it('persists 1-click TTS speed buttons to saarthi:tts:rate and announces Where am I?', () => {
    render(
      <AnnouncerProvider>
        <MemoryRouter initialEntries={['/stem']}>
          <VoiceCompanionBar />
        </MemoryRouter>
      </AnnouncerProvider>,
    )

    expect(screen.getByText(/Paused — Alt\+Shift\+V/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '1.25x' }))
    expect(getSavedSpeechRate()).toBe(1.25)

    fireEvent.click(screen.getByRole('button', { name: /Where am I\?/i }))
    return waitFor(() => {
      expect(screen.getByTestId('announcer')).toHaveTextContent(/STEM Lab/i)
      expect(describeLocation('/snap-to-stem')).toContain('Snap-to-STEM')
      expect(describeLocation('/topics/1')).toContain('Topic lesson')
    })
  })

  it('shows a non-Chrome SpeechRecognition fallback note when SpeechRecognition is unavailable', () => {
    render(
      <AnnouncerProvider>
        <MemoryRouter initialEntries={['/']}>
          <VoiceCompanionBar />
        </MemoryRouter>
      </AnnouncerProvider>,
    )
    expect(screen.getByRole('note')).toHaveTextContent(/Chrome\/Edge/i)
    expect(screen.getByRole('note')).toHaveTextContent(/Alt\+Shift\+W/i)
  })
})
