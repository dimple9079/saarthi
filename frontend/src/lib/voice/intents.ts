/**
 * Deterministic, rule-based command understanding for English, Hindi (Devanagari) and Hinglish.
 * No LLM is involved: each command maps to an intent by keyword matching, so navigation is fast,
 * offline and predictable. The same parser serves typed commands and speech-recognition transcripts.
 */
export type SubjectSlug = 'physics' | 'chemistry' | 'biology' | 'mathematics'

export type Intent =
  | { type: 'dashboard' }
  | { type: 'settings' }
  | { type: 'open_subject'; subject: SubjectSlug; classLevel: 11 | 12 | null }
  | { type: 'open_topic'; query: string }
  | { type: 'practice' }
  | { type: 'assessment' }
  | { type: 'ask_teacher' }
  | { type: 'next_question' }
  | { type: 'previous_question' }
  | { type: 'next_topic' }
  | { type: 'previous_topic' }
  | { type: 'repeat' }
  | { type: 'check_answer' }
  | { type: 'submit' }
  | { type: 'go_back' }
  | { type: 'help' }
  | { type: 'yes' }
  | { type: 'no' }
  | { type: 'stop_speaking' }
  | { type: 'pause_speaking' }
  | { type: 'resume_speaking' }
  | { type: 'unknown'; text: string }

