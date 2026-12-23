import { describe, expect, it } from 'vitest'
import { matchTopic, matchTopics, parseCommand } from './intents'

const cases: [string, ReturnType<typeof parseCommand>['type'], Record<string, unknown>?][] = [
  // English
  ['Open physics', 'open_subject', { subject: 'physics', classLevel: null }],
  ['open class 12 biology', 'open_subject', { subject: 'biology', classLevel: 12 }],
  ['go to dashboard', 'dashboard'],
  ['start practice', 'practice'],
  ['start the assessment', 'assessment'],
  ['next question', 'next_question'],
  ['previous question', 'previous_question'],
  ['next', 'next_question'],
  ['next topic', 'next_topic'],
  ['repeat that', 'repeat'],
  ['check answer', 'check_answer'],
  ['submit', 'submit'],
  ['ask the teacher', 'ask_teacher'],
  ['go back', 'go_back'],
  ['help', 'help'],
  ['open acceleration', 'open_topic', { query: 'acceleration' }],
  // Confirmation answers and speech control (English, Roman Hindi, Devanagari)
  ['yes', 'yes'], ['haan', 'yes'], ['haan ji', 'yes'], ['हाँ', 'yes'], ['theek hai', 'yes'], ['haan submit karo', 'yes'],
  ['no', 'no'], ['nahi', 'no'], ['नहीं', 'no'], ['cancel', 'no'],
  ['stop', 'stop_speaking'], ['bas', 'stop_speaking'], ['चुप', 'stop_speaking'], ['band karo', 'stop_speaking'],
  ['pause', 'pause_speaking'], ['ruko', 'pause_speaking'], ['रुको', 'pause_speaking'],
  ['resume', 'resume_speaking'], ['jari rakho', 'resume_speaking'], ['जारी रखो', 'resume_speaking'],
  ['submit karo', 'submit'], ['test jama karo', 'submit'], ['टेस्ट जमा करो', 'submit'],
  ['dobara bolo', 'repeat'], ['phir se', 'repeat'],
  ['agle sawal par jao', 'next_question'], ['pichle prashn', 'previous_question'],
  ['dashboard pe chalo', 'dashboard'], ['vapas jao', 'go_back'],
  ['biology class 12 kholo', 'open_subject', { subject: 'biology', classLevel: 12 }],
  ['ganit kholo', 'open_subject', { subject: 'mathematics' }],
  ['acceleration wala topic kholo', 'open_topic', { query: 'acceleration' }],
  ['yes please open physics now', 'open_subject'],
  // Hinglish
  ['physics kholo', 'open_subject', { subject: 'physics' }],
  ['maths kholo', 'open_subject', { subject: 'mathematics' }],
  ['chemistry kholo', 'open_subject', { subject: 'chemistry' }],
  ['practice shuru karo', 'practice'],
  ['test shuru karo', 'assessment'],
  ['agla sawal', 'next_question'],
  ['pichla sawal', 'previous_question'],
  ['agla topic', 'next_topic'],
  ['dobara bolo', 'repeat'],
  ['phir se samjhao', 'repeat'],
  ['submit kar do', 'submit'],
  ['jama karo', 'submit'],
  ['teacher se poocho', 'ask_teacher'],
  ['wapas jao', 'go_back'],
  ['dihybrid cross kholo', 'open_topic', { query: 'dihybrid cross' }],
  // Hindi (Devanagari)
  ['भौतिकी खोलो', 'open_subject', { subject: 'physics' }],
  ['गणित खोलो', 'open_subject', { subject: 'mathematics' }],
  ['अगला प्रश्न', 'next_question'],
  ['पिछला प्रश्न।', 'previous_question'],
  ['दोबारा बोलिए', 'repeat'],
  ['जमा करो', 'submit'],
  ['अभ्यास शुरू करो', 'practice'],
  ['त्वरण खोलो', 'open_topic', { query: 'त्वरण' }],
  // Not commands
  ['what is the colour of the sky', 'unknown'],
  ['', 'unknown'],
]

describe('parseCommand', () => {
  it.each(cases)('%s → %s', (text, type, extra) => {
    const r = parseCommand(text)
    expect(r.type).toBe(type)
    if (extra) expect(r).toMatchObject(extra)
  })
})

describe('matchTopic', () => {
  const topics = [
    { id: 1, title: 'Position and displacement', title_hi: 'स्थिति और विस्थापन' },
    { id: 3, title: 'Acceleration', title_hi: 'त्वरण' },
    { id: 7, title: 'Dihybrid cross', title_hi: 'द्विसंकर क्रॉस' },
    { id: 6, title: "Mendel's monohybrid cross", title_hi: 'मेंडल का एकसंकर क्रॉस' },
    { id: 9, title: 'Determinants and their properties', title_hi: 'सारणिक और उनके गुणधर्म' },
  ]
  it('matches English, Hindi and partial titles', () => {
    expect(matchTopic('acceleration', topics)?.id).toBe(3)
    expect(matchTopic('त्वरण', topics)?.id).toBe(3)
    expect(matchTopic('dihybrid cross', topics)?.id).toBe(7)
    expect(matchTopic('monohybrid', topics)?.id).toBe(6)
    expect(matchTopic('determinants', topics)?.id).toBe(9)
    expect(matchTopic('displacement', topics)?.id).toBe(1)
  })
  it('returns null for unrelated queries', () => {
    expect(matchTopic('photosynthesis', topics)).toBeNull()
  })
})

describe('ambiguous topic requests', () => {
  const topics = [
    { id: 6, title: "Mendel's monohybrid cross", title_hi: null },
    { id: 7, title: 'Dihybrid cross', title_hi: null },
    { id: 3, title: 'Acceleration', title_hi: null },
  ]
  it('returns every tied topic so the user can be asked to choose', () => {
    expect(matchTopics('cross', topics).map((t) => t.id).sort()).toEqual([6, 7])
    expect(matchTopic('cross', topics)).toBeNull()
  })
  it('still resolves a specific name', () => {
    expect(matchTopic('dihybrid cross', topics)?.id).toBe(7)
  })
})

