import { StrictMode, useEffect } from 'react'
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { VoiceProvider, useVoice } from './VoiceProvider'
import { clearWorkflow, getActiveWorkflow } from './workflow'

let mockAuth: { user: { id: number; voice_command_language: string; voice_response_language: string; class_level: number } | null; loading: boolean } = {
  user: null,
  loading: false,
}

vi.mock('../auth', () => ({
  useAuth: () => mockAuth,
}))

const mockGet = vi.fn()
const mockPut = vi.fn()
const mockDelete = vi.fn()
vi.mock('../api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    post: vi.fn(),
    put: (...args: unknown[]) => mockPut(...args),
    delete: (...args: unknown[]) => mockDelete(...args),
  },
  ApiError: class extends Error {},
}))

let runCommand: ((text: string) => Promise<string>) | null = null
let currentPath = '/'

function Harness() {
  const voice = useVoice()
  const loc = useLocation()
  useEffect(() => {
    runCommand = voice.run
    currentPath = loc.pathname
  }, [voice, loc.pathname])
  return null
}

function renderApp(strict = false) {
  const tree = (
    <MemoryRouter initialEntries={['/']}>
      <VoiceProvider><Harness /></VoiceProvider>
    </MemoryRouter>
  )
  return render(strict ? <StrictMode>{tree}</StrictMode> : tree)
}

describe('VoiceProvider persistent agent context auto-restoration', () => {
  beforeEach(() => {
    clearWorkflow()
    mockGet.mockReset()
    mockPut.mockReset().mockResolvedValue({})
    mockDelete.mockReset().mockResolvedValue({ cleared: true })
    mockAuth = { user: null, loading: false }
    runCommand = null
    currentPath = '/'
  })

  afterEach(() => {
    cleanup()
    clearWorkflow()
  })

  it('does not fetch context when unauthenticated or loading', async () => {
    mockAuth = { user: null, loading: false }
    const { rerender } = renderApp()
    expect(mockGet).not.toHaveBeenCalled()

    mockAuth = { user: { id: 1, voice_command_language: 'en', voice_response_language: 'en', class_level: 11 }, loading: true }
    rerender(
      <MemoryRouter initialEntries={['/']}>
        <VoiceProvider><Harness /></VoiceProvider>
      </MemoryRouter>,
    )
    expect(mockGet).not.toHaveBeenCalled()
  })

  it('fetches once under StrictMode, restores workflow WITHOUT auto-executing, and ignores expired/empty context', async () => {
    mockGet.mockResolvedValue({
      subject: 'physics',
      topic_id: 1,
      pending_plan: ['open_topic', 'open_practice', 'open_assessment'],
      plan_index: 1,
      expired: false,
    })
    mockAuth = { user: { id: 10, voice_command_language: 'en', voice_response_language: 'en', class_level: 11 }, loading: false }
    renderApp(true)

    await waitFor(() => expect(getActiveWorkflow()?.topicId).toBe(1))
    expect(mockGet).toHaveBeenCalledTimes(1)
    expect(mockGet).toHaveBeenCalledWith('/api/agent/context')
    // Must NOT auto-navigate on mount!
    expect(currentPath).toBe('/')
    expect(getActiveWorkflow()?.currentIndex).toBe(1)

    // Natural queries: what were we doing -> continue -> cancel
    let reply = ''
    await act(async () => { reply = await runCommand!('what were we doing?') })
    expect(reply).toMatch(/Step 2 of 3/i)

    await act(async () => { reply = await runCommand!('pause my task') })
    expect(reply).toMatch(/Paused your task at step 2 of 3/i)
    expect(getActiveWorkflow()?.paused).toBe(true)
    expect(mockPut).toHaveBeenCalledWith('/api/agent/context', expect.objectContaining({ topic_id: 1, plan_index: 1 }))

    await act(async () => { reply = await runCommand!('continue my previous task') })
    expect(currentPath).toBe('/topics/1/practice')
    expect(getActiveWorkflow()?.paused).toBe(false)

    await act(async () => { reply = await runCommand!('cancel that task') })
    expect(reply).toMatch(/Stopped the plan/i)
    expect(getActiveWorkflow()).toBeNull()
    expect(mockDelete).toHaveBeenCalledWith('/api/agent/context')
  })

  it('ignores expired and empty context gracefully', async () => {
    mockGet.mockResolvedValue({ expired: true, topic_id: 1, pending_plan: ['open_topic', 'open_practice'] })
    mockAuth = { user: { id: 11, voice_command_language: 'en', voice_response_language: 'en', class_level: 11 }, loading: false }
    const { unmount } = renderApp()
    await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(1))
    expect(getActiveWorkflow()).toBeNull()
    unmount()

    mockGet.mockReset().mockResolvedValue({ expired: false, topic_id: null, pending_plan: [] })
    mockAuth = { user: { id: 12, voice_command_language: 'en', voice_response_language: 'en', class_level: 11 }, loading: false }
    renderApp()
    await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(1))
    expect(getActiveWorkflow()).toBeNull()
  })

  it('prevents account switching leakage and rejects late responses from old account', async () => {
    let resolveOld!: (v: unknown) => void
    const oldPromise = new Promise((res) => { resolveOld = res })

    mockGet.mockImplementationOnce(() => oldPromise)
    mockGet.mockResolvedValueOnce({
      subject: 'chemistry',
      topic_id: 5,
      pending_plan: ['open_topic', 'open_assessment'],
      plan_index: 0,
      expired: false,
    })

    mockAuth = { user: { id: 1, voice_command_language: 'en', voice_response_language: 'en', class_level: 11 }, loading: false }
    const { rerender } = renderApp()
    await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(1))

    // Switch to Student 2 before Student 1's response arrives
    mockAuth = { user: { id: 2, voice_command_language: 'en', voice_response_language: 'en', class_level: 12 }, loading: false }
    rerender(
      <MemoryRouter initialEntries={['/']}>
        <VoiceProvider><Harness /></VoiceProvider>
      </MemoryRouter>,
    )
    await waitFor(() => expect(getActiveWorkflow()?.topicId).toBe(5))

    // Late response from Student 1 resolves — MUST NOT overwrite Student 2's workflow!
    await act(async () => {
      resolveOld({
        subject: 'physics',
        topic_id: 1,
        pending_plan: ['open_topic', 'open_practice'],
        plan_index: 0,
        expired: false,
      })
      await Promise.resolve()
    })
    expect(getActiveWorkflow()?.topicId).toBe(5)
  })
})
