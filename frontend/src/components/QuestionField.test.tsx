import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import type { Question } from '../lib/types'
import type { VoiceLang } from '../lib/voice/messages'
import { QuestionAnswerReview } from './QuestionAnswerReview'
import { useAnswerConfirmation } from '../lib/voice/useAnswerConfirmation'
import { QuestionField } from './QuestionField'

afterEach(cleanup)

const mcq: Question = {
  id: 21, order: 1, qtype: 'mcq', prompt: 'Which quantity is a vector?',
  options: [{ id: 'a', text: 'Speed' }, { id: 'b', text: 'Velocity' }], unit: null,
}
const numeric: Question = {
  id: 22, order: 1, qtype: 'numeric', prompt: 'What is the displacement?',
  options: null, unit: 'm',
}
const shortAnswer: Question = {
  id: 23, order: 1, qtype: 'short_answer', prompt: 'Name the process.',
  options: null, unit: null,
}

function Harness({ question, language = 'en' }: { question: Question; language?: VoiceLang }) {
  const [value, setValue] = useState('')
  const [feedback, setFeedback] = useState('')
  const confirmation = useAnswerConfirmation([question], language)
  const spoken = question.qtype === 'mcq' ? 'B' : question.qtype === 'numeric' ? 'negative two point five' : 'photo synthesis'
  return (
    <>
      <button onClick={() => setFeedback(confirmation.propose(0, spoken, question.qtype === 'mcq'))}>Dictate</button>
      <li id={`practice-item-${question.order - 1}`} tabIndex={-1}>
        <QuestionField q={question} value={value} onChange={setValue} idPrefix="practice" number={question.order} />
      </li>
      {confirmation.pending && (
        <QuestionAnswerReview
          candidate={confirmation.pending}
          onConfirm={() => confirmation.confirm()}
          onEdit={() => confirmation.cancel()}
          onCancel={() => confirmation.cancel()}
        />
      )}
      <button onClick={() => setFeedback(confirmation.correct('photosynthesis'))}>Correct candidate</button>
      <output>{value}</output>
      <output aria-label="Voice response">{feedback}</output>
    </>
  )
}

describe('QuestionField voice answers', () => {
  it('accepts only the matching targeted MCQ answer', () => {
    render(<Harness question={mcq} />)
    fireEvent(window, new CustomEvent('saarthi:voice-answer', { detail: { option: 'a', questionId: 99 } }))
    expect(screen.getByRole('radio', { name: 'Speed' })).not.toBeChecked()
    expect(screen.getByRole('radio', { name: 'Velocity' })).not.toBeChecked()
    fireEvent(window, new CustomEvent('saarthi:voice-answer', { detail: { option: 'b', questionId: mcq.id } }))
    expect(screen.getByRole('radio', { name: 'Velocity' })).toBeChecked()
  })

  it('converts negative decimal speech into a numeric response', () => {
    render(<Harness question={numeric} />)
    fireEvent.click(screen.getByRole('button', { name: 'Dictate' }))
    expect(screen.getByRole('textbox', { name: /Your answer/ })).toHaveValue('')
    expect(screen.getByRole('group', { name: /question 1/i })).toHaveTextContent('I heard: -2.5')
    fireEvent.click(screen.getByRole('button', { name: 'Confirm heard answer' }))
    expect(screen.getByText('-2.5')).toBeInTheDocument()
  })

  it('maps a spoken MCQ option to its targeted radio choice', () => {
    render(<Harness question={mcq} />)
    fireEvent.click(screen.getByRole('button', { name: 'Dictate' }))
    expect(screen.getByRole('radio', { name: 'Velocity' })).not.toBeChecked()
    fireEvent.click(screen.getByRole('button', { name: 'Confirm heard answer' }))
    expect(screen.getByRole('radio', { name: 'Velocity' })).toBeChecked()
  })

  it('requires confirmation and supports correction before accepting short speech', () => {
    render(<Harness question={shortAnswer} />)
    fireEvent.click(screen.getByRole('button', { name: 'Dictate' }))
    expect(screen.getByRole('textbox', { name: 'Your short answer' })).toHaveValue('')
    expect(screen.getByRole('group', { name: /question 1/i })).toHaveTextContent('I heard: photo synthesis')
    fireEvent.click(screen.getByRole('button', { name: 'Correct candidate' }))
    expect(screen.getByRole('textbox', { name: 'Your short answer' })).toHaveValue('')
    expect(screen.getByRole('group', { name: /question 1/i })).toHaveTextContent('I heard: photosynthesis')
    fireEvent.click(screen.getByRole('button', { name: 'Confirm heard answer' }))
    expect(screen.getByRole('textbox', { name: 'Your short answer' })).toHaveValue('photosynthesis')
  })

  it('speaks answer confirmation instructions in the selected response language', () => {
    render(<Harness question={shortAnswer} language="hi" />)
    fireEvent.click(screen.getByRole('button', { name: 'Dictate' }))
    expect(screen.getByLabelText('Voice response')).toHaveTextContent('दर्ज कर दूँ')
    expect(screen.getByLabelText('Voice response')).toHaveTextContent('प्रश्न 1')
  })
})
