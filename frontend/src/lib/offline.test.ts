import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearOfflineGrant,
  clearUserOfflineData,
  discardOfflineConflict,
  enqueuePendingEvent,
  getOfflineLesson,
  getOfflineNote,
  getOfflinePracticeDraft,
  getOfflineStorageUsageBytes,
  gradeOfflineAnswer,
  listArchivedConflicts,
  listOfflineBookmarks,
  listOfflineLessons,
  listPendingEvents,
  readOfflineGrant,
  removeOfflineLesson,
  resolveOfflineConflict,
  saveOfflineGrant,
  saveOfflineLesson,
  saveOfflineLessonSafe,
  saveOfflineNote,
  saveOfflinePracticeDraft,
  syncPendingEvents,
  toggleOfflineBookmark,
} from './offline'

describe('Student-isolated offline learning storage and sync queue', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('saves, lists, isolates per student, and clears offline lessons safely', () => {
    saveOfflineLesson(1, {
      topic_id: 10,
      topic_title: 'Position and displacement',
      chapter_title: 'Motion in a Straight Line',
      subject_name: 'Physics',
      summary: 'Straight line motion basics.',
      sections: [{ heading: 'Overview', text: 'Origin and positive direction.' }],
    })

    expect(getOfflineLesson(1, 10)?.topic_title).toBe('Position and displacement')
    expect(listOfflineLessons(1)).toHaveLength(1)
    // Strict cross-student isolation
    expect(getOfflineLesson(2, 10)).toBeNull()
    expect(listOfflineLessons(2)).toHaveLength(0)

    removeOfflineLesson(1, 10)
    expect(listOfflineLessons(1)).toHaveLength(0)

    saveOfflineLesson(1, {
      topic_id: 11,
      topic_title: 'Velocity',
      chapter_title: 'Motion',
      subject_name: 'Physics',
      summary: 'Rate of change of position.',
      sections: [],
    })
    clearUserOfflineData(1)
    expect(listOfflineLessons(1)).toHaveLength(0)
  })

  it('deduplicates queued events and preserves failed events for safe retry', async () => {
    const e1 = enqueuePendingEvent(1, '/api/ai-teacher/teach/evaluate', { question_id: 5, response: '10' }, 'req-1')
    const dup = enqueuePendingEvent(1, '/api/ai-teacher/teach/evaluate', { question_id: 5, response: '10' }, 'req-1')
    expect(dup.id).toBe(e1.id)
    enqueuePendingEvent(1, '/api/ai-teacher/teach/evaluate', { question_id: 6, response: '2' }, 'req-2')
    expect(listPendingEvents(1)).toHaveLength(2)

    const sender = vi.fn(async (_endpoint: string, payload: Record<string, unknown>) => {
      if (payload.request_key === 'req-2') throw new Error('network down')
      return { ok: true }
    })

    const res = await syncPendingEvents(1, sender)
    expect(res).toEqual({ synced: 1, failed: 1, conflicts: 0 })
    expect(listPendingEvents(1).map((e) => e.request_key)).toEqual(['req-2'])
  })

  it('isolates student bookmarks and clears them on logout', () => {
    expect(toggleOfflineBookmark(1, 5, 'Velocity', 'Check sign')).toBe(true)
    expect(listOfflineBookmarks(1)).toHaveLength(1)
    expect(listOfflineBookmarks(2)).toHaveLength(0)
    clearUserOfflineData(1)
    expect(listOfflineBookmarks(1)).toHaveLength(0)
  })

  it('persists notes, practice drafts, provisional grading, and guards concurrent sync', async () => {
    saveOfflineNote(1, 7, 'Remember v = u + at')
    expect(getOfflineNote(1, 7)?.text).toBe('Remember v = u + at')
    expect(getOfflineNote(2, 7)).toBeNull()

    saveOfflinePracticeDraft(1, 7, { '101': 'b' })
    expect(getOfflinePracticeDraft(1, 7)?.answers['101']).toBe('b')
    expect(getOfflinePracticeDraft(2, 7)).toBeNull()

    expect(gradeOfflineAnswer({ id: 1, qtype: 'mcq', correct_answer: 'B' }, 'b')).toEqual({ is_correct: true, provisional: true })
    expect(gradeOfflineAnswer({ id: 2, qtype: 'numeric', correct_answer: '5', tolerance: 0.1 }, '5.05')).toEqual({ is_correct: true, provisional: true })
    expect(gradeOfflineAnswer({ id: 2, qtype: 'numeric', correct_answer: '5', tolerance: 0.1 }, '8')).toEqual({ is_correct: false, provisional: true })

    enqueuePendingEvent(1, '/api/ai-teacher/teach/evaluate', { question_id: 1, response: 'b' }, 'sync-lock-1')
    let calls = 0
    const slowSender = async () => {
      calls += 1
      await new Promise((r) => setTimeout(r, 25))
    }
    const [rA, rB] = await Promise.all([syncPendingEvents(1, slowSender), syncPendingEvents(1, slowSender)])
    expect(calls).toBe(1)
    expect(rA.synced + rB.synced).toBe(1)

    clearUserOfflineData(1)
    expect(getOfflineNote(1, 7)).toBeNull()
    expect(getOfflinePracticeDraft(1, 7)).toBeNull()
  })

  it('stores minimal non-credential offline grant, rejects expired grants, and clears on logout', () => {
    saveOfflineGrant({ id: 9, display_name: 'Student Nine', class_level: 12 })
    const g = readOfflineGrant()
    expect(g?.user_id).toBe(9)
    expect(g?.class_level).toBe(12)
    expect(window.localStorage.getItem('saarthi:offline:grant')).not.toContain('password')
    expect(window.localStorage.getItem('saarthi:offline:grant')).not.toContain('token')

    // Expired grant is rejected and deleted
    window.localStorage.setItem('saarthi:offline:grant', JSON.stringify({
      user_id: 9,
      display_name: 'Student Nine',
      class_level: 12,
      expires_at: Date.now() - 1000,
    }))
    expect(readOfflineGrant()).toBeNull()
    expect(window.localStorage.getItem('saarthi:offline:grant')).toBeNull()

    saveOfflineGrant({ id: 9, display_name: 'Student Nine', class_level: 12 })
    clearOfflineGrant()
    expect(readOfflineGrant()).toBeNull()
  })

  it('handles QuotaExceededError, isolates storage usage, and preserves 409 conflicts', async () => {
    saveOfflineLesson(1, {
      topic_id: 21,
      topic_title: 'Motion',
      chapter_title: 'Ch 2',
      subject_name: 'Physics',
      summary: 'Summary',
      sections: [],
    })
    expect(getOfflineStorageUsageBytes(1)).toBeGreaterThan(0)
    expect(getOfflineStorageUsageBytes(2)).toBe(0)

    const quotaSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      const e = new Error('Quota exceeded')
      e.name = 'QuotaExceededError'
      throw e
    })
    const failedSave = saveOfflineLessonSafe(1, {
      topic_id: 22,
      topic_title: 'Too Large',
      chapter_title: 'Ch 2',
      subject_name: 'Physics',
      summary: 'Summary',
      sections: [],
    })
    quotaSpy.mockRestore()
    expect(failedSave).toEqual({ ok: false, reason: 'quota_exceeded' })
    // Existing saved lesson remains intact
    expect(getOfflineLesson(1, 21)?.topic_title).toBe('Motion')

    enqueuePendingEvent(1, '/api/ai-teacher/teach/evaluate', { question_id: 1, response: '5' }, 'conf-1')
    const conflictSender = async () => {
      const e = new Error('Conflict') as Error & { status?: number }
      e.status = 409
      throw e
    }
    const syncRes = await syncPendingEvents(1, conflictSender)
    expect(syncRes).toEqual({ synced: 0, failed: 0, conflicts: 1 })
    expect(listPendingEvents(1)[0].conflict).toBe(true)

    // Unrelated event stays untouched when resolving conf-1
    enqueuePendingEvent(1, '/api/other', { keep: true }, 'other-1')
    const archived = resolveOfflineConflict(1, 'conf-1')
    expect(archived?.status).toBe('resolved')
    expect(archived?.user_id).toBe(1)
    expect(archived?.original_event.request_key).toBe('conf-1')
    expect(archived?.original_event.payload).toEqual({ question_id: 1, response: '5', request_key: 'conf-1' })
    expect(archived?.original_event.last_error).toBe('Conflict')
    expect(listArchivedConflicts(1)).toHaveLength(1)
    expect(listPendingEvents(1).map((e) => e.request_key)).toEqual(['other-1'])

    // Explicit discard records a separate 'discarded' archive entry and never re-syncs
    enqueuePendingEvent(1, '/api/drop', { y: 2 }, 'drop-1')
    const discarded = discardOfflineConflict(1, 'drop-1')
    expect(discarded?.status).toBe('discarded')
    expect(listArchivedConflicts(1).map((a) => `${a.request_key}:${a.status}`)).toEqual([
      'drop-1:discarded',
      'conf-1:resolved',
    ])

    // Syncing only submits pending 'other-1', never archived 'conf-1' or 'drop-1'
    const sentKeys: string[] = []
    await syncPendingEvents(1, async (_ep, p) => { sentKeys.push(String(p.request_key)) })
    expect(sentKeys).toEqual(['other-1'])

    // If archive persistence fails, the active queue event MUST remain intact
    enqueuePendingEvent(1, '/api/keep', { z: 3 }, 'keep-1')
    const origSet = Storage.prototype.setItem
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, val: string) {
      if (key.includes('conflict_archive')) throw new DOMException('Quota exceeded', 'QuotaExceededError')
      return origSet.call(this, key, val)
    })
    expect(resolveOfflineConflict(1, 'keep-1')).toBeNull()
    expect(listPendingEvents(1).some((e) => e.request_key === 'keep-1')).toBe(true)
    setItemSpy.mockRestore()

    // Student isolation & logout cleanup
    enqueuePendingEvent(2, '/api/b', { b: 1 }, 'b-1')
    resolveOfflineConflict(2, 'b-1')
    clearUserOfflineData(1)
    expect(listArchivedConflicts(1)).toHaveLength(0)
    expect(listArchivedConflicts(2)).toHaveLength(1)
  })

  it('respects next_retry_at backoff and stops after MAX_SYNC_ATTEMPTS', async () => {
    enqueuePendingEvent(1, '/api/x', { a: 1 }, 'bk-1')
    const failSender = async () => { throw new Error('offline') }
    await syncPendingEvents(1, failSender)
    const after1 = listPendingEvents(1)[0]
    expect(after1.attempts).toBe(1)
    expect(after1.next_retry_at).toBeGreaterThan(Date.now())

    // Premature retry is skipped (attempts stays 1)
    const skipped = await syncPendingEvents(1, failSender)
    expect(skipped).toEqual({ synced: 0, failed: 0, conflicts: 0 })
    expect(listPendingEvents(1)[0].attempts).toBe(1)

    // After 5 attempts, permanent_failure stops infinite retries
    window.localStorage.setItem('saarthi:offline:1:queue', JSON.stringify([
      { ...after1, attempts: 4, next_retry_at: Date.now() - 1000 },
    ]))
    await syncPendingEvents(1, failSender)
    expect(listPendingEvents(1)[0].permanent_failure).toBe(true)
  })
})
