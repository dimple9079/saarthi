import { describe, expect, it } from 'vitest'
import { parseCommand } from './intents'

describe('natural conversation intents', () => {
  it('pauses and invites a doubt when the student interrupts with a question', () => {
    expect(parseCommand('Ruko, mera ek doubt hai.')).toEqual({ type: 'pause_and_ask' })
    expect(parseCommand('Pause, I have a question')).toEqual({ type: 'pause_and_ask' })
    expect(parseCommand('Wait, mera sawal hai')).toEqual({ type: 'pause_and_ask' })
    expect(parseCommand('रुको, मुझे समझ नहीं आया')).toEqual({ type: 'pause_and_ask' })
  })

  it('keeps bare pause as pause_speaking', () => {
    expect(parseCommand('ruko')).toEqual({ type: 'pause_speaking' })
    expect(parseCommand('pause')).toEqual({ type: 'pause_speaking' })
  })

  it('resumes from where the student stopped', () => {
    expect(parseCommand('Ab wahi se continue karo.')).toEqual({ type: 'resume_speaking' })
  })

  it('goes back to the previous question deterministically', () => {
    expect(parseCommand('Previous question par wapas jao.')).toEqual({ type: 'previous_question' })
  })

  it('opens Braille and tactile formats deterministically', () => {
    expect(parseCommand('open braille formats')).toEqual({ type: 'formats' })
    expect(parseCommand('tactile diagrams')).toEqual({ type: 'formats' })
    expect(parseCommand('ब्रेल फाइल')).toEqual({ type: 'formats' })
  })

  it('defers ambiguous demonstrative references and negated corrections to the live agent', () => {
    expect(parseCommand('open that one chapter we talked about').type).toBe('unknown')
    expect(parseCommand('No not practice, take me to the assessment for this topic').type).toBe('unknown')
    expect(parseCommand('wo wala topic khol do').type).toBe('unknown')
  })
})
