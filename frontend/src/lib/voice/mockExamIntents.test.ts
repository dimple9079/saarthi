import { describe, expect, it } from 'vitest'
import { parseCommand } from './intents'

describe('mock exam voice intents', () => {
  it('parses opening mock exams', () => {
    expect(parseCommand('open mock exams').type).toBe('open_exams')
    expect(parseCommand('mock exams').type).toBe('open_exams')
  })

  it('parses creating a mock exam with optional subject', () => {
    expect(parseCommand('create a mock exam for physics')).toEqual({
      type: 'create_mock_exam',
      subject: 'physics',
    })
    expect(parseCommand('start a mock exam for selected chapters')).toEqual({
      type: 'create_mock_exam',
    })
  })

  it('parses resuming an exam', () => {
    expect(parseCommand('resume my exam').type).toBe('resume_mock_exam')
    expect(parseCommand('continue my mock exam').type).toBe('resume_mock_exam')
  })

  it('parses remaining time queries', () => {
    expect(parseCommand('how much time is remaining').type).toBe('exam_time_remaining')
    expect(parseCommand('kitna samay bacha hai').type).toBe('exam_time_remaining')
  })

  it('parses exam status and readiness queries', () => {
    expect(parseCommand('what is my exam status').type).toBe('exam_status')
    expect(parseCommand('am i ready for my next exam').type).toBe('exam_status')
  })

  it('routes exam submission to the confirmation-gated submit intent', () => {
    expect(parseCommand('submit my exam').type).toBe('submit')
    expect(parseCommand('finish exam').type).toBe('submit')
  })
})
