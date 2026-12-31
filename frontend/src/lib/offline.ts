/**
 * Student-isolated offline lesson storage and idempotent sync queue.
 *
 * Security invariants:
 * - Never stores credentials, passwords, cookies, or auth tokens.
 * - Every storage key is strictly scoped to a numeric userId.
 * - Calling clearUserOfflineData(userId) on sign-out removes that student's local data.
 */

export interface OfflineSavedQuestion {
  id: number
  qtype: 'mcq' | 'numeric'
  prompt: string
  options?: { id: string; text: string }[] | null
  unit?: string | null
  correct_answer?: string
  tolerance?: number
}

export interface OfflineLesson {
  topic_id: number
  topic_title: string
  chapter_title: string
  subject_name: string
  summary: string
  sections: { heading: string; text: string }[]
  practice_questions?: OfflineSavedQuestion[]
  saved_at: string
}

export interface PendingOfflineEvent {
  id: string
  request_key: string
  endpoint: string
  payload: Record<string, unknown>
  created_at: string
  attempts?: number
  conflict?: boolean
  permanent_failure?: boolean
  next_retry_at?: number
  last_error?: string
}

export interface ArchivedOfflineConflict {
  user_id: number
  request_key: string
  status: 'resolved' | 'discarded'
  archived_at: string
  original_event: PendingOfflineEvent
}

const MAX_SYNC_ATTEMPTS = 5
const conflictArchiveKey = (userId: number) => `saarthi:offline:${userId}:conflict_archive`

export function listArchivedConflicts(userId: number): ArchivedOfflineConflict[] {
  return readJson<ArchivedOfflineConflict[]>(conflictArchiveKey(userId), [])
}

export function resolveOfflineConflict(
  userId: number,
  requestKey: string,
  status: 'resolved' | 'discarded' = 'resolved',
): ArchivedOfflineConflict | null {
  const queue = listPendingEvents(userId)
  const target = queue.find((ev) => ev.request_key === requestKey)
  if (!target) return null
  const archived: ArchivedOfflineConflict = {
    user_id: userId,
    request_key: target.request_key,
    status,
    archived_at: new Date().toISOString(),
    original_event: { ...target, payload: { ...target.payload } },
  }
  const archive = listArchivedConflicts(userId).filter((a) => a.request_key !== requestKey)
  archive.unshift(archived)
  try {
    window.localStorage.setItem(conflictArchiveKey(userId), JSON.stringify(archive))
  } catch {
    // Archive persistence failed — keep original event in the active queue.
    return null
  }
  writeJson(queueKey(userId), queue.filter((ev) => ev.request_key !== requestKey))
  return archived
}

export function discardOfflineConflict(userId: number, requestKey: string): ArchivedOfflineConflict | null {
  return resolveOfflineConflict(userId, requestKey, 'discarded')
}

const lessonsKey = (userId: number) => `saarthi:offline:${userId}:lessons`
const queueKey = (userId: number) => `saarthi:offline:${userId}:queue`
const bookmarksKey = (userId: number) => `saarthi:offline:${userId}:bookmarks`
const notesKey = (userId: number) => `saarthi:offline:${userId}:notes`
const practiceKey = (userId: number) => `saarthi:offline:${userId}:practice`
const grantKey = 'saarthi:offline:grant'
const OFFLINE_GRANT_TTL_MS = 24 * 60 * 60 * 1000
const activeSyncUsers = new Set<number>()

/** Minimal non-credential grant enabling read-only access to this student's cached lessons while genuinely offline. */
export interface OfflineGrant {
  user_id: number
  display_name: string
  class_level: 11 | 12
  expires_at: number
}

export function saveOfflineGrant(user: { id: number; display_name: string; class_level: number | null }): void {
  const grant: OfflineGrant = {
    user_id: user.id,
    display_name: user.display_name,
    class_level: user.class_level === 12 ? 12 : 11,
    expires_at: Date.now() + OFFLINE_GRANT_TTL_MS,
  }
  writeJson(grantKey, grant)
}

export function readOfflineGrant(): OfflineGrant | null {
  const grant = readJson<OfflineGrant | null>(grantKey, null)
  if (!grant || typeof grant.user_id !== 'number' || typeof grant.expires_at !== 'number') return null
  if (grant.expires_at <= Date.now()) {
    clearOfflineGrant()
    return null
  }
  return grant
}

export function clearOfflineGrant(): void {
  try {
    window.localStorage.removeItem(grantKey)
  } catch {
    // Ignore storage errors cleanly.
  }
}

export interface OfflineNote {
  topic_id: number
  text: string
  updated_at: string
}

