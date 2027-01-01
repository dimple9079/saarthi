import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AnnouncerProvider } from '../lib/a11y'
import LearningProfilePanel from './LearningProfilePanel'

const mockGet = vi.fn()
vi.mock('../lib/api', () => ({
  api: {
    get: (url: string) => mockGet(url),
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

const emptyImprovement = {
  topic_id: 1,
  topic_title: 'Motion',
  status: 'insufficient_evidence',
  confidence: 'none',
  min_questions_per_phase: 3,
  baseline: { sample_size: 1, correct: 0, incorrect: 1, accuracy_percent: 0 },
  followup: { sample_size: 0, correct: 0, incorrect: 0, accuracy_percent: null },
  delta_percent: null,
  independent_mastery_proven: false,
  interventions: { hints_used: 0, hint_events: 0, ai_explanations: 0, diagnostic_events: 0, has_hint_assistance: false },
  caveat: 'At least 3 distinct questions in baseline and 3 fresh non-overlapping questions in follow-up are required before comparing.',
  spoken_summary: 'Insufficient evidence on Motion. Baseline has 1 of 3 distinct questions and follow-up has 0 of 3.',
}

function mockProfileAndImprovement(profile: unknown, improvement: unknown = emptyImprovement, remediation: unknown = null) {
  mockGet.mockImplementation((url?: string) => {
    const u = String(url ?? '')
    if (u.includes('/improvement/')) return Promise.resolve(improvement)
    if (u.includes('/remediation')) return remediation ? Promise.resolve(remediation) : Promise.reject(new Error('not found'))
    return Promise.resolve(profile)
  })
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
    mockProfileAndImprovement({
      ...base,
      evidence_state: 'insufficient_evidence',
      confidence: 'none',
      recommended_strategy: 'simple',
      strategy_reason: 'Not enough learning evidence yet.',
    })
    renderPanel(1, '1')
    expect(await screen.findAllByText('Insufficient evidence')).toHaveLength(2)
    expect(screen.getByText('simple')).toBeInTheDocument()
    expect(screen.queryByText(/Baseline score/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/Measured change/i)).not.toBeInTheDocument()
  })

  it('renders developing and demonstrated mastery with real score delta', async () => {
    mockProfileAndImprovement({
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
    mockGet.mockImplementation((url?: string) => {
      const u = String(url ?? '')
      if (u.includes('/improvement/')) return Promise.resolve(emptyImprovement)
      if (u.endsWith('/profile/1')) return new Promise((res) => { resolveOld = res })
      if (u.endsWith('/profile/2')) {
        return Promise.resolve({
          ...base,
          topic_id: 2,
          evidence_state: 'developing',
          confidence: 'medium',
          recommended_strategy: 'detailed',
          strategy_reason: 'Developing understanding.',
        })
      }
      if (u.endsWith('/profile/3')) return Promise.reject(new Error('network'))
      return Promise.resolve(emptyImprovement)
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
    mockProfileAndImprovement({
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
    mockProfileAndImprovement({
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

  it('renders learning improvement comparison with honest caveat when sufficient evidence exists', async () => {
    mockProfileAndImprovement(
      {
        ...base,
        evidence_state: 'developing',
        confidence: 'medium',
        recommended_strategy: 'detailed',
        strategy_reason: 'Developing.',
      },
      {
        ...emptyImprovement,
        status: 'improvement_observed',
        confidence: 'low',
        baseline: { sample_size: 3, correct: 1, incorrect: 2, accuracy_percent: 33.3 },
        followup: { sample_size: 3, correct: 3, incorrect: 0, accuracy_percent: 100 },
        delta_percent: 66.7,
        interventions: { hints_used: 2, hint_events: 2, ai_explanations: 1, diagnostic_events: 1, has_hint_assistance: true },
        caveat: 'Early learning signal based on persisted practice attempts — not proof of mastery. Hints were used on this topic, so performance is not labeled as independent mastery.',
      },
    )
    renderPanel(1, '1')
    expect(await screen.findByText('Improvement observed')).toBeInTheDocument()
    expect(screen.getByText('33%')).toBeInTheDocument()
    expect(screen.getByText('100%')).toBeInTheDocument()
    expect(screen.getByText('+67%')).toBeInTheDocument()
    expect(screen.getByText(/not labeled as independent mastery/i)).toBeInTheDocument()
  })

  it('renders Next remedial step card from /api/progress/topics/{id}/remediation and fires strategy action', async () => {
    const onApplyStrategy = vi.fn()
    mockProfileAndImprovement(
      {
        ...base,
        evidence_state: 'probable_misconception',
        confidence: 'medium',
        recommended_strategy: 'alternative',
        strategy_reason: 'Confirmed misconception.',
      },
      emptyImprovement,
      {
        topic_id: 1,
        topic_title: 'Acceleration',
        action: 'remediate_misconception',
        target_difficulty: 'easy',
        recommended_strategy: 'alternative',
        evidence_state: 'probable_misconception',
        confidence: 'medium',
        hints_used: 1,
        repeated_mistakes: 2,
        active_misconception_category: 'formula_selection_error',
        active_misconception_status: 'confirmed',
        active_misconception_summary: 'Confused F*m with F/m.',
        improvement_status: 'insufficient_evidence',
        delta_percent: null,
        independent_mastery_proven: false,
        reason: 'Active confirmed misconception requires targeted remediation.',
        next_question: {
          question_id: 42,
          qtype: 'numeric',
          kind: 'practice',
          difficulty: 'easy',
          prompt: 'A 20 N force acts on a 4 kg block. Find acceleration.',
          unit: 'm/s²',
          is_fresh_non_overlapping: true,
          route: '/topics/1/practice',
        },
        available_fresh_count: 2,
        route: '/topics/1/ask',
      },
    )
    render(
      <AnnouncerProvider>
        <LearningProfilePanel userId={1} topicId="1" refreshKey={0} onApplyStrategy={onApplyStrategy} />
      </AnnouncerProvider>,
    )
    expect(await screen.findByText('Next remedial step')).toBeInTheDocument()
    expect(screen.getByText('Remediate misconception')).toBeInTheDocument()
    expect(screen.getByText(/A 20 N force acts on a 4 kg block/i)).toBeInTheDocument()
    expect(screen.getByText(/2 fresh approved practice question\(s\) remaining/i)).toBeInTheDocument()
    screen.getByRole('button', { name: /Apply alternative mode/i }).click()
    expect(onApplyStrategy).toHaveBeenCalledWith('alternative')
  })
})
