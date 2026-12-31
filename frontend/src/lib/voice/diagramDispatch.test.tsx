import { act, cleanup, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AnnouncerProvider } from '../a11y'
import { DANIELL_CELL_DIAGRAM } from './diagramData'
import { DiagramExplorer } from './diagramExplorer'
import { useDiagramCommands, useVoice, VoiceProvider } from './VoiceProvider'

vi.mock('../auth', () => ({
  useAuth: () => ({
    user: {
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

function Harness({ explorer }: { explorer: { handleCommand: (raw: string) => string | null } | null }) {
  voiceApi = useVoice()
  useDiagramCommands(explorer)
  return null
}

function mountWith(explorer: { handleCommand: (raw: string) => string | null } | null) {
  return render(
    <MemoryRouter initialEntries={['/topics/1']}>
      <AnnouncerProvider>
        <VoiceProvider>
          <Harness explorer={explorer} />
        </VoiceProvider>
      </AnnouncerProvider>
    </MemoryRouter>,
  )
}

describe('VoiceProvider diagram command dispatch lifecycle', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('dispatches valid diagram commands to the registered explorer', async () => {
    const explorer = new DiagramExplorer(DANIELL_CELL_DIAGRAM)
    mountWith(explorer)

    let r1 = ''
    let r2 = ''
    await act(async () => {
      r1 = await voiceApi.run('diagram kholo')
      r2 = await voiceApi.run('part number 5 explain karo')
    })

    expect(r1).toMatch(/Opened Daniell cell diagram with 7 components/i)
    expect(r2).toMatch(/Part 5 of 7: Salt bridge/i)
  })

  it('keeps global commands unaffected and does not route them to the diagram handler', async () => {
    const spy = { handleCommand: vi.fn(() => 'should not be called') }
    mountWith(spy)

    await act(async () => {
      await voiceApi.run('pause')
      await voiceApi.run('stop')
      await voiceApi.run('dashboard')
    })

    expect(spy.handleCommand).not.toHaveBeenCalled()
  })

  it('unregisters on unmount and produces safe fallback when no explorer is mounted', async () => {
    const spy = { handleCommand: vi.fn(() => 'Opened Daniell cell') }
    const { rerender } = mountWith(spy)

    await act(async () => {
      rerender(
        <MemoryRouter initialEntries={['/topics/1']}>
          <AnnouncerProvider>
            <VoiceProvider>
              <Harness explorer={null} />
            </VoiceProvider>
          </AnnouncerProvider>
        </MemoryRouter>,
      )
    })

    let reply = ''
    await act(async () => {
      reply = await voiceApi.run('diagram kholo')
    })

    expect(spy.handleCommand).not.toHaveBeenCalled()
    expect(reply).not.toMatch(/Opened Daniell cell/i)
  })

  it('dispatches only to the active explorer when switching topics', async () => {
    const first = { handleCommand: vi.fn(() => 'FIRST') }
    const second = { handleCommand: vi.fn(() => 'SECOND') }
    const { rerender } = mountWith(first)

    await act(async () => {
      rerender(
        <MemoryRouter initialEntries={['/topics/2']}>
          <AnnouncerProvider>
            <VoiceProvider>
              <Harness explorer={second} />
            </VoiceProvider>
          </AnnouncerProvider>
        </MemoryRouter>,
      )
    })

    let reply = ''
    await act(async () => {
      reply = await voiceApi.run('diagram kholo')
    })

    expect(first.handleCommand).not.toHaveBeenCalled()
    expect(second.handleCommand).toHaveBeenCalledWith('diagram kholo')
    expect(reply).toBe('SECOND')
  })
})
