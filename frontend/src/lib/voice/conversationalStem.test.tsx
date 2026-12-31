import { act, render, screen } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AnnouncerProvider } from '../a11y'
import { api } from '../api'
import { VoiceProvider, useVoice } from './VoiceProvider'

vi.mock('../auth', () => ({
  useAuth: () => ({
    user: {
      id: 7,
      email: 'stem@saarthi.app',
      display_name: 'STEM Student',
      role: 'student',
      class_level: 12,
      content_language: 'en',
      explanation_language: 'en',
      voice_command_language: 'en',
      voice_response_language: 'en',
    },
    setUser: vi.fn(),
    logout: vi.fn(),
    logoutAll: vi.fn(),
  }),
}))

let voiceApi: ReturnType<typeof useVoice>

function Harness() {
  voiceApi = useVoice()
  const loc = useLocation()
  return <span data-testid="path">{loc.pathname}</span>
}

function renderHarness() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <AnnouncerProvider>
        <VoiceProvider><Harness /></VoiceProvider>
      </AnnouncerProvider>
    </MemoryRouter>,
  )
}

describe('Conversational STEM execution inside VoiceProvider', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('calls POST /api/stem/solve in-conversation without navigating away and supports step follow-ups', async () => {
    const postSpy = vi.spyOn(api, 'post').mockImplementation(async (url) => {
      if (url === '/api/agent/command') {
        return {
          action: 'stem_solve',
          topic_id: null,
          topic_title: null,
          subject: 'chemistry',
          class_level: null,
          question: null,
          reply: 'Balancing that equation.',
          stem_params: { problem_type: 'chemistry_balance', equation: 'Fe + O2 -> Fe2O3' },
        }
      }
      if (url === '/api/stem/solve') {
        return {
          subject: 'chemistry',
          problem_type: 'equation_balancing',
          answer: '4Fe + 3O2 -> 2Fe2O3',
          unit: null,
          spoken_summary: 'Balanced equation: 4Fe + 3O2 yields 2Fe2O3.',
          steps: [
            { index: 1, label: 'Identify species', expression: 'Fe, O2 -> Fe2O3', explanation: 'Elements: Fe, O.' },
            { index: 2, label: 'Solve stoichiometry', expression: '4Fe + 3O2 -> 2Fe2O3', explanation: 'Smallest positive integers.' },
          ],
          data: {},
          warnings: [],
          verified: true,
          source: 'deterministic_solver',
        }
      }
      return {}
    })

    renderHarness()
    let r1 = ''
    await act(async () => { r1 = await voiceApi.run('please solve the iron oxygen chemical balancing reaction') })
    expect(screen.getByTestId('path').textContent).toBe('/')
    expect(r1).toContain('4Fe + 3O2 yields 2Fe2O3')
    expect(postSpy).toHaveBeenCalledWith('/api/stem/solve', {
      problem_type: 'chemistry_balance',
      equation: 'Fe + O2 -> Fe2O3',
    })

    let r2 = ''
    await act(async () => { r2 = await voiceApi.run('next step') })
    expect(r2).toContain('Step 2 of 2: Solve stoichiometry')

    let r3 = ''
    await act(async () => { r3 = await voiceApi.run('previous step') })
    expect(r3).toContain('Step 1 of 2: Identify species')

    let r4 = ''
    await act(async () => { r4 = await voiceApi.run('explain the second step again') })
    expect(r4).toContain('Step 2 of 2: Solve stoichiometry')
  })
})
