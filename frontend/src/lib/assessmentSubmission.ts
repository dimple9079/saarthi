const STORAGE_PREFIX = 'saarthi-assessment-submission'
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const memoryKeys = new Map<string, string>()

function storageKey(userId: number, topicId: number) {
  return `${STORAGE_PREFIX}:${userId}:${topicId}`
}

function newKey() {
  return crypto.randomUUID()
}

export function getAssessmentSubmissionKey(userId: number, topicId: number): string {
  const key = storageKey(userId, topicId)
  try {
    const current = localStorage.getItem(key)
    if (current && UUID_PATTERN.test(current)) {
      memoryKeys.set(key, current)
      return current
    }
  } catch {
    // Keep the assessment usable when browser storage is blocked; retries remain idempotent in this page session.
  }
  const inMemory = memoryKeys.get(key)
  if (inMemory && UUID_PATTERN.test(inMemory)) return inMemory
  return storeNewAssessmentSubmissionKey(userId, topicId)
}

export function storeNewAssessmentSubmissionKey(userId: number, topicId: number): string {
  const key = storageKey(userId, topicId)
  const fresh = newKey()
  memoryKeys.set(key, fresh)
  try { localStorage.setItem(key, fresh) } catch {
    // In-memory fallback is deliberately non-persistent but still supports network retries until page close.
  }
  return fresh
}

export function clearAssessmentSubmissionKey(userId: number, topicId: number): void {
  const key = storageKey(userId, topicId)
  memoryKeys.delete(key)
  try { localStorage.removeItem(key) } catch {
    // A confirmed result is safe; storage cleanup must not block the next attempt.
  }
}

/** Clear retry keys on sign-out so a shared device cannot reuse another student's attempt token. */
export function clearAllAssessmentSubmissionKeys(): void {
  memoryKeys.clear()
  try {
    for (let i = localStorage.length - 1; i >= 0; i -= 1) {
      const key = localStorage.key(i)
      if (key?.startsWith(`${STORAGE_PREFIX}:`)) localStorage.removeItem(key)
    }
  } catch {
    // In-memory keys are already cleared.
  }
}
