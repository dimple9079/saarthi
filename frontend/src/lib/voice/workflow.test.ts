import { afterEach, describe, expect, it } from 'vitest'
import {
  WORKFLOW_COMPLETE_EVENT,
  advanceWorkflow,
  clearWorkflow,
  describeWorkflowStep,
  detectWorkflowSteps,
  emitWorkflowStepComplete,
  getActiveWorkflow,
  isAdvanceWorkflowCommand,
  isStayHereCommand,
  peekNextWorkflowStep,
  startWorkflow,
  workflowRoute,
} from './workflow'

describe('learning workflow state and natural detection', () => {
  afterEach(() => clearWorkflow())

  it('detects multi-step English, Hinglish, and Hindi requests in order', () => {
    expect(detectWorkflowSteps('revise motion and then start practice')).toEqual(['open_topic', 'open_practice'])
    expect(detectWorkflowSteps('padho aur practice karke test do')).toEqual([
      'open_topic',
      'open_practice',
      'open_assessment',
    ])
    expect(detectWorkflowSteps('practice then assessment then progress')).toEqual([
      'open_practice',
      'open_assessment',
      'progress',
    ])
    expect(detectWorkflowSteps('only practice')).toEqual([])
    expect(detectWorkflowSteps('No not practice, take me to the assessment for this topic')).toEqual([])
  })

  it('filters out unsafe steps and advances Lesson -> Practice -> Assessment -> Progress', () => {
    const wf = startWorkflow(7, 'Motion', ['open_topic', 'submit', 'open_practice', 'logout', 'open_assessment', 'progress'])
    expect(wf?.steps).toEqual(['open_topic', 'open_practice', 'open_assessment', 'progress'])
    expect(workflowRoute('open_topic', 7)).toBe('/topics/7')
    expect(workflowRoute('open_practice', 7)).toBe('/topics/7/practice')
    expect(workflowRoute('open_assessment', 7)).toBe('/topics/7/assessment')
    expect(workflowRoute('progress', 7)).toBe('/progress')

    const s2 = advanceWorkflow()
    expect(s2?.step).toBe('open_practice')
    expect(s2?.isLast).toBe(false)

    const s3 = advanceWorkflow()
    expect(s3?.step).toBe('open_assessment')

    const s4 = advanceWorkflow()
    expect(s4?.step).toBe('progress')
    expect(s4?.isLast).toBe(true)

    expect(advanceWorkflow()).toBeNull()
    expect(getActiveWorkflow()).toBeNull()
  })

  it('recognizes workflow advance commands and builds localized prompts', () => {
    expect(isAdvanceWorkflowCommand('next step')).toBe(true)
    expect(isAdvanceWorkflowCommand('aage badho')).toBe(true)
    expect(isAdvanceWorkflowCommand('hello world')).toBe(false)

    expect(describeWorkflowStep('open_practice', 1, 3, 'Motion', 'en')).toMatch(/Step 2 of 3.*practice.*next step/i)
    expect(describeWorkflowStep('open_assessment', 2, 3, 'Motion', 'hinglish')).toMatch(/Step 3\/3.*assessment/i)
  })

  it('supports interruptible auto-advance peek, stay-here commands, and completion events', () => {
    startWorkflow(12, 'Ohms Law', ['open_topic', 'open_practice', 'open_assessment'])
    const upcoming = peekNextWorkflowStep()
    expect(upcoming?.step).toBe('open_practice')
    expect(upcoming?.nextIndex).toBe(1)
    // Peeking must not mutate active workflow index.
    expect(getActiveWorkflow()?.currentIndex).toBe(0)

    expect(isStayHereCommand('stop')).toBe(true)
    expect(isStayHereCommand('ruko')).toBe(true)
    expect(isStayHereCommand('stay here')).toBe(true)
    expect(isStayHereCommand('open physics')).toBe(false)

    let received: { step?: string; topicId?: number } | null = null
    const handler = (e: Event) => {
      received = (e as CustomEvent<{ step?: string; topicId?: number }>).detail
    }
    window.addEventListener(WORKFLOW_COMPLETE_EVENT, handler)
    try {
      emitWorkflowStepComplete('open_topic', 12)
      expect(received).toEqual({ step: 'open_topic', topicId: 12 })
    } finally {
      window.removeEventListener(WORKFLOW_COMPLETE_EVENT, handler)
    }
  })
})
