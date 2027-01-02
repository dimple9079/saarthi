/**
 * Deterministic, rule-based command understanding for English, Hindi (Devanagari) and Hinglish.
 * No LLM is involved: each command maps to an intent by keyword matching, so navigation is fast,
 * offline and predictable. The same parser serves typed commands and speech-recognition transcripts.
 */
export type SubjectSlug = 'physics' | 'chemistry' | 'biology' | 'mathematics'

export type Intent =
  | { type: 'dashboard' }
  | { type: 'settings' }
  | { type: 'set_language'; field: 'content_language' | 'explanation_language' | 'voice_command_language' | 'voice_response_language'; value: 'en' | 'hi' | 'hinglish' | 'mr' }
  | { type: 'register' }
  | { type: 'sign_in' }
  | { type: 'use_demo' }
  | { type: 'focus_email' }
  | { type: 'focus_password' }
  | { type: 'focus_name' }
  | { type: 'focus_class' }
  | { type: 'open_subject'; subject: SubjectSlug; classLevel: 11 | 12 | null }
  | { type: 'open_topic'; query: string }
  | { type: 'list_topics' }
  | { type: 'list_subjects' }
  | { type: 'list_chapters' }
  | { type: 'open_chapter_number'; index: number }
  | { type: 'open_topic_number'; index: number }
  | { type: 'practice' }
  | { type: 'assessment' }
  | { type: 'formats' }
  | { type: 'ask_teacher' }
  | { type: 'progress' }
  | { type: 'adaptive_recommendations' }
  | { type: 'resume_last_lesson'; subject?: SubjectSlug }
  | { type: 'open_exams' }
  | { type: 'create_mock_exam'; subject?: SubjectSlug }
  | { type: 'resume_mock_exam' }
  | { type: 'exam_time_remaining' }
  | { type: 'exam_status' }
  | { type: 'open_stem'; problemType?: string }
  | { type: 'open_snap_to_stem' }
  | { type: 'snap_open_camera' }
  | { type: 'snap_capture_photo' }
  | { type: 'snap_close_camera' }
  | { type: 'open_scribe_checker' }
  | { type: 'where_am_i' }
  | { type: 'lab_set_angle'; value: number }
  | { type: 'lab_change_angle'; direction: 'up' | 'down' }
  | { type: 'lab_set_gravity'; planet: 'moon' | 'earth' }
  | { type: 'lab_set_acceleration'; value: number }
  | { type: 'lab_double_acceleration' }
  | { type: 'lab_set_initial_velocity'; value: number }
  | { type: 'start_quiz' }
  | { type: 'quiz_hint' }
  | { type: 'stop_quiz' }
  | { type: 'explain_graph' }
  | { type: 'graph_axes' }
  | { type: 'graph_next_point' }
  | { type: 'graph_prev_point' }
  | { type: 'graph_start_point' }
  | { type: 'graph_interval'; x1: number; x2: number }
  | { type: 'graph_value_at'; x: number }
  | { type: 'graph_increasing' }
  | { type: 'graph_extrema' }
  | { type: 'graph_slope' }
  | { type: 'graph_intersection' }
  | { type: 'graph_compare' }
  | { type: 'graph_simple' }
  | { type: 'math_read_all' }
  | { type: 'math_read_current' }
  | { type: 'math_explain_current' }
  | { type: 'math_where_am_i' }
  | { type: 'math_enter_role'; role: 'numerator' | 'denominator' | 'exponent' | 'subscript' | 'root' }
  | { type: 'math_enter_inside' }
  | { type: 'math_go_out' }
  | { type: 'math_next' }
  | { type: 'math_previous' }
  | { type: 'math_reset' }
  | { type: 'lab_start' }
  | { type: 'lab_components' }
  | { type: 'lab_set_voltage'; value: number }
  | { type: 'lab_scale_voltage'; factor: number }
  | { type: 'lab_set_resistance'; value: number }
  | { type: 'lab_scale_resistance'; factor: number }
  | { type: 'lab_current' }
  | { type: 'lab_compare' }
  | { type: 'lab_explain_why' }
  | { type: 'lab_repeat' }
  | { type: 'lab_quiz' }
  | { type: 'explain_simple'; language?: 'en' | 'hi' | 'hinglish' }
  | { type: 'edit_answer' }
  | { type: 'send_question' }
  | { type: 'dictate_question'; question: string }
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
  | { type: 'stop_listening' }
  | { type: 'headphone_mode'; on: boolean }
  | { type: 'read_page' }
  | { type: 'read_options' }
  | { type: 'next_heading' }
  | { type: 'previous_heading' }
  | { type: 'logout_all' }
  | { type: 'logout' }
  | { type: 'mark_complete' }
  | { type: 'pause_speaking' }
  | { type: 'pause_and_ask' }
  | { type: 'resume_speaking' }
  | { type: 'start_lesson' }
  | { type: 'resume_lesson' }
  | { type: 'next_section' }
  | { type: 'previous_section' }
  | { type: 'select_option'; option: string }
  | { type: 'dictate_answer'; answer: string }
  | { type: 'confirm_answer' }
  | { type: 'correct_answer'; answer: string }
  | { type: 'cancel_answer' }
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
  physics: ['physics', 'fizics', 'phisics', 'भौतिकी', 'भौतिक विज्ञान', 'भौतिकशास्त्र', 'फिजिक्स'],
  chemistry: ['chemistry', 'केमिस्ट्री', 'रसायन', 'रसायन विज्ञान', 'रसायनशास्त्र', 'rasayan'],
  biology: ['biology', 'bio', 'जीव विज्ञान', 'जीवशास्त्र', 'बायोलॉजी', 'jeev vigyan'],
  mathematics: ['mathematics', 'maths', 'math', 'गणित', 'मैथ्स', 'ganit'],
}

