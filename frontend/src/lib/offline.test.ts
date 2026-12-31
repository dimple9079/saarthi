import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearUserOfflineData,
  enqueuePendingEvent,
  getOfflineLesson,
  listOfflineLessons,
  listPendingEvents,
  removeOfflineLesson,
  saveOfflineLesson,
  syncPendingEvents,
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
    expect(res).toEqual({ synced: 1, failed: 1 })
    expect(listPendingEvents(1).map((e) => e.request_key)).toEqual(['req-2'])
  })
})
