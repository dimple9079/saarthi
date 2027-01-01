import { useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import { useAnnounce } from '../lib/a11y'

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

interface Props {
  userId: number | undefined
  topicId: string | undefined
  refreshKey: number
}

export default function LearningProfilePanel({ userId, topicId, refreshKey }: Props) {
  const announce = useAnnounce()
  const [profile, setProfile] = useState<UnderstandingProfileData | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const reqIdRef = useRef(0)

  useEffect(() => {
    const reqId = ++reqIdRef.current
    // Immediately clear stale profile so another student's or topic's data is never shown.
    setProfile(null)
    setError(null)
    if (!userId || !topicId) {
      setLoading(false)
      return
    }
    setLoading(true)
    void api.get<UnderstandingProfileData>(`/api/ai-teacher/profile/${topicId}`)
      .then((res) => {
        if (reqId !== reqIdRef.current) return
        setProfile(res)
        if (refreshKey > 0) {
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
  }, [announce, refreshKey, topicId, userId])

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
        </div>
      )}
    </section>
  )
}