const NEXT = ['next', 'agla', 'agle', 'agli', 'aage', 'pudhcha', 'pudhil', 'अगला', 'अगले', 'अगली', 'आगे', 'पुढचा', 'पुढील']
const PREV = ['previous', 'pichla', 'pichhla', 'pichle', 'pichli', 'peeche', 'piche', 'magil', 'मागील', 'मागचा', 'पिछला', 'पिछले', 'पिछली', 'पीछे']
const QUESTION = ['question', 'sawal', 'sawaal', 'savaal', 'prashn', 'prashna', 'sawaal', 'सवाल', 'प्रश्न']
const TOPIC = ['topic', 'lesson', 'paath', 'टॉपिक', 'पाठ', 'विषय', 'धडा']
const OPEN = ['open', 'go to', 'show', 'kholo', 'khol do', 'dikhao', 'chalo', 'le chalo', 'jao', 'उघडा', 'उघड', 'दाखवा', 'खोलो', 'दिखाओ', 'चलो', 'जाओ', 'पर जाओ']
const TOPIC_INDEX: Record<string, number> = {
  '1': 1, '2': 2, '3': 3, '4': 4, '5': 5,
  one: 1, first: 1, two: 2, second: 2, three: 3, third: 3, four: 4, fourth: 4, five: 5, fifth: 5,
  ek: 1, pehla: 1, pahla: 1, pehli: 1, pahli: 1, do: 2, dusra: 2, doosra: 2, dusri: 2, teesra: 3, tisra: 3, chautha: 4, chotha: 4, paanch: 5, panch: 5, pachwa: 5, paanchwa: 5,
  एक: 1, पहला: 1, पहली: 1, पहले: 1, दो: 2, दूसरा: 2, दूसरी: 2, दूसरे: 2, तीन: 3, तीसरा: 3, तीसरी: 3, चौथा: 4, चौथी: 4, पाँच: 5, पांच: 5, पाँचवाँ: 5, पाँचवा: 5, पाँचवी: 5, पांचवा: 5,
  पहिला: 1, पहिली: 1, दुसरा: 2, दुसरी: 2, तिसरा: 3, तिसरी: 3, पाच: 5, पाचवा: 5,
}
const TOPIC_WORD = '(?:topic|lesson|टॉपिक|टॉपिक्स|पाठ|विषय|धडा|धडे)'
const CHAPTER_WORD = '(?:chapter|chapters|adhyay|adhyaay|अध्याय|अध्यायों|प्रकरण|प्रकरणे)'

function chapterIndexFrom(text: string): number | null {
  const indexes: Record<string, number> = {
    ...Object.fromEntries(Array.from({ length: 20 }, (_, i) => [String(i + 1), i + 1])),
    one: 1, first: 1, two: 2, second: 2, three: 3, third: 3, four: 4, fourth: 4, five: 5, fifth: 5,
    six: 6, sixth: 6, seven: 7, seventh: 7, eight: 8, eighth: 8, nine: 9, ninth: 9, ten: 10, tenth: 10,
    ek: 1, pehla: 1, pahla: 1, pehli: 1, do: 2, dusra: 2, doosra: 2, teesra: 3, chautha: 4, paanch: 5,
    एक: 1, पहला: 1, पहली: 1, दो: 2, दूसरा: 2, दूसरी: 2, तीन: 3, तीसरा: 3, चौथा: 4, चार: 4, पाँच: 5, पांच: 5,
    छह: 6, छः: 6, छठा: 6, छठी: 6, सात: 7, सातवाँ: 7, सातवां: 7, आठ: 8, आठवाँ: 8, आठवां: 8, नौ: 9, नौवाँ: 9, दस: 10, दसवाँ: 10,
    पहिला: 1, पहिली: 1, दुसरा: 2, दुसरी: 2, तिसरा: 3, तिसरी: 3, पाच: 5, सहा: 6, सहावा: 6, सहावी: 6, सहावे: 6, सातवा: 7, सातवी: 7, आठवा: 8, आठवी: 8, नऊ: 9, नववा: 9, दहा: 10, दहावा: 10, दहावे: 10,
  }
  const values = Object.keys(indexes).sort((a, b) => b.length - a.length).join('|')
  const after = text.match(new RegExp(`${CHAPTER_WORD}\\s+(?:number\\s+|no\\s+|नंबर\\s+)?(${values})(?=\\s|$)`, 'u'))
  const before = text.match(new RegExp(`(?:^|\\s)(${values})\\s+${CHAPTER_WORD}(?=\\s|$)`, 'u'))
  const value = after?.[1] ?? before?.[1]
  return value ? indexes[value] : null
}

function topicIndexFrom(text: string): number | null {
  const values = Object.keys(TOPIC_INDEX).sort((a, b) => b.length - a.length).join('|')
  const afterTopic = text.match(new RegExp(`${TOPIC_WORD}\\s+(?:number\\s+|no\\s+|नंबर\\s+)?(${values})(?=\\s|$)`, 'u'))
  const beforeTopic = text.match(new RegExp(`(?:^|\\s)(${values})\\s+${TOPIC_WORD}(?=\\s|$)`, 'u'))
  const value = afterTopic?.[1] ?? beforeTopic?.[1]
  return value ? TOPIC_INDEX[value] : null
}

