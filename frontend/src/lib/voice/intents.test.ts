import { describe, expect, it } from 'vitest'
import { matchTopic, matchTopics, parseCommand } from './intents'

const cases: [string, ReturnType<typeof parseCommand>['type'], Record<string, unknown>?][] = [
  // English
  ['Open physics', 'open_subject', { subject: 'physics', classLevel: null }],
  ['mujhe physics padhni hai', 'open_subject', { subject: 'physics' }],
  ['open class 12 biology', 'open_subject', { subject: 'biology', classLevel: 12 }],
  ['go to dashboard', 'dashboard'],
  ['list subjects', 'list_subjects'],
  ['list chapters', 'list_chapters'],
  ['show available chapters', 'list_chapters'],
  ['अध्यायों की सूची बताओ', 'list_chapters'],
  ['प्रकरणांची यादी', 'list_chapters'],
  ['chapter number two', 'open_chapter_number', { index: 2 }],
  ['open chapter 12', 'open_chapter_number', { index: 12 }],
  ['chapter number 20', 'open_chapter_number', { index: 20 }],
  ['दूसरा अध्याय खोलो', 'open_chapter_number', { index: 2 }],
  ['छठा अध्याय खोलो', 'open_chapter_number', { index: 6 }],
  ['दसवाँ अध्याय खोलो', 'open_chapter_number', { index: 10 }],
  ['पहिला प्रकरण उघडा', 'open_chapter_number', { index: 1 }],
  ['सहावे प्रकरण उघडा', 'open_chapter_number', { index: 6 }],
  ['दहावे प्रकरण उघडा', 'open_chapter_number', { index: 10 }],
  ['show available subjects', 'list_subjects'],
  ['subjects batao', 'list_subjects'],
  ['विषयों के नाम बताओ', 'list_subjects'],
  ['सभी विषय बताओ', 'list_subjects'],
  ['विषय सांगा', 'list_subjects'],
  ['start practice', 'practice'],
  ['start the assessment', 'assessment'],
  ['next question', 'next_question'],
  ['previous question', 'previous_question'],
  ['pichhla question dobara sunao', 'previous_question'],
  ['next', 'next_question'],
  ['next topic', 'next_topic'],
  ['repeat that', 'repeat'],
  ['check answer', 'check_answer'],
  ['submit', 'submit'],
  ['ask the teacher', 'ask_teacher'],
  ['go back', 'go_back'],
  ['help', 'help'],
  ['open acceleration', 'open_topic', { query: 'acceleration' }],
  ['list topics', 'list_topics'],
  ['show available topics', 'list_topics'],
  ['topics batao', 'list_topics'],
  ['विषयों की सूची बताओ', 'list_topics'],
  ['धड्यांची यादी सांगा', 'list_topics'],
  ['open topic number two', 'open_topic_number', { index: 2 }],
  ['second topic kholo', 'open_topic_number', { index: 2 }],
  ['topic number 3 kholo', 'open_topic_number', { index: 3 }],
  ['open topic number five', 'open_topic_number', { index: 5 }],
  ['पाँचवाँ टॉपिक खोलो', 'open_topic_number', { index: 5 }],
  ['दूसरा टॉपिक खोलो', 'open_topic_number', { index: 2 }],
  ['दुसरा धडा उघडा', 'open_topic_number', { index: 2 }],
  ['focus email', 'focus_email'],
  ['focus password', 'focus_password'],
  ['create account', 'register'],
  ['sign in', 'sign_in'],
  ['set lesson language to Hindi', 'set_language', { field: 'content_language', value: 'hi' }],
  ['change AI explanation language to Hinglish', 'set_language', { field: 'explanation_language', value: 'hinglish' }],
  ['set voice command language to English', 'set_language', { field: 'voice_command_language', value: 'en' }],
  ['set response language to Hindi', 'set_language', { field: 'voice_response_language', value: 'hi' }],
  ['set voice response language to Marathi', 'set_language', { field: 'voice_response_language', value: 'mr' }],
  ['send question', 'send_question'],
  ['my question is what is acceleration', 'dictate_question', { question: 'what is acceleration' }],
  // Confirmation answers and speech control (English, Roman Hindi, Devanagari)
  ['yes', 'yes'], ['haan', 'yes'], ['haan ji', 'yes'], ['हाँ', 'yes'], ['theek hai', 'yes'], ['haan submit karo', 'yes'],
  ['होय', 'yes'],
  ['no', 'no'], ['nahi', 'no'], ['नहीं', 'no'], ['cancel', 'no'],
  ['stop', 'stop_speaking'], ['bas', 'stop_speaking'], ['चुप', 'stop_speaking'], ['band karo', 'stop_speaking'], ['बंद करो', 'stop_speaking'],
  ['stop listening', 'stop_listening'], ['end voice session', 'stop_listening'], ['sunna band karo', 'stop_listening'], ['ऐकणे बंद करा', 'stop_listening'],
  ['log out of all devices', 'logout_all'], ['sign out of all devices', 'logout_all'], ['logout all', 'logout_all'], ['सभी डिवाइस से लॉग आउट', 'logout_all'], ['सर्व उपकरणांवरून साइन आउट', 'logout_all'],
  ['log out', 'logout'], ['sign out', 'logout'], ['लॉग आउट', 'logout'], ['साइन आउट', 'logout'],
  ['mark complete', 'mark_complete'], ['mark lesson complete', 'mark_complete'], ['complete lesson', 'mark_complete'], ['पाठ पूरा करो', 'mark_complete'], ['धडा पूर्ण करा', 'mark_complete'],
  ['read options', 'read_options'], ['विकल्प पढ़ो', 'read_options'], ['पर्याय वाचा', 'read_options'],
  ['next heading', 'next_heading'], ['previous heading', 'previous_heading'],
  ['read page', 'read_page'], ['read this page', 'read_page'], ['page overview', 'read_page'], ['page padho', 'read_page'], ['पेज पढ़ो', 'read_page'], ['पान वाचा', 'read_page'],
  ['pause', 'pause_speaking'], ['ruko', 'pause_speaking'], ['रुको', 'pause_speaking'],
  ['resume', 'resume_speaking'], ['jari rakho', 'resume_speaking'], ['जारी रखो', 'resume_speaking'],
  ['submit karo', 'submit'], ['test jama karo', 'submit'], ['टेस्ट जमा करो', 'submit'],
  ['dobara bolo', 'repeat'], ['phir se', 'repeat'],
  ['agle sawal par jao', 'next_question'], ['pichle prashn', 'previous_question'],
  ['मागील प्रश्न पुन्हा सांगा', 'previous_question'],
  ['dashboard pe chalo', 'dashboard'], ['vapas jao', 'go_back'],
  ['biology class 12 kholo', 'open_subject', { subject: 'biology', classLevel: 12 }],
  ['मला भौतिकशास्त्र शिकायचे आहे', 'open_subject', { subject: 'physics' }],
  ['ganit kholo', 'open_subject', { subject: 'mathematics' }],
  ['acceleration wala topic kholo', 'open_topic', { query: 'acceleration' }],
  ['yes please open physics now', 'open_subject'],
  ['option B', 'select_option', { option: 'B' }],
  ['select c', 'select_option', { option: 'C' }],
  // Regression: "second option" was read as "d option" (the last letter of "second").
  ['second option', 'select_option', { option: 'B' }], ['first option', 'select_option', { option: 'A' }],
  ['third option', 'select_option', { option: 'C' }], ['option number four', 'select_option', { option: 'D' }], ['option 2', 'select_option', { option: 'B' }], ['vikalp do', 'select_option', { option: 'B' }], ['option 5', 'unknown'],
  ['option fourth', 'select_option', { option: 'D' }], ['doosra option', 'select_option', { option: 'B' }],
  ['दूसरा विकल्प', 'select_option', { option: 'B' }], ['विकल्प बी', 'select_option', { option: 'B' }],
  ['vikalp c', 'select_option', { option: 'C' }], ['B', 'select_option', { option: 'B' }], ['d', 'select_option', { option: 'D' }],
  ['option B chuno', 'select_option', { option: 'B' }], ['c option', 'select_option', { option: 'C' }],
  ['send it', 'send_question'], ['and option', 'unknown'],
  ['open snap to stem', 'open_snap_to_stem'],
  ['snap to stem', 'open_snap_to_stem'],
  ['snap stem', 'open_snap_to_stem'],
  ['open snap', 'open_snap_to_stem'],
  ['scan diagram', 'open_snap_to_stem'],
  ['scan textbook', 'open_snap_to_stem'],
  ['open stem lab', 'open_stem'],
  ['open camera', 'snap_open_camera'],
  ['start camera', 'snap_open_camera'],
  ['camera kholo', 'snap_open_camera'],
  ['camera chalu karo', 'snap_open_camera'],
  ['कैमरा खोलो', 'snap_open_camera'],
  ['कॅमेरा सुरू करा', 'snap_open_camera'],
  ['take photo', 'snap_capture_photo'],
  ['click photo', 'snap_capture_photo'],
  ['capture photo', 'snap_capture_photo'],
  ['capture', 'snap_capture_photo'],
  ['snap now', 'snap_capture_photo'],
  ['photo khicho', 'snap_capture_photo'],
  ['photo lo', 'snap_capture_photo'],
  ['फोटो खींचो', 'snap_capture_photo'],
  ['फोटो लो', 'snap_capture_photo'],
  ['फोटो काढा', 'snap_capture_photo'],
  ['close camera', 'snap_close_camera'],
  ['stop camera', 'snap_close_camera'],
  ['camera band karo', 'snap_close_camera'],
  ['कैमरा बंद करो', 'snap_close_camera'],
  ['कॅमेरा बंद करा', 'snap_close_camera'],
  // Regression: "lesson shuru karo" opened a topic called "shuru"; "lesson jari rakho" only resumed speech.
  ['lesson shuru karo', 'start_lesson'], ['पाठ शुरू करो', 'start_lesson'], ['lesson sunao', 'start_lesson'],
  ['lesson jari rakho', 'resume_lesson'], ['lesson continue karo', 'resume_lesson'], ['पाठ जारी रखो', 'resume_lesson'],
  ['my answer is 25', 'dictate_answer', { answer: '25' }],
  ['my answer is five', 'dictate_answer', { answer: 'five' }],
  ['मेरा जवाब है पाँच', 'dictate_answer', { answer: 'पाँच' }],
  ['मेरा उत्तर है 25', 'dictate_answer', { answer: '25' }],
  ['माझे उत्तर आहे पाच', 'dictate_answer', { answer: 'पाच' }],
  ['confirm answer', 'confirm_answer'],
  ['जवाब पक्का', 'confirm_answer'],
  ['correct answer is 25', 'correct_answer', { answer: '25' }],
  ['mera answer galat ho gaya change karo', 'edit_answer'],
  ['जवाब बदलो 25', 'correct_answer', { answer: '25' }],
  ['change my answer to 25', 'correct_answer', { answer: '25' }],
  ['cancel answer', 'cancel_answer'],
  ['जवाब रद्द', 'cancel_answer'],
  ['mera answer minus 2.5 hai', 'dictate_answer'],
  ['start lesson', 'start_lesson'],
  ['पाठ पढ़ो', 'start_lesson'],
  ['resume lesson', 'resume_lesson'],
  ['is concept ko simple Hindi mein samjhao', 'explain_simple', { language: 'hi' }],
  ['explain this in simple Hinglish', 'explain_simple', { language: 'hinglish' }],
  ['explain simply', 'explain_simple'],
  ['is topic ko simple tarike se samjhao', 'explain_simple'],
  ['meri progress batao', 'progress'],
  ['माझी प्रगती सांगा', 'progress'],
  ['continue lesson', 'resume_lesson'],
  ['next section', 'next_section'],
  ['अगला अनुभाग', 'next_section'],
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
  ['sawal bhejo', 'send_question'],
  ['wapas jao', 'go_back'],
  ['dihybrid cross kholo', 'open_topic', { query: 'dihybrid cross' }],
  // Hindi (Devanagari)
  ['भौतिकी खोलो', 'open_subject', { subject: 'physics' }],
  ['गणित खोलो', 'open_subject', { subject: 'mathematics' }],
  ['अगला प्रश्न', 'next_question'],
  ['पिछला प्रश्न।', 'previous_question'],
  ['दोबारा बोलिए', 'repeat'],
  ['जमा करो', 'submit'],
  ['खाता बनाएं', 'register'],
  ['अभ्यास शुरू करो', 'practice'],
  ['पाठ जारी रखो', 'resume_lesson'],
  ['त्वरण खोलो', 'open_topic', { query: 'त्वरण' }],
  // Not commands
  ['what is the colour of the sky', 'unknown'],
  ['', 'unknown'],
]

describe('parseCommand', () => {
  it('does not treat the article "a" in a sentence as option A', () => {
    expect(parseCommand('choose a topic').type).not.toBe('select_option')
    expect(parseCommand('select a chapter please').type).not.toBe('select_option')
  })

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

describe('headphone mode commands', () => {
  it('turns headphone mode on and off in English, Hinglish and Hindi without being read as stop', () => {
    expect(parseCommand('headphone mode on')).toEqual({ type: 'headphone_mode', on: true })
    expect(parseCommand('headphone mode chalu karo')).toEqual({ type: 'headphone_mode', on: true })
    expect(parseCommand('headphone mode band karo')).toEqual({ type: 'headphone_mode', on: false })
    expect(parseCommand('हेडफोन मोड बंद करो')).toEqual({ type: 'headphone_mode', on: false })
    expect(parseCommand('band karo')).toEqual({ type: 'stop_speaking' })
  })
})
