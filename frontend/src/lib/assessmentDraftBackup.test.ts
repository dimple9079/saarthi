import { beforeEach, describe, expect, it } from 'vitest'
import { clearAllDraftBackups, clearDraftBackup, mergeRestoredDraft, readDraftBackup, writeDraftBackup } from './assessmentDraftBackup'

beforeEach(() => localStorage.clear())

describe('assessment draft backup', () => {
  it('round-trips answers per user and topic and can be cleared', () => {
    writeDraftBackup(1, 7, { 10: 'b', 11: '12' }, 3)
    expect(readDraftBackup(1, 7)).toMatchObject({ answers: { 10: 'b', 11: '12' }, baseVersion: 3 })
    expect(readDraftBackup(2, 7)).toBeNull()
    clearDraftBackup(1, 7)
    expect(readDraftBackup(1, 7)).toBeNull()
  })
  it('ignores corrupt storage', () => {
    localStorage.setItem('saarthi-assessment-draft:1:7', '{not json')
    expect(readDraftBackup(1, 7)).toBeNull()
  })
  it('uses unsaved local answers only when based on the same server version', () => {
    const backup = { answers: { 10: 'c' }, baseVersion: 2, savedAt: 1 }
    expect(mergeRestoredDraft({ answers: { 10: 'a' }, version: 2 }, backup)).toEqual({ answers: { 10: 'c' }, restoredUnsaved: true })
    expect(mergeRestoredDraft({ answers: { 10: 'a' }, version: 3 }, backup)).toEqual({ answers: { 10: 'a' }, restoredUnsaved: false })
    expect(mergeRestoredDraft({ answers: { 10: 'c' }, version: 2 }, backup)).toEqual({ answers: { 10: 'c' }, restoredUnsaved: false })
    expect(mergeRestoredDraft({ answers: {}, version: null }, { answers: { 10: 'd' }, baseVersion: null, savedAt: 1 })).toEqual({ answers: { 10: 'd' }, restoredUnsaved: true })
  })
  it('clears every backup on sign-out but leaves other storage alone', () => {
    writeDraftBackup(1, 7, { 10: 'b' }, 1)
    writeDraftBackup(2, 8, { 11: 'c' }, null)
    localStorage.setItem('saarthi-theme', 'dark')
    clearAllDraftBackups()
    expect(readDraftBackup(1, 7)).toBeNull()
    expect(readDraftBackup(2, 8)).toBeNull()
    expect(localStorage.getItem('saarthi-theme')).toBe('dark')
  })
})
