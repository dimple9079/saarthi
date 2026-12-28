import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { useQuestionCursor } from './useQuestionCursor'

afterEach(cleanup)

function Harness() {
  const cursor = useQuestionCursor(2, 'test')
  const [reply, setReply] = useState('')
  return (
    <>
      <button onClick={() => setReply(cursor.next())}>Next</button>
      <button onClick={() => setReply(cursor.previous())}>Previous</button>
      <button onClick={() => setReply(cursor.itemText())}>Repeat</button>
      <div id="test-item-0" tabIndex={-1} onFocus={cursor.onFocusItem(0)}>Question 1: Displacement</div>
      <div id="test-item-1" tabIndex={-1} onFocus={cursor.onFocusItem(1)}>Question 2: Velocity</div>
      <p data-testid="reply">{reply}</p>
    </>
  )
}

describe('useQuestionCursor', () => {
  it('starts on question one, reads each focused question, and stops at the last', () => {
    render(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(document.activeElement).toBe(document.getElementById('test-item-0'))
    expect(screen.getByTestId('reply')).toHaveTextContent('Question 1: Displacement')
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(document.activeElement).toBe(document.getElementById('test-item-1'))
    expect(screen.getByTestId('reply')).toHaveTextContent('Question 2: Velocity')
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByTestId('reply')).toHaveTextContent('last question')
  })

  it('repeats the first question before focus and reads the first on previous', () => {
    render(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: 'Repeat' }))
    expect(screen.getByTestId('reply')).toHaveTextContent('Question 1: Displacement')
    fireEvent.click(screen.getByRole('button', { name: 'Previous' }))
    expect(document.activeElement).toBe(document.getElementById('test-item-0'))
    expect(screen.getByTestId('reply')).toHaveTextContent('first question')
  })
})
