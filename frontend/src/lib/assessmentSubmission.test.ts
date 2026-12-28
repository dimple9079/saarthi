import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearAssessmentSubmissionKey,
  clearAllAssessmentSubmissionKeys,
  getAssessmentSubmissionKey,
  storeNewAssessmentSubmissionKey,
} from './assessmentSubmission'

describe('assessment submission keys', () => {
  beforeEach(() => { localStorage.clear(); clearAllAssessmentSubmissionKeys() })
  afterEach(() => vi.restoreAllMocks())

  it('reuses a persisted key for safe retries and refreshes', () => {
    const first = getAssessmentSubmissionKey(7, 12)

    expect(first).toMatch(/^[0-9a-f-]{36}$/i)
    expect(getAssessmentSubmissionKey(7, 12)).toBe(first)
    expect(getAssessmentSubmissionKey(8, 12)).not.toBe(first)
  })

  it('uses a same-session idempotency key when browser storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('storage blocked') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('storage blocked') })
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new Error('storage blocked') })

    const first = getAssessmentSubmissionKey(7, 12)
    expect(first).toMatch(/^[0-9a-f-]{36}$/i)
    expect(getAssessmentSubmissionKey(7, 12)).toBe(first)
    clearAssessmentSubmissionKey(7, 12)
    expect(getAssessmentSubmissionKey(7, 12)).not.toBe(first)
  })

  it('rotates only for a new attempt and clears after a confirmed result', () => {
    const first = getAssessmentSubmissionKey(7, 12)
    const next = storeNewAssessmentSubmissionKey(7, 12)

    expect(next).not.toBe(first)
    clearAssessmentSubmissionKey(7, 12)
    expect(getAssessmentSubmissionKey(7, 12)).not.toBe(next)
  })
})
