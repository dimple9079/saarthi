import { useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import { useAnnounce } from '../lib/a11y'

export interface MisconceptionDiagnosisItem {
  topic_id: number
  concept: string
  category:
    | 'conceptual_misunderstanding'
    | 'formula_selection_error'
    | 'calculation_error'
    | 'prerequisite_gap'
    | 'procedural_error'
    | 'isolated_error'
    | 'unknown'
  status: 'suspected' | 'diagnostic_pending' | 'confirmed' | 'rejected' | 'inconclusive'
  confidence: 'none' | 'low' | 'medium' | 'high'
  evidence_refs: string[]
  reasoning_summary: string
  diagnostic_question: string | null
  corrective_strategy: string
}

export interface UnderstandingProfileData {
  topic_id: number
  evidence_state:
    | 'insufficient_evidence'
    | 'unconfirmed_error'
    | 'probable_misconception'
    | 'demonstrated_difficulty'
    | 'developing'
    | 'demonstrated_mastery'
  confidence: 'none' | 'low' | 'medium' | 'high'
  misconception_category: string
  recommended_strategy: string
  strategy_reason: string
  hints_used: number
  repeated_mistakes: number
  practice_attempts: number
  practice_correct: number
  stem_attempts: number
  stem_incorrect: number
  stem_solutions_viewed: number
  baseline_percent: number | null
  latest_percent: number | null
  improvement_delta: number | null
  diagnoses?: MisconceptionDiagnosisItem[]
}

const CATEGORY_LABEL: Record<MisconceptionDiagnosisItem['category'], string> = {
  conceptual_misunderstanding: 'Conceptual misunderstanding',
  formula_selection_error: 'Formula selection mistake',
  calculation_error: 'Calculation error',
  prerequisite_gap: 'Missing prerequisite',
  procedural_error: 'Procedural mistake',
  isolated_error: 'Isolated error',
  unknown: 'Not enough evidence',
}

const STATUS_LABEL: Record<MisconceptionDiagnosisItem['status'], string> = {
  suspected: 'Suspected',
  diagnostic_pending: 'Diagnostic pending',
  confirmed: 'Confirmed',
  rejected: 'Rejected',
  inconclusive: 'Inconclusive',
}

const STATE_META: Record<UnderstandingProfileData['evidence_state'], { label: string; note: string }> = {
  insufficient_evidence: {
    label: 'Insufficient evidence',
    note: 'SAARTHI needs more answers before assessing understanding.',
  },
  unconfirmed_error: {
    label: 'Unconfirmed error',
    note: 'A mistake occurred, but its cause is not yet established.',
  },
  probable_misconception: {
    label: 'Probable misconception',
    note: 'Evidence suggests a possible conceptual misunderstanding.',
  },
  demonstrated_difficulty: {
    label: 'Demonstrated difficulty',
    note: 'Repeated evidence indicates an area needing practice.',
  },
  developing: {
    label: 'Developing',
    note: 'Learning progress is visible, but mastery is not yet established.',
  },
  demonstrated_mastery: {
    label: 'Demonstrated mastery',
    note: 'Assessment evidence supports strong understanding on this topic.',
  },
}

export interface LearningImprovementData {
  topic_id: number
  topic_title: string | null
  status:
    | 'insufficient_evidence'
    | 'early_positive_signal'
    | 'improvement_observed'
    | 'no_measurable_improvement'
    | 'performance_declined'
  confidence: 'none' | 'low' | 'medium'
  min_questions_per_phase: number
  baseline: { sample_size: number; correct: number; incorrect: number; accuracy_percent: number | null; sources?: string[] }
  followup: { sample_size: number; correct: number; incorrect: number; accuracy_percent: number | null; sources?: string[] }
  reason_code?: string
  difficulty_comparability?: string
  delta_percent: number | null
  independent_mastery_proven: boolean
  interventions: {
    hints_used: number
    hint_events: number
    ai_explanations: number
    diagnostic_events: number
    has_hint_assistance: boolean
  }
  caveat: string
  spoken_summary: string
}

const IMPROVEMENT_LABEL: Record<LearningImprovementData['status'], string> = {
  insufficient_evidence: 'Insufficient evidence',
  early_positive_signal: 'Early positive signal',
  improvement_observed: 'Improvement observed',
  no_measurable_improvement: 'No measurable improvement',
  performance_declined: 'Performance declined',
}

export interface RemediationPlanData {
  topic_id: number
  topic_title: string
  action: 'gather_baseline' | 'remediate_misconception' | 'guided_practice' | 'independent_retest' | 'step_up_challenge'
  target_difficulty: 'easy' | 'medium' | 'hard'
  recommended_strategy: string
  evidence_state: string
  confidence: string
  hints_used: number
  repeated_mistakes: number
  active_misconception_category: string | null
  active_misconception_status: string | null
  active_misconception_summary: string | null
  improvement_status: string
  delta_percent: number | null
  independent_mastery_proven: boolean
  reason: string
  next_question: {
    question_id: number
    qtype: string
    kind: string
    difficulty: string | null
    prompt: string
    unit: string | null
    is_fresh_non_overlapping: boolean
    route: string
  } | null
  available_fresh_count: number
  route: string
}

const REMEDIATION_LABEL: Record<RemediationPlanData['action'], string> = {
  gather_baseline: 'Gather baseline evidence',
  remediate_misconception: 'Remediate misconception',
  guided_practice: 'Guided practice',
  independent_retest: 'Independent retest',
  step_up_challenge: 'Step-up challenge',
}

interface Props {
  userId: number | undefined
  topicId: string | undefined
  refreshKey: number
  onStartCheck?: (category: MisconceptionDiagnosisItem['category']) => void
  onApplyStrategy?: (strategy: string) => void
}

export default function LearningProfilePanel({ userId, topicId, refreshKey, onStartCheck, onApplyStrategy }: Props) {
  const announce = useAnnounce()
  const [profile, setProfile] = useState<UnderstandingProfileData | null>(null)
  const [improvement, setImprovement] = useState<LearningImprovementData | null>(null)
  const [remediation, setRemediation] = useState<RemediationPlanData | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [challengeCat, setChallengeCat] = useState<string | null>(null)
  const [challengeReason, setChallengeReason] = useState('')
  const [localRefresh, setLocalRefresh] = useState(0)
  const reqIdRef = useRef(0)

  useEffect(() => {
    const reqId = ++reqIdRef.current
    // Immediately clear stale profile so another student's or topic's data is never shown.
    setProfile(null)
    setImprovement(null)
    setRemediation(null)
    setError(null)
    if (!userId || !topicId) {
      setLoading(false)
      return
    }
    setLoading(true)
    void api.get<RemediationPlanData>(`/api/progress/topics/${topicId}/remediation`)
      .then((rem) => {
        if (reqId === reqIdRef.current) setRemediation(rem)
      })
      .catch(() => { /* remediation card is optional; profile still renders */ })
    void api.get<LearningImprovementData>(`/api/ai-teacher/improvement/${topicId}`)
      .then((imp) => {
        if (reqId === reqIdRef.current) setImprovement(imp)
      })
      .catch(() => { /* improvement summary is optional; profile still renders */ })
    void api.get<UnderstandingProfileData>(`/api/ai-teacher/profile/${topicId}`)
      .then((res) => {
        if (reqId !== reqIdRef.current) return
        setProfile(res)
        if (refreshKey > 0 || localRefresh > 0) {
          announce(`Learning profile updated: ${STATE_META[res.evidence_state].label}. Recommended strategy: ${res.recommended_strategy}.`)
        }
      })
      .catch(() => {
        if (reqId !== reqIdRef.current) return
        setError('Could not load your learning profile right now.')
      })
      .finally(() => {
        if (reqId === reqIdRef.current) setLoading(false)
      })
  }, [announce, localRefresh, refreshKey, topicId, userId])

  if (!userId || !topicId) return null

  const meta = profile ? STATE_META[profile.evidence_state] : null

  return (
    <section
      role="region"
      aria-labelledby="learning-profile-heading"
      className="atlas-panel p-5 sm:p-6 mt-8 max-w-3xl"
    >
      <h2 id="learning-profile-heading" className="h2 !mb-2">Your Learning Profile</h2>

      {loading && <p role="status" className="hint">Loading your learning profile…</p>}
      {!loading && error && <p role="alert" className="notice notice-warn">{error}</p>}

      {!loading && !error && profile && meta && (
        <div className="space-y-3 text-sm">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-[var(--line)] p-3">
              <p className="eyebrow !text-[0.68rem]">Understanding state</p>
              <p className="font-semibold mt-1">{meta.label}</p>
              <p className="text-muted mt-1">{meta.note}</p>
            </div>
            <div className="rounded-xl border border-[var(--line)] p-3">
              <p className="eyebrow !text-[0.68rem]">Evidence confidence</p>
              <p className="font-semibold mt-1 capitalize">{profile.confidence}</p>
              <p className="text-muted mt-1">
                {profile.practice_attempts} practice · {profile.stem_attempts} STEM attempts
              </p>
            </div>
            <div className="rounded-xl border border-[var(--line)] p-3">
              <p className="eyebrow !text-[0.68rem]">Selected teaching strategy</p>
              <p className="font-semibold mt-1 capitalize">{profile.recommended_strategy}</p>
              <p className="text-muted mt-1">Manual style selection always overrides Auto.</p>
            </div>
          </div>

          <p className="notice">
            <strong>Why this strategy:</strong> {profile.strategy_reason}
          </p>

          {remediation && (
            <div className="rounded-xl border border-[var(--line)] p-3 space-y-2" aria-labelledby="remediation-heading">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 id="remediation-heading" className="font-semibold">Next remedial step</h3>
                <span className="text-xs font-medium">
                  Action: <strong>{REMEDIATION_LABEL[remediation.action]}</strong> · Target difficulty: <strong className="capitalize">{remediation.target_difficulty}</strong>
                </span>
              </div>
              <p>{remediation.reason}</p>
              {remediation.next_question && (
                <div className="rounded-lg bg-[var(--bg-2)] p-3 text-xs space-y-1">
                  <p className="font-semibold">
                    Recommended question{remediation.next_question.is_fresh_non_overlapping ? ' (fresh, unseen)' : ''}
                    {remediation.next_question.difficulty ? ` · ${remediation.next_question.difficulty}` : ''}:
                  </p>
                  <p>{remediation.next_question.prompt}</p>
                  <p className="text-muted">
                    {remediation.available_fresh_count} fresh approved practice question(s) remaining on this topic.
                  </p>
                </div>
              )}
              <div className="flex flex-wrap gap-2 pt-1">
                {onApplyStrategy && (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => onApplyStrategy(remediation.recommended_strategy)}
                  >
                    Apply {remediation.recommended_strategy} mode
                  </button>
                )}
              </div>
            </div>
          )}

          {(profile.baseline_percent !== null || profile.latest_percent !== null || profile.improvement_delta !== null) && (
            <dl className="grid gap-3 sm:grid-cols-3">
              {profile.baseline_percent !== null && (
                <div>
                  <dt className="eyebrow !text-[0.68rem]">Baseline score</dt>
                  <dd className="font-semibold">{Math.round(profile.baseline_percent)}%</dd>
                </div>
              )}
              {profile.latest_percent !== null && (
                <div>
                  <dt className="eyebrow !text-[0.68rem]">Latest score</dt>
                  <dd className="font-semibold">{Math.round(profile.latest_percent)}%</dd>
                </div>
              )}
              {profile.improvement_delta !== null && (
                <div>
                  <dt className="eyebrow !text-[0.68rem]">Measured change</dt>
                  <dd className="font-semibold">
                    {profile.improvement_delta > 0 ? '+' : ''}{Math.round(profile.improvement_delta)}%
                  </dd>
                </div>
              )}
            </dl>
          )}

          {improvement && (
            <div className="pt-2 border-t border-[var(--line)] space-y-2" aria-labelledby="improvement-heading">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 id="improvement-heading" className="font-semibold">Learning improvement evidence</h3>
                <span className="text-xs font-medium">
                  Status: <strong>{IMPROVEMENT_LABEL[improvement.status]}</strong> · Confidence: <strong className="capitalize">{improvement.confidence}</strong>
                </span>
              </div>
              {(improvement.baseline.sample_size > 0 || improvement.followup.sample_size > 0) && (
                <dl className="grid gap-2 sm:grid-cols-3 text-xs">
                  <div>
                    <dt className="eyebrow !text-[0.65rem]">
                      Baseline ({improvement.baseline.sample_size} Q{improvement.baseline.sources?.length ? ` · ${improvement.baseline.sources.join('/')}` : ''})
                    </dt>
                    <dd className="font-semibold">
                      {improvement.baseline.accuracy_percent !== null ? `${Math.round(improvement.baseline.accuracy_percent)}%` : '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="eyebrow !text-[0.65rem]">
                      Follow-up ({improvement.followup.sample_size} Q{improvement.followup.sources?.length ? ` · ${improvement.followup.sources.join('/')}` : ''})
                    </dt>
                    <dd className="font-semibold">
                      {improvement.followup.accuracy_percent !== null ? `${Math.round(improvement.followup.accuracy_percent)}%` : '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="eyebrow !text-[0.65rem]">Change</dt>
                    <dd className="font-semibold">
                      {improvement.delta_percent !== null ? `${improvement.delta_percent > 0 ? '+' : ''}${Math.round(improvement.delta_percent)}%` : '— (not comparable)'}
                    </dd>
                  </div>
                </dl>
              )}
              {improvement.status === 'insufficient_evidence' && (
                <p className="text-muted text-xs">{improvement.spoken_summary}</p>
              )}
              <p className="text-xs text-muted">
                Interventions recorded: {improvement.interventions.hints_used} hints · {improvement.interventions.ai_explanations} AI explanations · {improvement.interventions.diagnostic_events} diagnostic events.
              </p>
              <p className="text-xs text-muted">{improvement.caveat}</p>
            </div>
          )}

          <div className="pt-2 border-t border-[var(--line)]">
            <h3 className="font-semibold mb-2">Diagnostic checks</h3>
            {!profile.diagnoses || profile.diagnoses.length === 0 ? (
              <p className="text-muted">
                No suspected misconceptions yet. Answer more practice questions so SAARTHI can identify specific gaps.
              </p>
            ) : (
              <ul className="space-y-3">
                {profile.diagnoses.map((d, idx) => (
                  <li key={`${d.category}-${idx}`} className="rounded-xl border border-[var(--line)] p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="font-semibold">{CATEGORY_LABEL[d.category]}</h4>
                      <span className="text-xs font-medium">
                        Status: <strong>{STATUS_LABEL[d.status]}</strong> · Confidence: <strong className="capitalize">{d.confidence}</strong>
                      </span>
                    </div>
                    <p>{d.reasoning_summary}</p>
                    {d.evidence_refs.length > 0 && (
                      <p className="text-xs text-muted">
                        Supporting evidence: {d.evidence_refs.join(' · ')}
                      </p>
                    )}
                    <p className="text-xs">
                      Recommended approach: <strong className="capitalize">{d.corrective_strategy}</strong>
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {onStartCheck && d.status !== 'rejected' && (
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => onStartCheck(d.category)}>
                          Check my understanding
                        </button>
                      )}
                      {onApplyStrategy && (
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => onApplyStrategy(d.corrective_strategy)}
                        >
                          Use {d.corrective_strategy} explanation
                        </button>
                      )}
                      {(d.status === 'suspected' || d.status === 'diagnostic_pending' || d.status === 'confirmed') && (
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => { setChallengeCat(d.category); setChallengeReason('') }}
                        >
                          Disagree / challenge
                        </button>
                      )}
                    </div>
                    {challengeCat === d.category && (
                      <form
                        className="mt-2 flex flex-wrap gap-2 items-center"
                        onSubmit={(e) => {
                          e.preventDefault()
                          const key = `chal-${userId}-${topicId}-${d.category}-${Date.now()}`
                          void api.post('/api/ai-teacher/diagnose/challenge', {
                            topic_id: Number(topicId),
                            category: d.category,
                            reason: challengeReason,
                            request_key: key,
                          }).then(() => {
                            setChallengeCat(null)
                            setChallengeReason('')
                            setLocalRefresh((n) => n + 1)
                            announce('Recorded your challenge. Original evidence was preserved and status is now inconclusive.')
                          }).catch(() => {
                            announce('Could not record your challenge right now.', 'assertive')
                          })
                        }}
                      >
                        <input
                          type="text"
                          value={challengeReason}
                          onChange={(e) => setChallengeReason(e.target.value)}
                          placeholder="Why do you disagree? (optional)"
                          aria-label="Reason for challenging diagnosis"
                          className="field !min-h-[2.2rem] flex-1 min-w-[12rem]"
                        />
                        <button type="submit" className="btn btn-dark btn-sm">Submit challenge</button>
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => setChallengeCat(null)}>Cancel</button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