/** Lower-case, strip punctuation (keeping Devanagari), collapse spaces. */
export function normalise(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const has = (t: string, words: string[]) => words.some((w) => new RegExp(`(^|\\s)${w}(\\s|$)`, 'u').test(t))

const SUBJECTS: Record<SubjectSlug, string[]> = {
  physics: ['physics', 'fizics', 'phisics', 'भौतिकी', 'भौतिक विज्ञान', 'फिजिक्स'],
  chemistry: ['chemistry', 'केमिस्ट्री', 'रसायन', 'रसायन विज्ञान', 'rasayan'],
  biology: ['biology', 'bio', 'जीव विज्ञान', 'बायोलॉजी', 'jeev vigyan'],
  mathematics: ['mathematics', 'maths', 'math', 'गणित', 'मैथ्स', 'ganit'],
}

const NEXT = ['next', 'agla', 'agle', 'agli', 'aage', 'अगला', 'अगले', 'अगली', 'आगे']
const PREV = ['previous', 'pichla', 'pichle', 'pichli', 'peeche', 'piche', 'पिछला', 'पिछले', 'पिछली', 'पीछे']
const QUESTION = ['question', 'sawal', 'sawaal', 'savaal', 'prashn', 'prashna', 'सवाल', 'प्रश्न']
const TOPIC = ['topic', 'lesson', 'paath', 'टॉपिक', 'पाठ', 'विषय']
const OPEN = ['open', 'go to', 'show', 'kholo', 'khol do', 'dikhao', 'chalo', 'le chalo', 'jao', 'खोलो', 'दिखाओ', 'चलो', 'जाओ', 'पर जाओ']
const FILLER = [
  'please', 'the', 'a', 'an', 'to', 'me', 'open', 'go', 'show', 'start', 'topic', 'lesson', 'kholo', 'khol', 'do', 'dikhao', 'chalo',
  'now', 'yes', 'haan', 'abhi', 'wala', 'wali', 'vala', 'ka', 'ki', 'ke', 'par', 'pe', 'jao', 'karo', 'please', 'mujhe', 'about', 'on',
  'खोलो', 'दिखाओ', 'वाला', 'वाली', 'का', 'की', 'के', 'पर', 'जाओ', 'टॉपिक', 'पाठ', 'मुझे',
]

export function parseCommand(raw: string): Intent {
  const t = normalise(raw)
  if (!t) return { type: 'unknown', text: raw }

  // Confirmation answers and speech controls are checked first; they are short and unambiguous.
  if (t.split(' ').length <= 3) {
    if (has(t, ['yes', 'yeah', 'yep', 'confirm', 'haan', 'han', 'haa', 'haanji', 'haan ji', 'ji haan', 'theek hai', 'thik hai', 'हाँ', 'हां', 'हाँ जी', 'जी हाँ', 'ठीक है'])) return { type: 'yes' }
    if (has(t, ['no', 'nope', 'cancel', 'nahi', 'nahin', 'mat karo', 'नहीं', 'ना', 'रद्द'])) return { type: 'no' }
  }
  if (has(t, ['stop', 'stop speaking', 'quiet', 'chup', 'bas', 'band karo', 'बंद करो', 'चुप', 'बस'])) return { type: 'stop_speaking' }
  if (has(t, ['pause', 'ruko', 'roko', 'रुको', 'रोको'])) return { type: 'pause_speaking' }
  if (has(t, ['resume', 'continue', 'jari rakho', 'jaari rakho', 'जारी रखो'])) return { type: 'resume_speaking' }

  if (has(t, ['help', 'madad', 'sahayata', 'commands', 'मदद', 'सहायता']) || t.includes('what can i say') || t.includes('kya bol sakta'))
    return { type: 'help' }
  if (has(t, ['repeat', 'again', 'dobara', 'dubara', 'phir se', 'fir se', 'firse', 'दोबारा', 'फिर से', 'दुबारा']) || t.includes('say that again'))
    return { type: 'repeat' }
  if (has(t, ['submit', 'jama', 'जमा', 'सबमिट']) || t.includes('finish test') || t.includes('finish assessment')) return { type: 'submit' }
  if (has(t, ['check', 'jaancho', 'jancho', 'जाँचो', 'जांचो', 'चेक']) && !has(t, SUBJECTS.chemistry)) return { type: 'check_answer' }

  if (has(t, NEXT) && has(t, QUESTION)) return { type: 'next_question' }
  if (has(t, PREV) && has(t, QUESTION)) return { type: 'previous_question' }
  if (has(t, NEXT) && has(t, TOPIC)) return { type: 'next_topic' }
  if (has(t, PREV) && has(t, TOPIC)) return { type: 'previous_topic' }

  // A bare "next" / "agla" / "पिछला" means the next or previous question.
  if (t.split(' ').length <= 2 && has(t, NEXT)) return { type: 'next_question' }
  if (t.split(' ').length <= 2 && has(t, PREV)) return { type: 'previous_question' }

  if (has(t, ['practice', 'practise', 'abhyas', 'abhyaas', 'अभ्यास', 'प्रैक्टिस'])) return { type: 'practice' }
  if (has(t, ['assessment', 'test', 'quiz', 'exam', 'pariksha', 'parikshan', 'टेस्ट', 'परीक्षा', 'मूल्यांकन'])) return { type: 'assessment' }
  if (has(t, ['ai teacher', 'teacher', 'ask', 'poochna', 'puchna', 'poocho', 'pucho', 'शिक्षक', 'टीचर', 'पूछो', 'पूछना'])) return { type: 'ask_teacher' }
  if (has(t, ['dashboard', 'home', 'ghar', 'डैशबोर्ड', 'होम'])) return { type: 'dashboard' }
  if (has(t, ['settings', 'setting', 'preferences', 'सेटिंग', 'सेटिंग्स'])) return { type: 'settings' }
  if (has(t, ['back', 'go back', 'wapas', 'vapas', 'वापस'])) return { type: 'go_back' }

  for (const [slug, names] of Object.entries(SUBJECTS) as [SubjectSlug, string[]][]) {
    if (has(t, names)) {
      const rest = stripWords(t, [...names, ...FILLER, 'class', '11', '12', 'xi', 'xii', 'eleven', 'twelve', 'gyarah', 'barah', 'कक्षा', 'ग्यारह', 'बारह'])
      // "physics kholo" opens the subject; "open acceleration physics" is treated as a topic request.
      if (!rest) return { type: 'open_subject', subject: slug, classLevel: classFrom(t) }
    }
  }

  const query = stripWords(t, [...FILLER, ...OPEN])
  if (query && (has(t, OPEN) || has(t, TOPIC))) return { type: 'open_topic', query }
  return { type: 'unknown', text: raw }
}

function classFrom(t: string): 11 | 12 | null {
  if (has(t, ['11', 'xi', 'eleven', 'gyarah', 'ग्यारह', '११'])) return 11
  if (has(t, ['12', 'xii', 'twelve', 'barah', 'बारह', '१२'])) return 12
  return null
}

function stripWords(t: string, words: string[]): string {
  let out = ` ${t} `
  for (const w of [...words].sort((a, b) => b.length - a.length)) out = out.replace(new RegExp(`\\s${w}(?=\\s)`, 'gu'), ' ')
  return out.replace(/\s+/g, ' ').trim()
}

export interface TopicRef { id: number; title: string; title_hi: string | null }

/** All topics tied for the best word-overlap score with a spoken/typed query (English and Hindi titles). */
export function matchTopics<T extends TopicRef>(query: string, topics: T[]): T[] {
  const q = normalise(query).split(' ').filter((w) => w.length > 1)
  if (!q.length) return []
  let best: T[] = []
  let bestScore = 0
  for (const tp of topics) {
    const words = new Set(normalise(`${tp.title} ${tp.title_hi ?? ''}`).split(' '))
    let score = 0
    for (const w of q) if (words.has(w) || [...words].some((x) => x.length > 3 && (x.startsWith(w) || w.startsWith(x)))) score++
    const ratio = score / q.length
    if (ratio > bestScore) { bestScore = ratio; best = [tp] }
    else if (ratio === bestScore && ratio > 0) best.push(tp)
  }
  return bestScore >= 0.5 ? best : []
}

/** The single best topic, or null when nothing matches or the match is ambiguous. */
export function matchTopic<T extends TopicRef>(query: string, topics: T[]): T | null {
  const m = matchTopics(query, topics)
  return m.length === 1 ? m[0] : null
}