export function getOfflineNote(userId: number, topicId: number): OfflineNote | null {
  const map = readJson<Record<string, OfflineNote>>(notesKey(userId), {})
  return map[String(topicId)] ?? null
}

export function saveOfflineNote(userId: number, topicId: number, text: string): OfflineNote {
  const map = readJson<Record<string, OfflineNote>>(notesKey(userId), {})
  const note: OfflineNote = { topic_id: topicId, text: text.slice(0, 2000), updated_at: new Date().toISOString() }
  map[String(topicId)] = note
  writeJson(notesKey(userId), map)
  return note
}

export interface OfflinePracticeQuestion {
  id: number
  qtype: 'mcq' | 'numeric'
  correct_answer: string
  tolerance?: number
}

export interface OfflinePracticeDraft {
  topic_id: number
  answers: Record<string, string>
  updated_at: string
}

export function getOfflinePracticeDraft(userId: number, topicId: number): OfflinePracticeDraft | null {
  const map = readJson<Record<string, OfflinePracticeDraft>>(practiceKey(userId), {})
  return map[String(topicId)] ?? null
}

export function saveOfflinePracticeDraft(userId: number, topicId: number, answers: Record<string, string>): OfflinePracticeDraft {
  const map = readJson<Record<string, OfflinePracticeDraft>>(practiceKey(userId), {})
  const draft: OfflinePracticeDraft = { topic_id: topicId, answers, updated_at: new Date().toISOString() }
  map[String(topicId)] = draft
  writeJson(practiceKey(userId), map)
  return draft
}

/** Deterministic local grading for offline MCQ/numeric practice. Always flagged provisional=true. */
export function gradeOfflineAnswer(
  q: OfflinePracticeQuestion,
  response: string,
): { is_correct: boolean; provisional: true } {
  const cleaned = response.trim()
  if (!cleaned) return { is_correct: false, provisional: true }
  if (q.qtype === 'mcq') {
    return { is_correct: cleaned.toLowerCase() === q.correct_answer.trim().toLowerCase(), provisional: true }
  }
  const got = Number(cleaned)
  const expected = Number(q.correct_answer)
  const tol = q.tolerance ?? 0.01
  if (!Number.isFinite(got) || !Number.isFinite(expected)) {
    return { is_correct: false, provisional: true }
  }
  return { is_correct: Math.abs(got - expected) <= tol, provisional: true }
}

export interface OfflineBookmark {
  topic_id: number
  topic_title: string
  note?: string
  created_at: string
}

export function listOfflineBookmarks(userId: number): OfflineBookmark[] {
  const map = readJson<Record<string, OfflineBookmark>>(bookmarksKey(userId), {})
  return Object.values(map).sort((a, b) => b.created_at.localeCompare(a.created_at))
}

export function toggleOfflineBookmark(userId: number, topicId: number, topicTitle: string, note?: string): boolean {
  const map = readJson<Record<string, OfflineBookmark>>(bookmarksKey(userId), {})
  const key = String(topicId)
  if (map[key]) {
    delete map[key]
    writeJson(bookmarksKey(userId), map)
    return false
  }
  map[key] = { topic_id: topicId, topic_title: topicTitle, ...(note ? { note: note.slice(0, 300) } : {}), created_at: new Date().toISOString() }
  writeJson(bookmarksKey(userId), map)
  return true
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage quota full or unavailable — fail safely without crashing learning flows.
  }
}

export function saveOfflineLessonSafe(
  userId: number,
  lesson: Omit<OfflineLesson, 'saved_at'>,
): { ok: true; entry: OfflineLesson } | { ok: false; reason: 'quota_exceeded' | 'storage_unavailable' } {
  const entry: OfflineLesson = { ...lesson, saved_at: new Date().toISOString() }
  const map = readJson<Record<string, OfflineLesson>>(lessonsKey(userId), {})
  map[String(lesson.topic_id)] = entry
  try {
    window.localStorage.setItem(lessonsKey(userId), JSON.stringify(map))
    return { ok: true, entry }
  } catch (err) {
    const isQuota = err instanceof Error && (err.name === 'QuotaExceededError' || /quota/i.test(err.message))
    return { ok: false, reason: isQuota ? 'quota_exceeded' : 'storage_unavailable' }
  }
}

export function getOfflineStorageUsageBytes(userId: number): number {
  let total = 0
  const keys = [lessonsKey(userId), queueKey(userId), conflictArchiveKey(userId), bookmarksKey(userId), notesKey(userId), practiceKey(userId)]
  try {
    for (const k of keys) {
      const val = window.localStorage.getItem(k)
      if (val) total += val.length * 2
    }
  } catch {
    return 0
  }
  return total
}