const FILLER = [
  'please', 'the', 'a', 'an', 'to', 'me', 'open', 'go', 'show', 'start', 'topic', 'lesson', 'kholo', 'khol', 'do', 'dikhao', 'chalo',
  'now', 'yes', 'haan', 'abhi', 'wala', 'wali', 'vala', 'ka', 'ki', 'ke', 'par', 'pe', 'jao', 'karo', 'please', 'mujhe', 'about', 'on',
  'study', 'learn', 'read', 'padhna', 'padhni', 'padho', 'padhai', 'hai', 'i', 'want', 'to',
  'mala', 'shikayche', 'shikaycha', 'shika', 'shiku', 'pahije', 'aahe', 'मला', 'शिकायचे', 'शिकायचं', 'शिकायचा', 'शिका', 'पाहिजे', 'आहे',
  'खोलो', 'दिखाओ', 'वाला', 'वाली', 'का', 'की', 'के', 'पर', 'जाओ', 'टॉपिक', 'पाठ', 'मुझे',
]

export function parseCommand(raw: string): Intent {
  const t = normalise(raw)
  if (!t) return { type: 'unknown', text: raw }

  const option = optionFrom(t)
  if (option) return { type: 'select_option', option }

  // Audio Graph Intelligence commands (deterministic, no LLM guessing).
  const intervalMatch = t.match(/(?:between|from)\s+(?:x\s*(?:equals|is)?\s*)?(-?\d+(?:\.\d+)?)\s+(?:and|to)\s+(?:x\s*(?:equals|is)?\s*)?(-?\d+(?:\.\d+)?)/u)
  if (intervalMatch) {
    return { type: 'graph_interval', x1: Number(intervalMatch[1]), x2: Number(intervalMatch[2]) }
  }
  const valueAtMatch = t.match(/(?:value|reading|point|y)\s+at\s+(?:x\s*(?:equals|is)?\s*)?(-?\d+(?:\.\d+)?)/u)
  if (valueAtMatch) {
    return { type: 'graph_value_at', x: Number(valueAtMatch[1]) }
  }
  if (has(t, ['graph']) && (has(t, ['explain', 'describe', 'read', 'samjhao']) || t.includes('this graph'))) {
    if (has(t, ['simple', 'simply', 'simpler', 'easy'])) return { type: 'graph_simple' }
    return { type: 'explain_graph' }
  }
  if (t.includes('explain it more simply') || t.includes('explain that more simply')) return { type: 'graph_simple' }
  if (t.includes('describe the axes') || t.includes('explain the axes') || t.includes('what are the axes') || t === 'axes') return { type: 'graph_axes' }
  if (t.includes('next point') || t.includes('read the next point')) return { type: 'graph_next_point' }
  if (t.includes('previous point') || t.includes('last point') || t.includes('prev point')) return { type: 'graph_prev_point' }
  if (t.includes('starting point') || t.includes('first point') || t.includes('back to start')) return { type: 'graph_start_point' }
  if (t.includes('increasing') || t.includes('decreasing') || t.includes('where is the graph')) return { type: 'graph_increasing' }
  if (has(t, ['maximum', 'minimum', 'maxima', 'minima', 'highest', 'lowest', 'peak'])) return { type: 'graph_extrema' }
  if (has(t, ['slope', 'gradient'])) return { type: 'graph_slope' }
  if (has(t, ['intersection', 'intersect', 'crossing', 'intercept']) || (has(t, ['cross', 'crosses']) && has(t, ['axis', 'axes', 'graph', 'graphs', 'line']))) return { type: 'graph_intersection' }
  if (t.includes('compare both graphs') || t.includes('compare graphs') || t.includes('compare the graphs')) return { type: 'graph_compare' }

  // Interactive Math Expression Navigation commands (deterministic, zero collision with graph or general intents).
  if (t.includes('read the whole expression') || t.includes('read whole expression') || t.includes('read the equation') || t.includes('read equation') || t === 'explain equation' || t === 'explain the equation') return { type: 'math_read_all' }
  if (t.includes('enter numerator') || t === 'numerator' || t.includes('go to numerator')) return { type: 'math_enter_role', role: 'numerator' }
  if (t.includes('enter denominator') || t === 'denominator' || t.includes('go to denominator')) return { type: 'math_enter_role', role: 'denominator' }
  if (t.includes('enter exponent') || t.includes('enter power') || t === 'exponent' || t.includes('go to exponent')) return { type: 'math_enter_role', role: 'exponent' }
  if (t.includes('enter subscript') || t === 'subscript' || t.includes('go to subscript')) return { type: 'math_enter_role', role: 'subscript' }
  if (t.includes('enter root') || t.includes('enter the root') || t.includes('inside root') || t.includes('inside the root')) return { type: 'math_enter_role', role: 'root' }
  if (t.includes('next component') || t.includes('next term') || t.includes('next part')) return { type: 'math_next' }
  if (t.includes('previous component') || t.includes('previous term') || t.includes('previous part')) return { type: 'math_previous' }
  if (t.includes('go inside') || t.includes('step inside') || t.includes('enter component')) return { type: 'math_enter_inside' }
  if (t.includes('go out') || t.includes('step out') || t.includes('exit component') || t.includes('parent component') || t.includes('exit expression')) return { type: 'math_go_out' }
  if (t.includes('explain current component') || t.includes('explain this component') || t.includes('explain this term')) return { type: 'math_explain_current' }
  if (t.includes('read current component') || t.includes('read this component') || t.includes('current component') || t.includes('this term')) return { type: 'math_read_current' }
  if (t.includes('where am i')) return { type: 'math_where_am_i' }
  if (t.includes('start from beginning') || t.includes('expression start') || t.includes('start of equation')) return { type: 'math_reset' }

  // Interactive Ohm's Law Virtual Experiment commands (deterministic, multilingual).
  if (
    (t.includes('ohm') && (t.includes('experiment') || t.includes('lab') || t.includes('start') || t.includes('shuru')))
    || t.includes('start experiment') || t.includes('experiment shuru') || t.includes('प्रयोग शुरू') || t.includes('प्रयोग सुरू')
  ) return { type: 'lab_start' }
  if (t.includes('repeat experiment') || t.includes('experiment repeat') || t.includes('restart experiment') || t.includes('restart lab')) return { type: 'lab_repeat' }
  if (t.includes('circuit component') || t.includes('explain component') || t.includes('components of the circuit')) return { type: 'lab_components' }
  if (t.includes('experiment quiz') || t.includes('lab quiz')) return { type: 'lab_quiz' }
  if (has(t, ['voltage', 'वोल्टेज']) && has(t, ['double', 'दोगुना'])) return { type: 'lab_scale_voltage', factor: 2 }
  if (has(t, ['voltage', 'वोल्टेज']) && has(t, ['half', 'halve', 'आधा'])) return { type: 'lab_scale_voltage', factor: 0.5 }
  if (has(t, ['resistance', 'प्रतिरोध', 'रोध']) && has(t, ['double', 'दोगुना'])) return { type: 'lab_scale_resistance', factor: 2 }
  if (has(t, ['resistance', 'प्रतिरोध', 'रोध']) && has(t, ['half', 'halve', 'आधा'])) return { type: 'lab_scale_resistance', factor: 0.5 }
  const voltageMatch = t.match(/(?:voltage|वोल्टेज)\s*(?:to|equals|is|=|को)?\s*(-?\d+(?:\.\d+)?)\s*(?:v|volt|volts|वोल्ट)?/u)
  if (voltageMatch) return { type: 'lab_set_voltage', value: Number(voltageMatch[1]) }
  const resistanceMatch = t.match(/(?:resistance|प्रतिरोध|रोध)\s*(?:to|equals|is|=|को)?\s*(-?\d+(?:\.\d+)?)\s*(?:ohm|ohms|ω|ओम)?/u)
  if (resistanceMatch) return { type: 'lab_set_resistance', value: Number(resistanceMatch[1]) }
  if (t.includes('what changed') || t.includes('compare observation') || t.includes('compare result') || t.includes('result compare') || t.includes('pehle aur ab')) return { type: 'lab_compare' }
  if ((t.includes('why') && t.includes('current')) || t.includes('current decreased') || t.includes('current increased')) return { type: 'lab_explain_why' }
  if (
    t.includes('what is the current') || t.includes('current kitna') || t.includes('ab current')
    || t.includes('read current') || t === 'current' || t.includes('धारा कितनी')
  ) return { type: 'lab_current' }

  if (has(t, ['confirm answer', 'use answer', 'उत्तर स्वीकार', 'उत्तर पक्का', 'जवाब पक्का', 'जवाब स्वीकार', 'उत्तर निश्चित', 'जवाब निश्चित'])) return { type: 'confirm_answer' }
  if (has(t, ['cancel answer', 'discard answer', 'उत्तर रद्द', 'जवाब रद्द', 'जवाब हटाओ', 'उत्तर हटाओ', 'उत्तर रद्द करा'])) return { type: 'cancel_answer' }
  if (
    /(?:answer|जवाब|उत्तर).*(?:wrong|incorrect|गलत).*(?:change|edit|बदल|सुधार)/u.test(t)
    || /(?:mera|मेरे|मेरा).*(?:answer|जवाब|उत्तर).*(?:galat|गलत).*(?:change|badal|बदल|sudhar|सुधार)/u.test(t)
    || has(t, ['change answer', 'edit answer', 'बदलना है', 'जवाब बदलना है', 'उत्तर बदलना है', 'उत्तर बदला पाहिजे'])
  ) return { type: 'edit_answer' }
  const correctionMatch = t.match(/(?:correct|change|replace) (?:my )?answer (?:to|as|is)\s*(.+)$/u)
    ?? t.match(/(?:मेरा उत्तर बदलो|मेरा जवाब बदलो|उत्तर बदलो|जवाब बदलो|उत्तर सुधारो|जवाब सुधारो)\s*(.+)$/u)
  if (correctionMatch) return { type: 'correct_answer', answer: correctionMatch[1].trim() }
  const answerMatch = t.match(/(?:my answer is|answer is|mera answer|mera jawaab|मेरा जवाब है|मेरा उत्तर है|जवाब है|जवाब|माझे उत्तर आहे|माझं उत्तर आहे)\s*(.+)$/u)
  if (answerMatch) return { type: 'dictate_answer', answer: answerMatch[1].trim() }
  if (
    has(t, ['pause', 'ruko', 'roko', 'wait', 'रुको', 'रोको'])
    && (has(t, ['doubt', 'question', 'sawal', 'sawaal', 'prashn', 'सवाल', 'प्रश्न', 'शंका', 'डाउट']) || t.includes('samajh nahi') || t.includes('समझ नहीं'))
  ) return { type: 'pause_and_ask' }
  const questionMatch = t.match(/(?:my question is|question is|mera sawal|mera prashn|मेरा सवाल|मेरा प्रश्न)\s*(.+)$/u)
  if (questionMatch) return { type: 'dictate_question', question: questionMatch[1].trim() }

  // Confirmation answers and speech controls are checked first; they are short and unambiguous.
  if (t.split(' ').length <= 4) {
    if (has(t, ['yes', 'yeah', 'yep', 'sure', 'confirm', 'go ahead', 'do it', 'haan', 'han', 'haa', 'haanji', 'haan ji', 'ji haan', 'theek hai', 'thik hai', 'होय', 'हो', 'हाँ', 'हां', 'हाँ जी', 'जी हाँ', 'ठीक है'])) return { type: 'yes' }
    if (
      has(t, ['no', 'nope', 'cancel', 'cancel karo', 'dont', 'nahi', 'nahin', 'abhi nahi', 'mat karo', 'नाही', 'नहीं', 'ना', 'रद्द', 'मत करो', 'रद्द करो'])
      && !t.includes('task') && !t.includes('plan')
    ) return { type: 'no' }
  }
  if (has(t, ['headphone', 'headphones', 'हेडफोन', 'हेडफ़ोन'])) {
    if (has(t, ['off', 'band', 'disable', 'बंद'])) return { type: 'headphone_mode', on: false }
    if (has(t, ['on', 'chalu', 'shuru', 'enable', 'चालू', 'शुरू'])) return { type: 'headphone_mode', on: true }
  }
  if (has(t, ['stop listening', 'end voice session', 'end session', 'sunna band karo', 'सुनना बंद करो', 'ऐकणे बंद करा'])) return { type: 'stop_listening' }
  if (has(t, ['sign out of all devices', 'log out of all devices', 'logout all devices', 'logout all', 'sign out all', 'sabhi device se log out', 'सभी डिवाइस से लॉग आउट', 'सर्व उपकरणांवरून साइन आउट'])) return { type: 'logout_all' }
  if (has(t, ['log out', 'logout', 'sign out', 'signout', 'लॉग आउट', 'साइन आउट'])) return { type: 'logout' }
  if (has(t, ['mark complete', 'mark lesson complete', 'mark as completed', 'complete lesson', 'lesson complete', 'mark this lesson complete', 'पाठ पूरा करो', 'धडा पूर्ण करा'])) return { type: 'mark_complete' }
  if (has(t, ['read options', 'options padho', 'विकल्प पढ़ो', 'पर्याय वाचा'])) return { type: 'read_options' }
  if (has(t, ['next heading', 'agla heading', 'अगला शीर्षक', 'पुढचे शीर्षक'])) return { type: 'next_heading' }
  if (has(t, ['previous heading', 'pichla heading', 'पिछला शीर्षक', 'मागचे शीर्षक'])) return { type: 'previous_heading' }
  if (has(t, ['read page', 'read this page', 'page overview', 'page padho', 'पेज पढ़ो', 'पान वाचा']) || t === 'padho' || t === 'पढ़ो') return { type: 'read_page' }
  if (
    t.includes('stop the interactive') || t.includes('stop interactive')
    || t.includes('exit interactive') || t.includes('stop quiz') || t.includes('exit quiz')
  ) return { type: 'stop_quiz' }
  if (
    t.includes('close camera')
    || t.includes('stop camera')
    || t.includes('camera band karo')
    || t.includes('कैमरा बंद करो')
    || t.includes('कॅमेरा बंद करा')
  ) return { type: 'snap_close_camera' }
  if (
    t.includes('open camera')
    || t.includes('start camera')
    || t.includes('camera kholo')
    || t.includes('camera chalu karo')
    || t.includes('कैमरा खोलो')
    || t.includes('कॅमेरा सुरू करा')
  ) return { type: 'snap_open_camera' }
  if (
    t.includes('take photo')
    || t.includes('click photo')
    || t.includes('capture photo')
    || t === 'capture'
    || t.includes('snap now')
    || t.includes('photo khicho')
    || t.includes('photo lo')
    || t.includes('फोटो खींचो')
    || t.includes('फोटो लो')
    || t.includes('फोटो काढा')
  ) return { type: 'snap_capture_photo' }
  if (has(t, ['stop', 'stop speaking', 'quiet', 'chup', 'bas', 'band karo', 'बंद करो', 'चुप', 'बस'])) return { type: 'stop_speaking' }
  if (
    has(t, ['pause', 'ruko', 'roko', 'रुको', 'रोको'])
    && !t.includes('task') && !t.includes('plan')
  ) return { type: 'pause_speaking' }
  if (
    t.includes('last lesson') || t.includes('previous lesson')
    || (t.includes('jahan chhoda') || t.includes('wahin se continue') || t.includes('kal jahan'))
  ) {
    const subj = (Object.entries(SUBJECTS) as [SubjectSlug, string[]][]).find(([, names]) => has(t, names))?.[0]
    return { type: 'resume_last_lesson', ...(subj ? { subject: subj } : {}) }
  }
  if (has(t, [
    'resume lesson', 'continue lesson', 'lesson resume', 'lesson continue', 'lesson jari rakho', 'lesson jaari rakho',
    'paath jari rakho', 'paath jaari rakho', 'lesson wahi se', 'पाठ फिर से शुरू', 'पाठ जारी रखो', 'पाठ आगे सुनाओ', 'धडा पुढे सुरू करा',
  ])) return { type: 'resume_lesson' }
  if (
    (t.includes('resume') || t.includes('continue') || t.includes('open my'))
    && (t.includes('my exam') || t.includes('mock exam') || t.includes('my mock'))
  ) return { type: 'resume_mock_exam' }
  if (
    has(t, ['resume', 'continue', 'jari rakho', 'jaari rakho', 'जारी रखो'])
    && !t.includes('task') && !t.includes('plan')
  ) return { type: 'resume_speaking' }
  if (has(t, [
    'start teaching', 'read lesson', 'start lesson', 'start the lesson', 'lesson padhao', 'lesson shuru', 'lesson start', 'lesson sunao',
    'paath shuru', 'paath padhao', 'paath sunao', 'padhana shuru', 'पाठ पढ़ो', 'पाठ शुरू', 'पाठ सुनाओ', 'पाठ पढ़ाओ', 'धडा सुरू करा',
  ])) return { type: 'start_lesson' }
  if (has(t, ['next section', 'agla section', 'अगला अनुभाग'])) return { type: 'next_section' }
  if (has(t, ['previous section', 'pichla section', 'पिछला अनुभाग'])) return { type: 'previous_section' }

  if (
    t.includes('give me a hint') || t.includes('hint please') || t.includes('ek hint')
    || t.includes('show hint') || t.includes('hint do') || t.includes('thoda aur clue')
    || t.includes('aur clue') || t.includes('next step samjhao') || t.includes('answer mat batao')
    || t === 'hint' || t === 'clue'
  ) return { type: 'quiz_hint' }
  if (
    t.includes('start an interactive quiz') || t.includes('start interactive quiz')
    || t.includes('quiz me') || t.includes('ask me a question') || t.includes('test me on this')
  ) return { type: 'start_quiz' }
  if (has(t, ['help', 'madad', 'sahayata', 'commands', 'मदद', 'सहायता', 'मदत']) || t.includes('what can i say') || t.includes('kya bol sakta'))
    return { type: 'help' }
  if (has(t, ['focus email', 'email field', 'ईमेल पर'])) return { type: 'focus_email' }
  if (has(t, ['focus password', 'password field', 'पासवर्ड पर'])) return { type: 'focus_password' }
  if (has(t, ['focus name', 'name field', 'नाम पर'])) return { type: 'focus_name' }
  if (has(t, ['focus class', 'class field', 'कक्षा पर'])) return { type: 'focus_class' }
  if (has(t, ['register', 'registration', 'signup', 'sign up', 'create account', 'खाता बनाएं', 'खाता बनाएँ']))
    return { type: 'register' }
  if (has(t, [
    'use demo', 'demo use', 'demo login', 'login with demo', 'sign in with demo',
    'demo account', 'fill demo', 'demo sign in', 'demo use karo', 'demo se login',
    'डेमो लॉगिन', 'डेमो अकाउंट', 'डेमो यूज़ करो', 'डेमो यूज करो', 'डेमो से लॉगिन करो', 'डेमो से लॉगिन',
  ])) {
    return { type: 'use_demo' }
  }
  if (has(t, ['sign in', 'signin', 'log in', 'login'])) return { type: 'sign_in' }
  if (has(t, PREV) && has(t, QUESTION)) return { type: 'previous_question' }
  if (has(t, NEXT) && has(t, QUESTION)) return { type: 'next_question' }
  if (has(t, [
    'repeat', 'again', 'dobara', 'dubara', 'phir se', 'fir se', 'firse', 'पुन्हा', 'दोबारा', 'फिर से', 'दुबारा',
    'read question', 'read the question', 'sawal padho', 'question padho', 'सवाल पढ़ो', 'प्रश्न वाचा',
  ]) || t.includes('say that again'))
    return { type: 'repeat' }
  if (has(t, ['submit', 'jama', 'जमा', 'सबमिट']) || t.includes('finish test') || t.includes('finish assessment') || t.includes('finish exam') || t.includes('submit exam') || t.includes('submit my exam')) return { type: 'submit' }
  if (
    t.includes('how much time') || t.includes('time remaining') || t.includes('time left')
    || t.includes('minutes left') || t.includes('kitna time') || t.includes('kitna samay')
    || t.includes('कितना समय') || t.includes('कितना वक्त')
  ) return { type: 'exam_time_remaining' }
  if (
    t.includes('exam status') || t.includes('am i ready') || t.includes('exam readiness')
    || t.includes('mock exam status') || t.includes('परीक्षा स्थिति')
  ) return { type: 'exam_status' }
  if (
    (t.includes('create') || t.includes('start') || t.includes('new') || t.includes('make') || t.includes('banao') || t.includes('shuru'))
    && (t.includes('mock exam') || (t.includes('exam') && (t.includes('chapter') || t.includes('mock') || Object.values(SUBJECTS).some((names) => has(t, names)))))
  ) {
    const subj = (Object.entries(SUBJECTS) as [SubjectSlug, string[]][]).find(([, names]) => has(t, names))?.[0]
    return { type: 'create_mock_exam', ...(subj ? { subject: subj } : {}) }
  }
  if (
    t.includes('open snap to stem')
    || t.includes('snap to stem')
    || t.includes('snap stem')
    || t.includes('open snap')
    || t.includes('scan textbook')
    || t.includes('scan diagram')
    || t.includes('scan photo')
    || t.includes('photo padho')
    || t.includes('चित्र पढ़ो')
    || t.includes('तस्वीर पढ़ो')
    || t.includes('स्नॅप')
  ) return { type: 'open_snap_to_stem' }
  if (t.includes('mock exam') || t.includes('mock exams') || t === 'exams' || t.includes('मॉक परीक्षा')) {
    return { type: 'open_exams' }
  }
  if (t.includes('double acceleration') || t.includes('acceleration double')) return { type: 'lab_double_acceleration' }
  if (t.includes('increase angle') || t.includes('angle badhao')) return { type: 'lab_change_angle', direction: 'up' }
  if (t.includes('decrease angle') || t.includes('angle kam karo')) return { type: 'lab_change_angle', direction: 'down' }
  if (t.includes('gravity') && t.includes('moon')) return { type: 'lab_set_gravity', planet: 'moon' }
  if (t.includes('gravity') && t.includes('earth')) return { type: 'lab_set_gravity', planet: 'earth' }
  const angleMatch = t.match(/(?:set angle to|angle)\s*(-?\d+(?:\.\d+)?)(?:\s*(?:deg|degree|degrees|karo))?\b/)
  if (angleMatch) return { type: 'lab_set_angle', value: Number(angleMatch[1]) }
  const accelMatch = t.match(/set acceleration to\s*(-?\d+(?:\.\d+)?)/)
  if (accelMatch) return { type: 'lab_set_acceleration', value: Number(accelMatch[1]) }
  const uMatch = t.match(/set initial velocity to\s*(-?\d+(?:\.\d+)?)/)
  if (uMatch) return { type: 'lab_set_initial_velocity', value: Number(uMatch[1]) }
  if (
    t.includes('where am i')
    || t.includes('main kahan hoon')
    || t.includes('mein kahan hoon')
    || t.includes('मैं कहाँ हूँ')
    || t.includes('मी कुठे आहे')
  ) return { type: 'where_am_i' }
  if (
    t.includes('open scribe')
    || t.includes('open subscribe')
    || t.includes('open script')
    || t.includes('step checker')
    || t.includes('check my steps')
    || t.includes('step check karo')
    || t.includes('steps check karo')
    || t.includes('मेरा हल जांचो')
  ) return { type: 'open_scribe_checker' }
  if (t.includes('stem lab') || t.includes('open stem')) return { type: 'open_stem' }
  if (t.includes('quadratic equation') || t.includes('quadratic')) return { type: 'open_stem', problemType: 'math_quadratic' }
  if (t.includes('derivative') || t.includes('slope of polynomial')) return { type: 'open_stem', problemType: 'math_derivative' }
  if (t.includes('balance') && (t.includes('equation') || t.includes('reaction') || t.includes('chemical'))) return { type: 'open_stem', problemType: 'chemistry_balance' }
  if (t.includes('half life') || t.includes('half-life')) return { type: 'open_stem', problemType: 'chemistry_half_life' }
  if (t.includes('punnett')) return { type: 'open_stem', problemType: 'biology_punnett' }
  if (t.includes('newton') && t.includes('second')) return { type: 'open_stem', problemType: 'physics_force' }
  if (t.includes('kinematics')) return { type: 'open_stem', problemType: 'physics_kinematics' }
  if (
    t.includes('what should i study') || t.includes('study next') || t.includes('recommend')
    || t.includes('weak topic') || t.includes('weak area') || t.includes('revision plan')
    || t.includes('kya padhun') || t.includes('kya padhu') || t.includes('aage kya') || t.includes('kamzor')
    || t.includes('कमजोर') || t.includes('आगे क्या') || t.includes('मला काय अभ्यासावे')
  ) return { type: 'adaptive_recommendations' }
  if (
    has(t, ['progress', 'प्रगति', 'प्रगती'])
    && has(t, ['my', 'meri', 'mera', 'tell', 'show', 'batao', 'bataye', 'सांगा', 'सांग', 'बताओ', 'बताइए', 'मेरी', 'मेरा', 'माझी'])
  ) return { type: 'progress' }
  if (
    (has(t, ['explain', 'samjhao', 'samjhaao', 'समझाओ', 'समझाइए', 'समझा दो']) || t.includes('simple hindi'))
    && has(t, ['simple', 'simply', 'aasaan', 'asan', 'सरल', 'आसान', 'hindi', 'हिंदी'])
  ) {
    const language = has(t, ['hindi', 'हिंदी']) ? 'hi'
      : has(t, ['hinglish']) ? 'hinglish'
        : has(t, ['english', 'अंग्रेज़ी', 'अंग्रेजी']) ? 'en' : undefined
    return { type: 'explain_simple', ...(language ? { language } : {}) }
  }
  if (has(t, ['check', 'jaancho', 'jancho', 'तपासा', 'जाँचो', 'जांचो', 'चेक']) && !has(t, SUBJECTS.chemistry)) return { type: 'check_answer' }
  if (has(t, ['ask now', 'send question', 'send it', 'sawal bhejo', 'प्रश्न भेजो', 'सवाल भेजो'])) return { type: 'send_question' }

  if (has(t, NEXT) && has(t, TOPIC)) return { type: 'next_topic' }
  if (has(t, PREV) && has(t, TOPIC)) return { type: 'previous_topic' }

  // Defer negated corrections (e.g. "No not practice, take me to the assessment") and vague
  // demonstrative references (e.g. "open that one chapter we talked about") to the live agent
  // instead of mis-matching a single keyword locally.
  const hasCorrectionOrNegation = /\b(?:no not|not practice|not assessment|not lesson|instead of|don't open|dont open|mat kholo)\b|मत खोलो/u.test(t)
  const hasVagueReference = /\b(?:that one chapter|that chapter|that one topic|that topic|we talked about|wo wala|woh wala)\b|वो वाला/u.test(t)
  if (hasCorrectionOrNegation || hasVagueReference) return { type: 'unknown', text: raw }

  const topicIndex = topicIndexFrom(t)
  if (topicIndex !== null) return { type: 'open_topic_number', index: topicIndex }

  const asksForChapterList = t.includes('list chapters') || t.includes('show chapters')
    || t.includes('available chapters') || t.includes('chapter list') || t.includes('chapters batao')
    || t.includes('अध्यायों की सूची') || t.includes('अध्याय बताओ') || t.includes('प्रकरणांची यादी')
    || t.includes('प्रकरण सांगा')
  if (asksForChapterList || t === 'chapters' || t === 'अध्याय' || t === 'प्रकरणे') return { type: 'list_chapters' }
  const chapterIndex = chapterIndexFrom(t)
  if (chapterIndex !== null) return { type: 'open_chapter_number', index: chapterIndex }

  const asksForSubjectList = t.includes('list subjects') || t.includes('show subjects')
    || t.includes('available subjects') || t.includes('what subjects') || t.includes('subjects batao')
    || t.includes('subject list') || t.includes('विषयों के नाम') || t.includes('सभी विषय बताओ') || t.includes('विषय बताओ')
    || t.includes('विषय सांगा') || t.includes('विषयांची यादी') || t.includes('विषय सूची')
  if (asksForSubjectList || t === 'subjects' || t === 'विषय') return { type: 'list_subjects' }

  const pluralTopic = has(t, ['topics', 'टॉपिक्स', 'धडे'])
  const asksForTopicList = t.includes('topic list') || t.includes('list topics') || t.includes('show topics')
    || t.includes('read topics') || t.includes('available topics') || t.includes('टॉपिक सूची')
    || t.includes('विषय सूची') || t.includes('विषयों की सूची') || t.includes('धड्यांची यादी')
    || (pluralTopic && has(t, ['list', 'show', 'read', 'available', 'batao', 'bataye', 'sunao', 'dikhao', 'बताओ', 'बताइए', 'सुनाओ', 'दिखाओ', 'सांगा', 'वाचा', ...OPEN]))
  if (asksForTopicList || t === 'topics' || t === 'टॉपिक्स' || t === 'धडे') return { type: 'list_topics' }

  // A bare "next" / "agla" / "पिछला" means the next or previous question (not "next step" / "previous step").
  if (t.split(' ').length <= 2 && !t.includes('step') && has(t, NEXT)) return { type: 'next_question' }
  if (t.split(' ').length <= 2 && !t.includes('step') && has(t, PREV)) return { type: 'previous_question' }

  if (has(t, ['practice', 'practise', 'abhyas', 'abhyaas', 'सराव', 'अभ्यास', 'प्रैक्टिस'])) return { type: 'practice' }
  if (has(t, ['assessment', 'test', 'quiz', 'exam', 'pariksha', 'parikshan', 'चाचणी', 'टेस्ट', 'परीक्षा', 'मूल्यांकन'])) return { type: 'assessment' }
  if (has(t, ['braille', 'tactile', 'ब्रेल', 'स्पर्श']) || t.includes('accessible format')) return { type: 'formats' }
  if (has(t, ['ai teacher', 'teacher', 'ask', 'poochna', 'puchna', 'poocho', 'pucho', 'शिक्षक', 'टीचर', 'पूछो', 'पूछना'])) return { type: 'ask_teacher' }
  if (has(t, ['dashboard', 'home', 'ghar', 'डैशबोर्ड', 'होम'])) return { type: 'dashboard' }
  const languageMatch = t.match(/(?:set|change) (lesson|content|(?:ai )?explanation|(?:voice )?command|(?:voice )?response) language (?:to )?(english|en|hinglish|hindi|hi|marathi|mr)/u)
  if (languageMatch) {
    const field = /^(?:lesson|content)$/.test(languageMatch[1]) ? 'content_language'
      : /explanation/.test(languageMatch[1]) ? 'explanation_language'
        : /command/.test(languageMatch[1]) ? 'voice_command_language' : 'voice_response_language'
    const value = /^(?:english|en)$/.test(languageMatch[2]) ? 'en'
      : /^(?:hindi|hi)$/.test(languageMatch[2]) ? 'hi'
        : /^(?:marathi|mr)$/.test(languageMatch[2]) ? 'mr' : 'hinglish'
    if ((field === 'voice_command_language' || field === 'voice_response_language') || (value === 'en' || value === 'hi' || (field === 'explanation_language' && value === 'hinglish'))) {
      return { type: 'set_language', field, value }
    }
  }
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

const LETTER: Record<string, string> = {
  a: 'A', b: 'B', c: 'C', d: 'D', ए: 'A', बी: 'B', सी: 'C', डी: 'D', bee: 'B', dee: 'D',
}
const ORDINAL: Record<string, string> = {
  first: 'A', second: 'B', third: 'C', fourth: 'D', pehla: 'A', pahla: 'A', doosra: 'B', dusra: 'B', teesra: 'C', tisra: 'C',
  chautha: 'D', chotha: 'D', पहला: 'A', दूसरा: 'B', तीसरा: 'C', चौथा: 'D', पहिला: 'A', दुसरा: 'B', तिसरा: 'C',
}
/** Numbers count as options only right after the word "option" ("option 2", "option number two", "vikalp do"). */
const OPTION_NUMBER: Record<string, string> = {
  '1': 'A', '2': 'B', '3': 'C', '4': 'D', one: 'A', two: 'B', three: 'C', four: 'D', ek: 'A', do: 'B', teen: 'C', char: 'D', chaar: 'D',
  '१': 'A', '२': 'B', '३': 'C', '४': 'D', एक: 'A', दो: 'B', तीन: 'C', चार: 'D',
}
const OPTION_WORD = '(?:option|opshan|vikalp|विकल्प|ऑप्शन|पर्याय)'

/**
 * The option letter in "option B", "B option", "choose c", "vikalp बी", "second option", or a transcript that is only a
 * letter ("B"). Letters must be whole words, so "second option" is never read as "d option".
 */
function optionFrom(t: string): string | null {
  const letters = Object.keys(LETTER).join('|')
  const ordinals = Object.keys(ORDINAL).join('|')
  // "choose a" only at the end, so "choose a topic" is not read as option A.
  const before = t.match(new RegExp(`(?:^|\\s)${OPTION_WORD}\\s+(${letters})(?=\\s|$)`, 'u'))
    ?? t.match(new RegExp(`(?:^|\\s)(?:choose|select|chuno)\\s+(?:option\\s+)?(${letters})$`, 'u'))
  const after = t.match(new RegExp(`(?:^|\\s)(${letters})\\s+(?:${OPTION_WORD}|select|chuno|choose)(?=\\s|$)`, 'u'))
  const letter = before?.[1] ?? after?.[1] ?? (LETTER[t] && t.length <= 3 ? t : null)
  if (letter) return LETTER[letter]
  const ord = t.match(new RegExp(`(?:^|\\s)(${ordinals})\\s+${OPTION_WORD}(?=\\s|$)`, 'u'))
    ?? t.match(new RegExp(`(?:^|\\s)${OPTION_WORD}\\s+(?:number\\s+)?(${ordinals})(?=\\s|$)`, 'u'))
  if (ord) return ORDINAL[ord[1]]
  const num = t.match(new RegExp(`(?:^|\\s)${OPTION_WORD}\\s+(?:number\\s+|नंबर\\s+)?(${Object.keys(OPTION_NUMBER).join('|')})(?=\\s|$)`, 'u'))
  return num ? OPTION_NUMBER[num[1]] : null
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
