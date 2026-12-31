import { act, cleanup, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AnnouncerProvider } from '../a11y'
import { api } from '../api'
import { formatAdaptiveReply, useVoice, VoiceProvider } from './VoiceProvider'

vi.mock('../auth', () => ({
  useAuth: () => ({
    user: {
      id: 1,
      voice_command_language: 'en',
      voice_response_language: 'en',
      class_level: 11,
    },
    setUser: vi.fn(),
    logout: vi.fn(),
    logoutAll: vi.fn(),
  }),
}))

let voiceApi: ReturnType<typeof useVoice>

function Harness() {
  voiceApi = useVoice()
  return null
}

function mount() {
  return render(
    <MemoryRouter initialEntries={['/topics/1']}>
      <AnnouncerProvider>
        <VoiceProvider>
          <Harness />
        </VoiceProvider>
      </AnnouncerProvider>
    </MemoryRouter>,
  )
}

describe('VoiceProvider agent orchestration', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('preserves clarification question returned by agent when action is unknown', async () => {
    vi.spyOn(api, 'post').mockResolvedValueOnce({
      action: 'unknown',
      topic_id: null,
      topic_title: null,
      subject: null,
      class_level: null,
      question: null,
      reply: 'Which chapter would you like to revise: Kinematics or Laws of Motion?',
    })

    mount()
    let reply = ''
    await act(async () => {
      reply = await voiceApi.run('mujhe aaj kuch samajhna hai')
    })

    expect(reply).toBe('Which chapter would you like to revise: Kinematics or Laws of Motion?')
  })

  it('prevents duplicate concurrent agent calls for identical rapid utterances', async () => {
    let resolvePost!: (v: unknown) => void
    const postSpy = vi.spyOn(api, 'post').mockImplementationOnce(
      () => new Promise((resolve) => { resolvePost = resolve }),
    )

    mount()
    let p1!: Promise<string>
    let p2!: Promise<string>
    await act(async () => {
      p1 = voiceApi.run('mujhe thoda confuse ho raha hai')
      p2 = voiceApi.run('mujhe thoda confuse ho raha hai')
      resolvePost({
        action: 'unknown',
        topic_id: null,
        topic_title: null,
        subject: null,
        class_level: null,
        question: null,
        reply: 'Tell me which part felt confusing.',
      })
      await Promise.all([p1, p2])
    })

    expect(postSpy).toHaveBeenCalledTimes(1)
  })

  it('falls back to a natural clarification question when the agent is offline', async () => {
    vi.spyOn(api, 'post').mockRejectedValueOnce(new Error('offline'))

    mount()
    let reply = ''
    await act(async () => {
      reply = await voiceApi.run('random unclear murmur')
    })

    expect(reply).toMatch(/not sure what you meant|explain this topic/i)
    expect(reply).not.toMatch(/say help/i)
  })

  it('routes natural educational questions to AI Teacher even when agent classifier is offline', async () => {
    vi.spyOn(api, 'post').mockRejectedValueOnce(new Error('offline'))

    mount()
    let reply = ''
    await act(async () => {
      reply = await voiceApi.run('Ab iska ek example do?')
    })

    expect(reply).toMatch(/AI Teacher/i)
  })

  it('speaks completed chapters, repeated mistakes, and test improvement delta from learning memory', () => {
    const msg = formatAdaptiveReply({
      has_evidence: true,
      completed_chapters: ['Motion in a Straight Line'],
      weak_topics: [{
        topic_id: 2,
        topic_title: 'Acceleration',
        status: 'needs_review',
        recommended_difficulty: 'foundational',
        explanation: 'Below pass mark.',
        improvement_delta_percent: 15,
        repeated_mistake_count: 2,
      }],
      recommendations: [{
        action_type: 'review_topic',
        topic_id: 2,
        topic_title: 'Acceleration',
        recommended_difficulty: 'foundational',
        reason: 'Latest score is below threshold.',
        next_step: 'Practice foundational questions.',
      }],
    }, 'en')

    expect(msg).toContain('Completed chapters: Motion in a Straight Line.')
    expect(msg).toContain('Topics needing review: Acceleration.')
    expect(msg).toContain('repeated mistakes on 2 practice question(s)')
    expect(msg).toContain('+15%')
    expect(msg).toContain('Practice foundational questions.')
  })
})
