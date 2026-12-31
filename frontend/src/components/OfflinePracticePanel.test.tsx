import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { AnnouncerProvider } from '../lib/a11y'
import { listPendingEvents, type OfflineSavedQuestion } from '../lib/offline'
import { OfflinePracticePanel } from './OfflinePracticePanel'

const QUESTIONS: OfflineSavedQuestion[] = [
  {
    id: 101,
    qtype: 'mcq',
    prompt: 'What is the SI unit of displacement?',
    options: [
      { id: 'a', text: 'Metre' },
      { id: 'b', text: 'Second' },
    ],
    correct_answer: 'a',
  },
  {
    id: 102,
    qtype: 'numeric',
    prompt: 'A body moves 10 m in 2 s. Find speed.',
    unit: 'm/s',
    correct_answer: '5',
    tolerance: 0.1,
  },
]

describe('OfflinePracticePanel', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('answers MCQ & numeric offline, persists drafts across remount, marks PROVISIONAL, and queues idempotent sync', () => {
    const view = render(
      <AnnouncerProvider>
        <OfflinePracticePanel userId={42} topicId={1} questions={QUESTIONS} />
      </AnnouncerProvider>,
    )

    fireEvent.click(screen.getByLabelText(/A: Metre/i))
    fireEvent.click(screen.getByRole('button', { name: /check answer \(provisional\)/i }))
    expect(screen.getByText(/PROVISIONAL \(not server-confirmed\): Correct/i)).toBeInTheDocument()
    expect(listPendingEvents(42)).toHaveLength(1)

    // Navigate to numeric question and enter draft
    fireEvent.click(screen.getByRole('button', { name: /next question/i }))
    fireEvent.change(screen.getByLabelText(/your answer/i), { target: { value: '5' } })

    // Simulate reload/remount: draft persists cleanly
    view.unmount()
    render(
      <AnnouncerProvider>
        <OfflinePracticePanel userId={42} topicId={1} questions={QUESTIONS} />
      </AnnouncerProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: /next question/i }))
    expect(screen.getByLabelText(/your answer/i)).toHaveValue('5')
    fireEvent.click(screen.getByRole('button', { name: /check answer \(provisional\)/i }))
    expect(screen.getByText(/PROVISIONAL \(not server-confirmed\): Correct/i)).toBeInTheDocument()
    expect(listPendingEvents(42)).toHaveLength(2)
  })
})
