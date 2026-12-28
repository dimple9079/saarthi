import { describe, expect, it } from 'vitest'
import { parseCommand } from './intents'
import { say, type VoiceLang } from './messages'
import { reply } from './replies'

/**
 * Every command that a spoken help message tells the student to say must be understood by the parser.
 * If a help text names a command, it is listed here with the intent it must produce; if the help text
 * changes, this list must change too, so help and the parser cannot drift apart.
 */
const HELP: { name: string; text: (lang: VoiceLang) => string; commands: Record<VoiceLang, [string, string][]> }[] = [
  {
    name: 'help',
    text: (l) => say('help', l),
    commands: {
      en: [['next section', 'next_section'], ['previous section', 'previous_section'], ['start practice', 'practice'],
        ['next question', 'next_question'], ['previous question', 'previous_question'], ['choose option A', 'select_option'],
        ['confirm answer', 'confirm_answer'], ['change answer', 'edit_answer'], ['cancel answer', 'cancel_answer'],
        ['check answer', 'check_answer'], ['repeat', 'repeat'], ['submit', 'submit'], ['explain this topic simply', 'explain_simple'],
        ['tell me my progress', 'progress'], ['ask the teacher', 'ask_teacher'], ['dashboard', 'dashboard'], ['go back', 'go_back'], ['help', 'help']],
      hi: [['अगला प्रश्न', 'next_question'], ['पिछला प्रश्न', 'previous_question'], ['विकल्प ए चुनो', 'select_option'],
        ['जवाब पक्का', 'confirm_answer'], ['जवाब रद्द', 'cancel_answer'], ['जाँचो', 'check_answer'], ['दोबारा', 'repeat'],
        ['जमा करो', 'submit'], ['इस पाठ को सरल हिंदी में समझाओ', 'explain_simple'], ['मेरी प्रगति बताओ', 'progress'],
        ['शिक्षक से पूछो', 'ask_teacher'], ['डैशबोर्ड', 'dashboard'], ['वापस', 'go_back'], ['मदद', 'help']],
      hinglish: [['next question', 'next_question'], ['option A choose karo', 'select_option'], ['meri progress batao', 'progress'],
        ['teacher se poocho', 'ask_teacher'], ['dashboard', 'dashboard'], ['go back', 'go_back'], ['help', 'help']],
      mr: [],
    },
  },
  {
    name: 'lesson_help',
    text: (l) => say('lesson_help', l),
    commands: {
      en: [['start lesson', 'start_lesson'], ['next section', 'next_section'], ['previous section', 'previous_section'],
        ['resume lesson', 'resume_lesson'], ['repeat', 'repeat'], ['stop', 'stop_speaking'], ['pause', 'pause_speaking'], ['resume', 'resume_speaking']],
      hi: [], hinglish: [], mr: [],
    },
  },
  {
    name: 'answer_help',
    text: (l) => say('answer_help', l),
    commands: {
      en: [['next question', 'next_question'], ['my answer is 5', 'dictate_answer'], ['confirm answer', 'confirm_answer'],
        ['correct answer is 6', 'correct_answer'], ['change answer', 'edit_answer'], ['cancel answer', 'cancel_answer']],
      hi: [], hinglish: [], mr: [],
    },
  },
  {
    name: 'teacher_help',
    text: (l) => say('teacher_help', l),
    commands: { en: [['my question is what is speed', 'dictate_question'], ['send question', 'send_question']], hi: [], hinglish: [], mr: [] },
  },
  {
    name: 'auth_help',
    text: (l) => say('auth_help', l),
    commands: {
      en: [['focus name', 'focus_name'], ['focus email', 'focus_email'], ['focus password', 'focus_password'], ['focus class', 'focus_class'],
        ['create account', 'register'], ['sign in', 'sign_in'], ['help', 'help']],
      hi: [], hinglish: [['focus email', 'focus_email'], ['create account', 'register'], ['sign in', 'sign_in']], mr: [],
    },
  },
  {
    name: 'settings_help',
    text: (l) => reply('settings_help', l),
    commands: {
      en: [['set lesson language to Hindi', 'set_language'], ['set explanation language to Hinglish', 'set_language'],
        ['set voice response language to Marathi', 'set_language'], ['headphone mode on', 'headphone_mode'], ['headphone mode off', 'headphone_mode']],
      hi: [['हेडफोन मोड चालू', 'headphone_mode'], ['हेडफोन मोड बंद', 'headphone_mode']], hinglish: [['headphone mode on', 'headphone_mode']], mr: [],
    },
  },
  {
    name: 'practice_complete',
    text: (l) => reply('practice_complete', l, 2, 3),
    commands: {
      en: [['take the assessment', 'assessment'], ['repeat', 'repeat'], ['go back', 'go_back']],
      hi: [['टेस्ट शुरू करो', 'assessment'], ['दोबारा', 'repeat'], ['वापस', 'go_back']],
      hinglish: [['test shuru karo', 'assessment'], ['repeat', 'repeat'], ['wapas', 'go_back']], mr: [],
    },
  },
  {
    name: 'lesson_end',
    text: (l) => reply('lesson_end', l, 'Speed'),
    commands: {
      en: [['mark complete', 'mark_complete'], ['start practice', 'practice'], ['take the assessment', 'assessment']],
      hi: [['पाठ पूरा करो', 'mark_complete'], ['अभ्यास शुरू करो', 'practice'], ['टेस्ट शुरू करो', 'assessment']],
      hinglish: [['mark complete', 'mark_complete'], ['practice shuru karo', 'practice'], ['test shuru karo', 'assessment']], mr: [],
    },
  },
  {
    name: 'continue_opening',
    text: (l) => reply('continue_opening', l, 'Speed'),
    commands: {
      en: [['resume lesson', 'resume_lesson'], ['start practice', 'practice']],
      hi: [['पाठ जारी रखो', 'resume_lesson'], ['अभ्यास शुरू करो', 'practice']],
      hinglish: [['lesson jari rakho', 'resume_lesson'], ['practice shuru karo', 'practice']], mr: [],
    },
  },
  {
    name: 'say_next_question',
    text: (l) => reply('say_next_question', l),
    commands: { en: [['next question', 'next_question']], hi: [['अगला प्रश्न', 'next_question']], hinglish: [['agla sawal', 'next_question']], mr: [] },
  },
  {
    name: 'heard_pending',
    text: (l) => reply('heard_pending', l, 'option A', 1),
    commands: {
      en: [['yes', 'yes'], ['no', 'no'], ['correct answer is 5', 'correct_answer']],
      hi: [['हाँ', 'yes'], ['नहीं', 'no']], hinglish: [['haan', 'yes'], ['nahi', 'no'], ['correct answer is 5', 'correct_answer']], mr: [],
    },
  },
  {
    name: 'no_lessons_started',
    text: (l) => reply('no_lessons_started', l),
    commands: { en: [['open physics', 'open_subject']], hi: [['भौतिकी खोलो', 'open_subject']], hinglish: [['physics kholo', 'open_subject']], mr: [] },
  },
]

