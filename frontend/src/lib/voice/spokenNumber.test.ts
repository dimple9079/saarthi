import { describe, expect, it } from 'vitest'
import { parseSpokenNumber } from './spokenNumber'

describe('parseSpokenNumber', () => {
  it.each([
    ['-2.5', '-2.5'],
    ['negative two point five', '-2.5'],
    ['minus 2.5', '-2.5'],
    ['twenty five', '25'],
    ['one hundred and twenty', '120'],
    ['minus 2 decimal 5', '-2.5'],
    ['दो दशमलव पांच', '2.5'],
    ['पच्चीस', '25'],
    ['इक्यावन', '51'],
    ['बानवे', '92'],
    ['पाच दशांश दोन', '5.2'],
    ['माइनस दो दशमलव पांच', '-2.5'],
    ['उणे दोन दशांश पाच', '-2.5'],
    ['पंचवीस', '25'],
    ['पन्नास', '50'],
    ['do point paanch', '2.5'],
    ['answer is zero point two five', '0.25'],
  ])('converts %s to %s', (spoken, expected) => {
    expect(parseSpokenNumber(spoken)).toBe(expected)
  })

  it('rejects speech that cannot safely be interpreted as a number', () => {
    expect(parseSpokenNumber('about five meters')).toBeNull()
    expect(parseSpokenNumber('point five')).toBeNull()
  })
})
