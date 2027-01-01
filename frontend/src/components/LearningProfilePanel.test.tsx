import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AnnouncerProvider } from '../lib/a11y'
import LearningProfilePanel from './LearningProfilePanel'

const mockGet = vi.fn()
vi.mock('../lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
  },
}))

const base = {
  topic_id: 1,
  misconception_category: 'none',
  hints_used: 0,
  repeated_mistakes: 0,
  practice_attempts: 0,
  practice_correct: 0,
  stem_attempts: 0,
  stem_incorrect: 0,
  stem_solutions_viewed: 0,
  baseline_percent: null,
  latest_percent: null,
  improvement_delta: null,
}

function renderPanel(userId: number | undefined, topicId: string | undefined, refreshKey = 0) {
  return render(
    <AnnouncerProvider>
      <LearningProfilePanel userId={userId} topicId={topicId} refreshKey={refreshKey} />
    </AnnouncerProvider>,
  )
}

describe('LearningProfilePanel', () => {
  beforeEach(() => mockGet.mockReset())
  afterEach(() => cleanup())

  it('renders insufficient evidence without fabricating percentages', async () => {
    mockGet.mockResolvedValue({
      ...base,
      evidence_state: 'insufficient_evidence',
      confidence: 'none',
      recommended_strategy: 'simple',
      strategy_reason: 'Not enough learning evidence yet.',
    })
    renderPanel(1, '1')
    expect(await screen.findByText('Insufficient evidence')).toBeInTheDocument()
    expect(screen.getByText('simple')).toBeInTheDocument()
    expect(screen.queryByText(/Baseline score/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/Measured change/i)).not.toBeInTheDocument()
  })

  it('renders developing and demonstrated mastery with real score delta', async () => {
    mockGet.mockResolvedValue({
      ...base,
      evidence_state: 'demonstrated_mastery',
      confidence: 'high',
      recommended_strategy: 'exam',
      strategy_reason: 'Strong assessment performance.',
      practice_attempts: 4,
      practice_correct: 4,
      baseline_percent: 60,
      latest_percent: 90,
      improvement_delta: 30,
    })
    renderPanel(1, '1')
    expect(await screen.findByText('Demonstrated mastery')).toBeInTheDocument()
    expect(screen.getByText('60%')).toBeInTheDocument()
    expect(screen.getByText('90%')).toBeInTheDocument()
    expect(screen.getByText('+30%')).toBeInTheDocument()
  })

  it('rejects stale responses on topic/account switch and handles errors gracefully', async () => {
    let resolveOld!: (v: unknown) => void
    mockGet.mockImplementationOnce(() => new Promise((res) => { resolveOld = res }))
    mockGet.mockResolvedValueOnce({
      ...base,
      topic_id: 2,
      evidence_state: 'developing',
      confidence: 'medium',
      recommended_strategy: 'detailed',
      strategy_reason: 'Developing understanding.',
    })

    const { rerender } = renderPanel(1, '1')
    rerender(
      <AnnouncerProvider>
        <LearningProfilePanel userId={2} topicId="2" refreshKey={0} />
      </AnnouncerProvider>,
    )
    expect(await screen.findByText('Developing')).toBeInTheDocument()

    // Old account's late response MUST NOT overwrite Student 2!
    await act(async () => {
      resolveOld({
        ...base,
        topic_id: 1,
        evidence_state: 'demonstrated_mastery',
        confidence: 'high',
        recommended_strategy: 'exam',
        strategy_reason: 'Old student.',
      })
      await Promise.resolve()
    })
    expect(screen.getByText('Developing')).toBeInTheDocument()
    expect(screen.queryByText('Demonstrated mastery')).not.toBeInTheDocument()

    // Error state
    mockGet.mockRejectedValueOnce(new Error('network'))
    rerender(
      <AnnouncerProvider>
        <LearningProfilePanel userId={2} topicId="3" refreshKey={0} />
      </AnnouncerProvider>,
    )
    await waitFor(() => expect(screen.getByText(/Could not load your learning profile right now\./i)).toHaveAttribute('role', 'alert'))
  })

  it('renders diagnostic misconception cards, empty state, and fires check/strategy callbacks', async () => {
    const onStartCheck = vi.fn()
    const onApplyStrategy = vi.fn()
    mockGet.mockResolvedValueOnce({
      ...base,
      evidence_state: 'probable_misconception',
      confidence: 'medium',
      recommended_strategy: 'alternative',
      strategy_reason: 'Repeated mistakes detected.',
      diagnoses: [
        {
          topic_id: 1,
          concept: 'Displacement',
          category: 'conceptual_misunderstanding',
          status: 'suspected',
          confidence: 'medium',
          evidence_refs: ['repeated_mistakes=2'],
          reasoning_summary: 'Repeated mistakes suggest a possible conceptual gap.',
          diagnostic_question: 'What does displacement represent?',
          corrective_strategy: 'alternative',
        },
      ],
    })
    render(
      <AnnouncerProvider>
        <LearningProfilePanel
          userId={1}
          topicId="1"
          refreshKey={0}
          onStartCheck={onStartCheck}
          onApplyStrategy={onApplyStrategy}
        />
      </AnnouncerProvider>,
    )
    expect(await screen.findByText('Conceptual misunderstanding')).toBeInTheDocument()
    expect(screen.getByText('Suspected')).toBeInTheDocument()
    screen.getByRole('button', { name: /Check my understanding/i }).click()
    screen.getByRole('button', { name: /Use alternative explanation/i }).click()
    expect(onStartCheck).toHaveBeenCalledTimes(1)
    expect(onStartCheck).toHaveBeenCalledWith('conceptual_misunderstanding')
    expect(onApplyStrategy).toHaveBeenCalledWith('alternative')

    // Empty diagnosis state
    mockGet.mockResolvedValueOnce({
      ...base,
      evidence_state: 'insufficient_evidence',
      confidence: 'none',
      recommended_strategy: 'simple',
      strategy_reason: 'Not enough evidence.',
      diagnoses: [],
    })
    renderPanel(2, '1')
    expect(await screen.findByText(/No suspected misconceptions yet/i)).toBeInTheDocument()
  })
})
