export interface LessonPositionBackup {
  section_index: number
  saved_at: number
}

const PREFIX = 'saarthi:lesson-position:'

function storageKey(userId: number | string, topicId: number) {
  return `${PREFIX}${userId}:${topicId}`
}

/** Persist the most recent lesson position locally before attempting the network write. */
export function saveLessonPositionBackup(userId: number | string, topicId: number, sectionIndex: number): boolean {
  try {
    localStorage.setItem(storageKey(userId, topicId), JSON.stringify({
      section_index: sectionIndex,
      saved_at: Date.now(),
    } satisfies LessonPositionBackup))
    return true
  } catch {
    return false
  }
}

export function readLessonPositionBackup(userId: number | string, topicId: number): LessonPositionBackup | null {
  try {
    const raw = localStorage.getItem(storageKey(userId, topicId))
    if (!raw) return null
    const value: unknown = JSON.parse(raw)
    if (
      typeof value !== 'object' || value === null
      || !Number.isInteger((value as LessonPositionBackup).section_index)
      || !Number.isFinite((value as LessonPositionBackup).saved_at)
    ) return null
    return value as LessonPositionBackup
  } catch {
    return null
  }
}

export function clearLessonPositionBackup(userId: number | string, topicId: number) {
  try { localStorage.removeItem(storageKey(userId, topicId)) } catch { /* Storage may be disabled. */ }
}

export function clearAllLessonPositionBackups() {
  try {
    for (let i = localStorage.length - 1; i >= 0; i -= 1) {
      const key = localStorage.key(i)
      if (key?.startsWith(PREFIX)) localStorage.removeItem(key)
    }
  } catch {
    /* Storage may be disabled. */
  }
}
