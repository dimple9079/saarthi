/**
 * Student-isolated offline lesson storage and idempotent sync queue.
 *
 * Security invariants:
 * - Never stores credentials, passwords, cookies, or auth tokens.
 * - Every storage key is strictly scoped to a numeric userId.
 * - Calling clearUserOfflineData(userId) on sign-out removes that student's local data.
 */

export interface OfflineLesson {
  topic_id: number
  topic_title: string
  chapter_title: string
  subject_name: string
  summary: string
  sections: { heading: string; text: string }[]
  saved_at: string
}

export interface PendingOfflineEvent {
  id: string
  request_key: string
  endpoint: string
  payload: Record<string, unknown>
  created_at: string
}

const lessonsKey = (userId: number) => `saarthi:offline:${userId}:lessons`
const queueKey = (userId: number) => `saarthi:offline:${userId}:queue`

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

export function saveOfflineLesson(userId: number, lesson: Omit<OfflineLesson, 'saved_at'>): OfflineLesson {
  const entry: OfflineLesson = { ...lesson, saved_at: new Date().toISOString() }
  const map = readJson<Record<string, OfflineLesson>>(lessonsKey(userId), {})
  map[String(lesson.topic_id)] = entry
  writeJson(lessonsKey(userId), map)
  return entry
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
): Promise<{ synced: number; failed: number }> {
  const queue = listPendingEvents(userId)
  if (!queue.length) return { synced: 0, failed: 0 }
  const remaining: PendingOfflineEvent[] = []
  let synced = 0
  let failed = 0
  for (const ev of queue) {
    try {
      await sender(ev.endpoint, ev.payload)
      synced += 1
    } catch {
      failed += 1
      remaining.push(ev)
    }
  }
  writeJson(queueKey(userId), remaining)
  return { synced, failed }
}

export function clearUserOfflineData(userId: number): void {
  try {
    window.localStorage.removeItem(lessonsKey(userId))
    window.localStorage.removeItem(queueKey(userId))
  } catch {
    // Ignore storage errors cleanly.
  }
}
