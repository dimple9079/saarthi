/** Spoken/announced responses, in the user's chosen voice-response language (independent of lesson language). */
export type VoiceLang = 'en' | 'hi' | 'hinglish'

type Key =
  | 'opening' | 'not_understood' | 'topic_not_found' | 'not_here' | 'help' | 'listening' | 'no_mic' | 'mic_error'
  | 'mic_denied' | 'mic_missing' | 'mic_network' | 'confirm_submit' | 'cancelled' | 'nothing_to_confirm' | 'ambiguous_topic'
  | 'stopped' | 'paused' | 'resumed' | 'nothing_to_repeat'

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
  mic_denied: {
    en: () => 'Microphone permission is blocked. Allow the microphone in your browser settings for this site, or type the command.',
    hi: () => 'माइक्रोफ़ोन की अनुमति बंद है। ब्राउज़र सेटिंग में इस साइट के लिए माइक्रोफ़ोन चालू करें, या आदेश टाइप करें।',
    hinglish: () => 'Microphone permission blocked hai. Browser settings mein is site ke liye microphone allow kariye, ya command type kariye.',
  },
  mic_missing: {
    en: () => 'No microphone was found. Connect a microphone or type the command.',
    hi: () => 'कोई माइक्रोफ़ोन नहीं मिला। माइक्रोफ़ोन जोड़ें या आदेश टाइप करें।',
    hinglish: () => 'Koi microphone nahi mila. Microphone connect kariye ya command type kariye.',
  },
  mic_network: {
    en: () => 'The speech recognition service could not be reached. Check your internet connection, or type the command.',
    hi: () => 'आवाज़ पहचान सेवा से जुड़ नहीं पाए। इंटरनेट जाँचें, या आदेश टाइप करें।',
    hinglish: () => 'Speech recognition service se connect nahi ho paya. Internet check kariye, ya command type kariye.',
  },
  confirm_submit: {
    en: () => 'Do you want to submit the assessment now? Say yes to submit, or no to cancel.',
    hi: () => 'क्या आप अभी टेस्ट जमा करना चाहते हैं? जमा करने के लिए हाँ बोलिए, या रद्द करने के लिए नहीं।',
    hinglish: () => 'Kya aap abhi assessment submit karna chahte hain? Submit ke liye haan boliye, ya cancel ke liye nahi.',
  },
  cancelled: { en: () => 'Cancelled. Nothing was submitted.', hi: () => 'रद्द किया। कुछ भी जमा नहीं हुआ।', hinglish: () => 'Cancel kar diya. Kuch submit nahi hua.' },
  nothing_to_confirm: {
    en: () => 'There is nothing waiting for confirmation.',
    hi: () => 'पुष्टि के लिए कुछ भी बाकी नहीं है।',
    hinglish: () => 'Confirm karne ke liye kuch pending nahi hai.',
  },
  ambiguous_topic: {
    en: (x) => `More than one topic matches: ${x}. Please say the full topic name.`,
    hi: (x) => `एक से अधिक टॉपिक मिले: ${x}। कृपया पूरा नाम बोलिए।`,
    hinglish: (x) => `Ek se zyada topic mile: ${x}. Please poora topic naam boliye.`,
  },
  stopped: { en: () => 'Stopped.', hi: () => 'रोक दिया।', hinglish: () => 'Rok diya.' },
  paused: { en: () => 'Paused. Say resume to continue.', hi: () => 'रोका गया। आगे सुनने के लिए जारी रखो बोलिए।', hinglish: () => 'Pause kiya. Continue ke liye resume boliye.' },
  resumed: { en: () => '', hi: () => '', hinglish: () => '' },
  nothing_to_repeat: { en: () => 'There is nothing to repeat yet.', hi: () => 'दोहराने के लिए अभी कुछ नहीं है।', hinglish: () => 'Repeat karne ke liye abhi kuch nahi hai.' },
}

export const say = (key: Key, lang: VoiceLang, x?: string) => (M[key][lang] ?? M[key].en)(x)

export const SPEECH_LANG: Record<VoiceLang, string> = { en: 'en-IN', hi: 'hi-IN', hinglish: 'en-IN' }
