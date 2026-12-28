import { beforeEach, describe, expect, it } from 'vitest'
import {
  clearAllLessonPositionBackups,
  clearLessonPositionBackup,
  readLessonPositionBackup,
  saveLessonPositionBackup,
} from './lessonPositionBackup'

describe('lesson position recovery backup', () => {
  beforeEach(() => localStorage.clear())

  it('stores and restores the latest section independently per student and topic', () => {
    expect(saveLessonPositionBackup(7, 12, 3)).toBe(true)
    expect(readLessonPositionBackup(7, 12)?.section_index).toBe(3)
    expect(readLessonPositionBackup(8, 12)).toBeNull()
    expect(readLessonPositionBackup(7, 13)).toBeNull()
  })

  it('replaces older local position and clears only the matching backup', () => {
    saveLessonPositionBackup(7, 12, 2)
    saveLessonPositionBackup(7, 12, -1)
    expect(readLessonPositionBackup(7, 12)?.section_index).toBe(-1)
    clearLessonPositionBackup(7, 12)
    expect(readLessonPositionBackup(7, 12)).toBeNull()
  })

  it('clears all SAARTHI lesson-position backups without touching unrelated storage', () => {
    localStorage.setItem('keep-me', 'yes')
    saveLessonPositionBackup(7, 12, 1)
    saveLessonPositionBackup(8, 13, 2)
    clearAllLessonPositionBackups()
    expect(localStorage.getItem('keep-me')).toBe('yes')
    expect(localStorage.length).toBe(1)
  })
})
