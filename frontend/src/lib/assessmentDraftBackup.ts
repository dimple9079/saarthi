/**
 * Device-local backup of assessment answers that have not reached the server yet (for example while the
 * network is down). It is only a safety net: the server draft stays authoritative, and a backup is used only
 * when it was made on top of the same server draft version that is being restored.
 */
const PREFIX = 'saarthi-assessment-draft'

export interface DraftBackup { answers: Record<number, string>; baseVersion: number | null; savedAt: number }

const key = (userId: number, topicId: number) => `${PREFIX}:${userId}:${topicId}`

export function readDraftBackup(userId: number, topicId: number): DraftBackup | null {
  try {
    const raw = localStorage.getItem(key(userId, topicId))
    if (!raw) return null
    const parsed = JSON.parse(raw) as DraftBackup
    if (!parsed || typeof parsed !== 'object' || typeof parsed.answers !== 'object' || parsed.answers === null) return null
    const answers: Record<number, string> = {}
    for (const [k, v] of Object.entries(parsed.answers)) {
      if (/^\d+$/.test(k) && typeof v === 'string') answers[Number(k)] = v.slice(0, 500)
    }
    return { answers, baseVersion: typeof parsed.baseVersion === 'number' ? parsed.baseVersion : null, savedAt: Number(parsed.savedAt) || 0 }
  } catch {
    return null
  }
}

export function writeDraftBackup(userId: number, topicId: number, answers: Record<number, string>, baseVersion: number | null) {
  try {
    localStorage.setItem(key(userId, topicId), JSON.stringify({ answers, baseVersion, savedAt: Date.now() }))
  } catch {
    /* Storage full or disabled: the server draft is still the primary copy. */
  }
}

export function clearDraftBackup(userId: number, topicId: number) {
  try {
    localStorage.removeItem(key(userId, topicId))
  } catch {
    /* ignore */
  }
}

const same = (a: Record<number, string>, b: Record<number, string>) => {
  const ka = Object.keys(a).filter((k) => a[Number(k)]?.trim())
  const kb = Object.keys(b).filter((k) => b[Number(k)]?.trim())
  return ka.length === kb.length && ka.every((k) => a[Number(k)] === b[Number(k)])
}

/**
 * Decide what to show after loading the server draft: unsaved local answers win only when they were based on
 * exactly this server version; otherwise the server copy wins (another session saved more recently).
 */
export function mergeRestoredDraft(server: { answers: Record<number, string>; version: number | null }, backup: DraftBackup | null) {
  if (backup && backup.baseVersion === server.version && !same(backup.answers, server.answers)) {
    return { answers: backup.answers, restoredUnsaved: true }
  }
  return { answers: server.answers, restoredUnsaved: false }
}

/** Remove every device-local answer backup (on sign-out, so answers are not left on a shared computer). */
export function clearAllDraftBackups() {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(`${PREFIX}:`)) localStorage.removeItem(k)
  } catch { /* storage unavailable */ }
}
