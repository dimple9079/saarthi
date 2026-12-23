/** Spoken/announced responses, in the user's chosen voice-response language (independent of lesson language). */
export type VoiceLang = 'en' | 'hi' | 'hinglish'

type Key =
  | 'opening' | 'not_understood' | 'topic_not_found' | 'not_here' | 'help' | 'listening' | 'no_mic' | 'mic_error'

const M: Record<Key, Record<VoiceLang, (x?: string) => string>> = {
  opening: { en: (x) => `Opening ${x}.`, hi: (x) => `${x} खोल रहे हैं।`, hinglish: (x) => `${x} khol rahe hain.` },
  not_understood: {
    en: () => 'Sorry, I did not understand that command. Say help to hear the commands.',
    hi: () => 'माफ़ कीजिए, यह आदेश समझ नहीं आया। आदेश सुनने के लिए मदद बोलिए।',
    hinglish: () => 'Sorry, yeh command samajh nahi aaya. Commands sunne ke liye help boliye.',
  },
  topic_not_found: {
    en: (x) => `No available topic matches ${x}.`,
    hi: (x) => `${x} से मिलता कोई उपलब्ध टॉपिक नहीं मिला।`,
    hinglish: (x) => `${x} se milta koi available topic nahi mila.`,
  },
  not_here: {
    en: (x) => `${x} is not available on this page.`,
    hi: (x) => `${x} इस पेज पर उपलब्ध नहीं है।`,
    hinglish: (x) => `${x} is page par available nahi hai.`,
  },
  help: {
    en: () => 'You can say: open physics, open acceleration, start practice, start assessment, next question, previous question, check answer, repeat, submit, next topic, ask the teacher, dashboard, or go back.',
    hi: () => 'आप बोल सकते हैं: भौतिकी खोलो, अभ्यास शुरू करो, टेस्ट शुरू करो, अगला प्रश्न, पिछला प्रश्न, जाँचो, दोबारा, जमा करो, अगला टॉपिक, डैशबोर्ड, या वापस।',
    hinglish: () => 'Aap bol sakte hain: physics kholo, acceleration kholo, practice shuru karo, test shuru karo, agla sawal, pichla sawal, check karo, dobara bolo, submit karo, agla topic, teacher se poocho, dashboard, ya wapas jao.',
  },
  listening: { en: () => 'Listening.', hi: () => 'सुन रहे हैं।', hinglish: () => 'Sun rahe hain.' },
  no_mic: {
    en: () => 'Speech recognition is not supported in this browser. Type the command instead.',
    hi: () => 'इस ब्राउज़र में आवाज़ पहचान उपलब्ध नहीं है। आदेश टाइप करें।',
    hinglish: () => 'Is browser mein voice recognition nahi hai. Command type kariye.',
  },
  mic_error: {
    en: () => 'I could not hear a command. Please try again or type it.',
    hi: () => 'कोई आदेश सुनाई नहीं दिया। फिर से कोशिश करें या टाइप करें।',
    hinglish: () => 'Koi command sunai nahi diya. Phir se try kariye ya type kariye.',
  },
}

export const say = (key: Key, lang: VoiceLang, x?: string) => (M[key][lang] ?? M[key].en)(x)

export const SPEECH_LANG: Record<VoiceLang, string> = { en: 'en-IN', hi: 'hi-IN', hinglish: 'en-IN' }
