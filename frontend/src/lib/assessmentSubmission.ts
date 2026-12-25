const STORAGE_PREFIX = 'saarthi-assessment-submission'
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function storageKey(userId: number, topicId: number) {
  return `${STORAGE_PREFIX}:${userId}:${topicId}`
}

function newKey() {
  return crypto.randomUUID()
}

export function getAssessmentSubmissionKey(userId: number, topicId: number): string {
  const key = storageKey(userId, topicId)
  let current: string | null
  try {
    current = localStorage.getItem(key)
  } catch {
    throw new Error('Browser storage is unavailable. Enable site storage before submitting an assessment.')
  }
  if (current && UUID_PATTERN.test(current)) return current
  return storeNewAssessmentSubmissionKey(userId, topicId)
}

export function storeNewAssessmentSubmissionKey(userId: number, topicId: number): string {
  const fresh = newKey()
  try {
    localStorage.setItem(storageKey(userId, topicId), fresh)
  } catch {
    throw new Error('Browser storage is unavailable. Enable site storage before submitting an assessment.')
  }
  return fresh
}

export function clearAssessmentSubmissionKey(userId: number, topicId: number): void {
  try {
    localStorage.removeItem(storageKey(userId, topicId))
  } catch {
    throw new Error('Could not clear the saved assessment submission key. Your result is safe, but retake is paused.')
  }
}