export function saveOfflineLesson(userId: number, lesson: Omit<OfflineLesson, 'saved_at'>): OfflineLesson {
  const res = saveOfflineLessonSafe(userId, lesson)
  return res.ok ? res.entry : { ...lesson, saved_at: new Date().toISOString() }
}

export function getOfflineLesson(userId: number, topicId: number): OfflineLesson | null {
  const map = readJson<Record<string, OfflineLesson>>(lessonsKey(userId), {})
  return map[String(topicId)] ?? null
}

export function listOfflineLessons(userId: number): OfflineLesson[] {
  const map = readJson<Record<string, OfflineLesson>>(lessonsKey(userId), {})
  return Object.values(map).sort((a, b) => b.saved_at.localeCompare(a.saved_at))
}

export function removeOfflineLesson(userId: number, topicId: number): void {
  const map = readJson<Record<string, OfflineLesson>>(lessonsKey(userId), {})
  delete map[String(topicId)]
  writeJson(lessonsKey(userId), map)
}

export function enqueuePendingEvent(
  userId: number,
  endpoint: string,
  payload: Record<string, unknown>,
  requestKey?: string,
): PendingOfflineEvent {
  const key = requestKey?.trim() || `offline-${userId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const queue = readJson<PendingOfflineEvent[]>(queueKey(userId), [])
  const existing = queue.find((e) => e.request_key === key)
  if (existing) return existing
  const ev: PendingOfflineEvent = {
    id: key,
    request_key: key,
    endpoint,
    payload: { ...payload, request_key: key },
    created_at: new Date().toISOString(),
  }
  queue.push(ev)
  writeJson(queueKey(userId), queue)
  return ev
}

export function listPendingEvents(userId: number): PendingOfflineEvent[] {
  return readJson<PendingOfflineEvent[]>(queueKey(userId), [])
}

export async function syncPendingEvents(
  userId: number,
  sender: (endpoint: string, payload: Record<string, unknown>) => Promise<unknown>,
): Promise<{ synced: number; failed: number; conflicts: number }> {
  if (activeSyncUsers.has(userId)) return { synced: 0, failed: 0, conflicts: 0 }
  const queue = listPendingEvents(userId)
  if (!queue.length) return { synced: 0, failed: 0, conflicts: 0 }
  activeSyncUsers.add(userId)
  const remaining: PendingOfflineEvent[] = []
  let synced = 0
  let failed = 0
  let conflicts = 0
  const now = Date.now()
  try {
    for (const ev of queue) {
      if (ev.conflict || ev.permanent_failure) {
        if (ev.conflict) conflicts += 1
        remaining.push(ev)
        continue
      }
      if (ev.next_retry_at && ev.next_retry_at > now) {
        remaining.push(ev)
        continue
      }
      try {
        await sender(ev.endpoint, ev.payload)
        synced += 1
      } catch (err) {
        const status = (err as { status?: number } | null)?.status
        const attempts = (ev.attempts ?? 0) + 1
        if (status === 409) {
          conflicts += 1
          remaining.push({
            ...ev,
            attempts,
            conflict: true,
            last_error: err instanceof Error ? err.message : 'Conflict',
          })
        } else if (attempts >= MAX_SYNC_ATTEMPTS) {
          failed += 1
          remaining.push({
            ...ev,
            attempts,
            permanent_failure: true,
            last_error: err instanceof Error ? err.message : 'Max retry attempts reached',
          })
        } else {
          failed += 1
          const backoffMs = Math.min(60_000, 1000 * Math.pow(2, Math.min(attempts, 6)))
          remaining.push({
            ...ev,
            attempts,
            next_retry_at: Date.now() + backoffMs,
            last_error: err instanceof Error ? err.message : 'Transient sync failure',
          })
        }
      }
    }
    writeJson(queueKey(userId), remaining)
  } finally {
    activeSyncUsers.delete(userId)
  }
  return { synced, failed, conflicts }
}

export function clearUserOfflineData(userId: number): void {
  try {
    window.localStorage.removeItem(lessonsKey(userId))
    window.localStorage.removeItem(queueKey(userId))
    window.localStorage.removeItem(conflictArchiveKey(userId))
    window.localStorage.removeItem(bookmarksKey(userId))
    window.localStorage.removeItem(notesKey(userId))
    window.localStorage.removeItem(practiceKey(userId))
  } catch {
    // Ignore storage errors cleanly.
  }
}
