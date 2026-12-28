import { beforeEach, describe, expect, it } from 'vitest'
import {
  clearAssessmentSubmissionKey,
  getAssessmentSubmissionKey,
  storeNewAssessmentSubmissionKey,
} from './assessmentSubmission'

describe('assessment submission keys', () => {
  beforeEach(() => localStorage.clear())

  it('reuses a persisted key for safe retries and refreshes', () => {
    const first = getAssessmentSubmissionKey(7, 12)

    expect(first).toMatch(/^[0-9a-f-]{36}$/i)
    expect(getAssessmentSubmissionKey(7, 12)).toBe(first)
    expect(getAssessmentSubmissionKey(8, 12)).not.toBe(first)
  })

  it('rotates only for a new attempt and clears after a confirmed result', () => {
    const first = getAssessmentSubmissionKey(7, 12)
    const next = storeNewAssessmentSubmissionKey(7, 12)

    expect(next).not.toBe(first)
    clearAssessmentSubmissionKey(7, 12)
    expect(getAssessmentSubmissionKey(7, 12)).not.toBe(next)
  })
})