// Where the help text groups commands ("next or previous section"), the grouped wording that must appear.
const IN_TEXT: Record<string, string> = {
  'next section': 'previous section', 'next question': 'previous question', 'अगला प्रश्न': 'पिछला प्रश्न',
  'set voice response language to marathi': 'response language', 'headphone mode off': 'headphone mode on or off',
  'हेडफोन मोड बंद': 'हेडफोन मोड चालू या बंद',
}

describe('spoken help only names commands the parser understands', () => {
  for (const h of HELP) {
    for (const lang of Object.keys(h.commands) as VoiceLang[]) {
      for (const [command, intent] of h.commands[lang]) {
        it(`${h.name} (${lang}): "${command}" is in the help text and parses as ${intent}`, () => {
          const words = command.replace(/ \d+$| what is speed$| A$/u, '').toLowerCase()
          const text = h.text(lang).toLowerCase()
          if (!['choose option a', 'option a choose karo', 'विकल्प ए चुनो'].includes(command.toLowerCase())) {
            const options = [words.split(' to ')[0], IN_TEXT[command.toLowerCase()]].filter(Boolean)
            expect(options.some((o) => text.includes(o)), `help text for ${h.name} should mention "${options.join('" or "')}": ${text}`).toBe(true)
          }
          expect(parseCommand(command).type).toBe(intent)
        })
      }
    }
  }
})
