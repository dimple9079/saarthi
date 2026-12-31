/** Spoken/announced responses, in the user's chosen voice-response language (independent of lesson language). */
export type VoiceLang = 'en' | 'hi' | 'hinglish' | 'mr'
type ExistingVoiceLang = Exclude<VoiceLang, 'mr'>

type Key =
  | 'opening' | 'not_understood' | 'topic_not_found' | 'not_here' | 'help' | 'listening' | 'no_mic' | 'mic_error'
  | 'mic_denied' | 'mic_missing' | 'mic_network' | 'confirm_submit' | 'cancelled' | 'nothing_to_confirm' | 'ambiguous_topic'
  | 'stopped' | 'paused' | 'doubt_prompt' | 'resumed' | 'nothing_to_repeat' | 'auth_help' | 'permission_notice'
  | 'question_captured' | 'question_submitting' | 'field_focused'
  | 'confirm_signin' | 'confirm_register'
  | 'headphone_on' | 'headphone_off' | 'answer_heard' | 'answer_entered' | 'answer_discarded' | 'answer_no_active'
  | 'answer_nothing_pending' | 'answer_question_missing' | 'answer_help' | 'lesson_help' | 'teacher_help'
  | 'session_ended' | 'session_silence' | 'confirm_logout' | 'logged_out' | 'confirm_logout_all' | 'logged_out_all' | 'no_headings'

const M: Record<Key, Record<ExistingVoiceLang, (x?: string) => string>> = {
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
    en: () => 'You can say: open a subject or topic, list topics, open topic number two, start or resume the lesson, next or previous section, start practice or assessment, next or previous question, choose option A, my answer is, confirm answer, correct answer is, change answer, cancel answer, check answer, repeat, submit, explain this topic simply, tell me my progress, ask the teacher, dashboard, go back, or help.',
    hi: () => 'आप बोल सकते हैं: विषय या टॉपिक खोलो, विषयों की सूची बताओ, दूसरा टॉपिक खोलो, पाठ पढ़ो या जारी रखो, अगला या पिछला अनुभाग, अभ्यास या टेस्ट शुरू करो, अगला या पिछला प्रश्न, विकल्प ए चुनो, मेरा जवाब है, जवाब पक्का, जवाब बदलो, जवाब रद्द, जाँचो, दोबारा, जमा करो, इस पाठ को सरल हिंदी में समझाओ, मेरी प्रगति बताओ, शिक्षक से पूछो, डैशबोर्ड, वापस, या मदद।',
    hinglish: () => 'Aap bol sakte hain: subject ya topic kholo, topics batao, open topic number two, lesson start ya resume karo, next ya previous section, practice ya assessment start karo, next ya previous question, option A choose karo, my answer is, confirm answer, correct answer is, change answer, cancel answer, check answer, repeat, submit, explain this topic simply, meri progress batao, teacher se poocho, dashboard, go back, ya help.',
  },
  auth_help: {
    en: () => 'You can say focus name, focus email, focus password, focus class, create account, sign in, or help. For your security, enter passwords with your screen reader, keyboard, or password manager. Never speak a password.',
    hi: () => 'आप नाम पर जाएँ, ईमेल पर जाएँ, पासवर्ड पर जाएँ, कक्षा पर जाएँ, खाता बनाएँ, साइन इन, या मदद बोल सकते हैं। सुरक्षा के लिए पासवर्ड स्क्रीन रीडर, कीबोर्ड या पासवर्ड मैनेजर से भरें। पासवर्ड बोलकर न बताएं।',
    hinglish: () => 'Aap focus name, focus email, focus password, focus class, create account, sign in, ya help bol sakte hain. Security ke liye password screen reader, keyboard ya password manager se bhariye. Password kabhi bolkar na batayein.',
  },
  permission_notice: {
    en: () => 'Voice recognition needs microphone permission from your browser. The browser may send audio to its speech service. Never speak your password.',
    hi: () => 'आवाज़ पहचान के लिए ब्राउज़र को माइक्रोफ़ोन की अनुमति चाहिए। ब्राउज़र ऑडियो को अपनी आवाज़ सेवा पर भेज सकता है। पासवर्ड कभी बोलकर न बताएं।',
    hinglish: () => 'Voice recognition ke liye browser microphone permission maangega. Browser audio apni speech service ko bhej sakta hai. Password kabhi bolkar na batayein.',
  },
  question_captured: {
    en: () => 'Question entered. Say send question to ask the AI Teacher.',
    hi: () => 'सवाल दर्ज हो गया। AI Teacher से पूछने के लिए सवाल भेजो बोलिए।',
    hinglish: () => 'Question enter ho gaya. AI Teacher se poochne ke liye send question boliye.',
  },
  question_submitting: {
    en: () => 'Sending your question to the AI Teacher.',
    hi: () => 'आपका सवाल AI Teacher को भेज रहे हैं।',
    hinglish: () => 'Aapka question AI Teacher ko bhej rahe hain.',
  },
  field_focused: {
    en: (x) => `${x} field focused.`,
    hi: (x) => `${x} फ़ील्ड पर फ़ोकस किया।`,
    hinglish: (x) => `${x} field par focus kiya.`,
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
  confirm_signin: {
    en: () => 'Do you want to sign in now? Say yes to continue, or no to cancel.',
    hi: () => 'क्या आप अभी साइन इन करना चाहते हैं? आगे बढ़ने के लिए हाँ, या रद्द करने के लिए नहीं बोलिए।',
    hinglish: () => 'Kya aap abhi sign in karna chahte hain? Aage badhne ke liye haan boliye, ya cancel ke liye nahi.',
  },
  confirm_register: {
    en: () => 'Do you want to create this account now? Say yes to continue, or no to cancel.',
    hi: () => 'क्या आप अभी यह खाता बनाना चाहते हैं? आगे बढ़ने के लिए हाँ, या रद्द करने के लिए नहीं बोलिए।',
    hinglish: () => 'Kya aap abhi account banana chahte hain? Aage badhne ke liye haan boliye, ya cancel ke liye nahi.',
  },
  headphone_on: {
    en: () => 'Headphone mode is on. While I am speaking you can say stop, pause, repeat, or next section to interrupt me. Use headphones, otherwise the microphone may hear my voice.',
    hi: () => 'हेडफोन मोड चालू है। मेरे बोलते समय आप रुको, बंद करो, दोबारा या अगला अनुभाग बोलकर मुझे रोक सकते हैं। हेडफोन लगाइए, वरना माइक्रोफोन मेरी आवाज़ सुन सकता है।',
    hinglish: () => 'Headphone mode on hai. Mere bolte waqt aap ruko, band karo, dobara ya next section bolkar mujhe rok sakte hain. Headphones lagaiye, warna mic meri awaaz sun sakta hai.',
  },
  headphone_off: {
    en: () => 'Headphone mode is off. Say pause or stop in the short gap after I finish speaking, or press Escape.',
    hi: () => 'हेडफोन मोड बंद है। मेरे बोलने के बाद के छोटे अंतराल में रुको या बंद करो बोलें, या Escape दबाएँ।',
    hinglish: () => 'Headphone mode off hai. Mere bolne ke baad chhote gap mein ruko ya band karo boliye, ya Escape dabaiye.',
  },
  answer_heard: {
    en: (x) => `I heard ${x}. Say yes or confirm answer to enter it, say correct answer is followed by your correction, or say no to cancel.`,
    hi: (x) => `मैंने ${x} सुना। जवाब दर्ज करने के लिए हाँ या जवाब पक्का बोलें, सुधार के लिए जवाब बदलो के बाद सही जवाब बोलें, या रद्द करने के लिए नहीं बोलें।`,
    hinglish: (x) => `Maine ${x} suna. Enter karne ke liye haan ya confirm answer boliye, correction ke liye jawab badlo ke baad sahi jawab boliye, ya cancel ke liye nahi boliye.`,
  },
  answer_entered: {
    en: (x) => `Entered ${x}.`,
    hi: (x) => `${x} दर्ज किया।`,
    hinglish: (x) => `${x} enter kiya.`,
  },
  answer_discarded: {
    en: (x) => `Discarded the dictated answer for question ${x}.`,
    hi: (x) => `प्रश्न ${x} का बोला हुआ जवाब हटा दिया।`,
    hinglish: (x) => `Question ${x} ka bola hua jawab hata diya.`,
  },
  answer_no_active: {
    en: () => 'There is no active question to answer.',
    hi: () => 'जवाब देने के लिए कोई सक्रिय प्रश्न नहीं है।',
    hinglish: () => 'Jawab dene ke liye koi active question nahi hai.',
  },
  answer_nothing_pending: {
    en: () => 'There is no dictated answer waiting for confirmation.',
    hi: () => 'पुष्टि के लिए कोई बोला हुआ जवाब बाकी नहीं है।',
    hinglish: () => 'Confirm karne ke liye koi bola hua jawab pending nahi hai.',
  },
  answer_question_missing: {
    en: () => 'That question is no longer available. Dictate the answer again.',
    hi: () => 'वह प्रश्न अब उपलब्ध नहीं है। जवाब फिर से बोलें।',
    hinglish: () => 'Woh question ab available nahi hai. Jawab phir se boliye.',
  },
  answer_help: {
    en: () => 'Say next question, my answer is followed by your answer, then confirm answer. To change a dictated answer, say correct answer is followed by the correction. To edit it yourself, say change answer; say cancel answer to discard it. You can also type.',
    hi: () => 'अगले प्रश्न के लिए अगला प्रश्न बोलें। जवाब बोलने के लिए मेरा जवाब है के बाद जवाब बोलें, फिर जवाब पक्का बोलें। सुधार बोलने के लिए जवाब बदलो के बाद सही जवाब बोलें। खुद बदलने के लिए जवाब बदलना है बोलें, या हटाने के लिए जवाब रद्द बोलें। जवाब टाइप भी कर सकते हैं।',
    hinglish: () => 'Agla question boliye. Jawab ke liye mera answer is ke baad jawab boliye, phir confirm answer boliye. Bolkar correction ke liye correct answer is aur correction boliye. Khud edit ke liye change answer boliye, ya cancel answer se discard karein. Type bhi kar sakte hain.',
  },
  lesson_help: {
    en: () => 'Say start lesson for the overview, next section or previous section to move, resume lesson to continue from the saved place, repeat to hear the current section, and stop, pause, or resume to control speech.',
    hi: () => 'सारांश सुनने के लिए पाठ पढ़ो बोलें। आगे या पीछे जाने के लिए अगला अनुभाग या पिछला अनुभाग बोलें। सहेजी जगह से सुनने के लिए पाठ जारी रखो, वर्तमान भाग के लिए दोबारा, आवाज़ रोकने के लिए बंद करो, अस्थायी रूप से रोकने के लिए रुको, और आगे चलाने के लिए जारी रखो बोलें।',
    hinglish: () => 'Overview ke liye lesson start boliye. Aage ya peeche jane ke liye next section ya previous section. Saved jagah se resume lesson, current section ke liye repeat, aur speech control ke liye stop, pause ya resume boliye.',
  },
  teacher_help: {
    en: () => 'Say my question is followed by your question, then send question. The AI Teacher response is spoken when browser speech synthesis is available. You can also type the question and use Ask.',
    hi: () => 'सवाल बोलने के लिए मेरा सवाल है के बाद अपना सवाल बोलें, फिर सवाल भेजो बोलें। ब्राउज़र की आवाज़ सुविधा उपलब्ध होने पर AI Teacher का जवाब सुनाया जाएगा। आप सवाल टाइप करके पूछें भी चुन सकते हैं।',
    hinglish: () => 'Question ke liye mera sawal hai ke baad apna sawal boliye, phir send question boliye. Browser speech synthesis available ho to AI Teacher ka jawab bola jayega. Type karke Ask bhi kar sakte hain.',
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
  doubt_prompt: {
    en: () => 'Paused. Go ahead and ask your doubt. Say resume when you want to continue the lesson.',
    hi: () => 'रोका गया। अपना सवाल बोलिए। पाठ आगे सुनने के लिए जारी रखो बोलिए।',
    hinglish: () => 'Pause kiya. Apna doubt boliye. Lesson aage sunne ke liye resume boliye.',
  },
  resumed: { en: () => '', hi: () => '', hinglish: () => '' },
  nothing_to_repeat: { en: () => 'There is nothing to repeat yet.', hi: () => 'दोहराने के लिए अभी कुछ नहीं है।', hinglish: () => 'Repeat karne ke liye abhi kuch nahi hai.' },
  session_ended: {
    en: () => 'Voice session ended.',
    hi: () => 'आवाज़ सत्र बंद हुआ।',
    hinglish: () => 'Voice session band ho gaya.',
  },
  session_silence: {
    en: () => 'Voice session ended after a long silence. Press Alt Shift V to start again.',
    hi: () => 'देर तक आवाज़ न आने पर सत्र बंद हुआ। फिर शुरू करने के लिए Alt Shift V दबाएँ।',
    hinglish: () => 'Kaafi der chup rehne par session band hua. Dobara Alt Shift V dabaiye.',
  },
  confirm_logout: {
    en: () => 'Do you want to sign out? Say yes to sign out, or no to stay signed in.',
    hi: () => 'क्या आप साइन आउट करना चाहते हैं? साइन आउट के लिए हाँ, या बने रहने के लिए नहीं बोलिए।',
    hinglish: () => 'Kya aap sign out karna chahte hain? Sign out ke liye haan boliye, ya rehne ke liye nahi.',
  },
  logged_out: {
    en: () => 'You have signed out.',
    hi: () => 'आप साइन आउट हो गए हैं।',
    hinglish: () => 'Aap sign out ho gaye hain.',
  },
  confirm_logout_all: {
    en: () => 'Do you want to sign out of all devices? Say yes to sign out everywhere, or no to cancel.',
    hi: () => 'क्या आप सभी डिवाइस से साइन आउट करना चाहते हैं? सभी जगह साइन आउट के लिए हाँ, या रद्द करने के लिए नहीं बोलिए।',
    hinglish: () => 'Kya aap sabhi devices se sign out karna chahte hain? Haan boliye ya cancel ke liye nahi.',
  },
  logged_out_all: {
    en: () => 'You have signed out of all devices.',
    hi: () => 'आप सभी डिवाइस से साइन आउट हो गए हैं।',
    hinglish: () => 'Aap sabhi devices se sign out ho gaye hain.',
  },
  no_headings: {
    en: () => 'There are no more headings on this page.',
    hi: () => 'इस पेज पर और कोई शीर्षक नहीं है।',
    hinglish: () => 'Is page par aur koi heading nahi hai.',
  },
}

const MR: Partial<Record<Key, (x?: string) => string>> = {
  opening: (x) => `${x} उघडत आहे.`,
  not_understood: () => 'माफ करा, तुमची आज्ञा समजली नाही. मदतीसाठी मदत म्हणा.',
  topic_not_found: (x) => `${x} शी जुळणारा उपलब्ध धडा सापडला नाही.`,
  not_here: (x) => `${x} या पानावर उपलब्ध नाही.`,
  help: () => 'तुम्ही विषय किंवा धडा उघडा, धड्यांची यादी सांगा, दुसरा धडा उघडा, पुढचा किंवा मागचा प्रश्न, उत्तर सांगा, उत्तर निश्चित करा, उत्तर बदला, उत्तर रद्द करा, प्रगती सांगा, धडा सोप्या भाषेत समजावून सांगा, शिक्षकांना विचारा, मागे जा किंवा मदत असे म्हणू शकता.',
  auth_help: () => 'नाव, ईमेल, पासवर्ड किंवा वर्गाच्या जागेवर जा, खाते तयार करा किंवा साइन इन असे म्हणा. सुरक्षिततेसाठी पासवर्ड स्क्रीन रीडर, कीबोर्ड किंवा पासवर्ड व्यवस्थापक वापरून भरा. पासवर्ड बोलू नका.',
  permission_notice: () => 'आवाज ओळखण्यासाठी ब्राउझरला मायक्रोफोनची परवानगी आवश्यक आहे. ब्राउझर आवाज सेवा वापरू शकतो. पासवर्ड बोलू नका.',
  question_captured: () => 'प्रश्न लिहिला आहे. AI शिक्षकांना विचारण्यासाठी प्रश्न पाठवा असे म्हणा.',
  question_submitting: () => 'तुमचा प्रश्न AI शिक्षकांकडे पाठवत आहे.',
  field_focused: (x) => `${x} जागेवर फोकस आहे.`,
  listening: () => 'ऐकत आहे.',
  no_mic: () => 'या ब्राउझरमध्ये आवाज ओळख उपलब्ध नाही. त्याऐवजी आदेश टाइप करा.',
  mic_error: () => 'आवाजातील आदेश समजला नाही. पुन्हा प्रयत्न करा किंवा आदेश टाइप करा.',
  mic_denied: () => 'मायक्रोफोनची परवानगी बंद आहे. ब्राउझर सेटिंगमध्ये या साइटसाठी परवानगी द्या किंवा आदेश टाइप करा.',
  mic_missing: () => 'मायक्रोफोन सापडला नाही. मायक्रोफोन जोडा किंवा आदेश टाइप करा.',
  mic_network: () => 'आवाज ओळख सेवा उपलब्ध नाही. इंटरनेट तपासा किंवा आदेश टाइप करा.',
  confirm_submit: () => 'तुम्हाला ही चाचणी आत्ताच जमा करायची आहे का? होय म्हणा किंवा रद्द करण्यासाठी नाही म्हणा.',
  confirm_signin: () => 'आत्ता साइन इन करायचे आहे का? पुढे जाण्यासाठी होय किंवा रद्द करण्यासाठी नाही म्हणा.',
  confirm_register: () => 'हे खाते तयार करायचे आहे का? पुढे जाण्यासाठी होय किंवा रद्द करण्यासाठी नाही म्हणा.',
  answer_heard: (x) => `प्रश्न ${x} साठीचे उत्तर ऐकले. नोंदवण्यासाठी होय किंवा उत्तर निश्चित करा, सुधारण्यासाठी योग्य उत्तर सांगा किंवा रद्द करण्यासाठी नाही म्हणा.`,
  answer_entered: (x) => `${x} नोंदवले.`,
  answer_discarded: (x) => `प्रश्न ${x} साठी सांगितलेले उत्तर काढून टाकले.`,
  answer_no_active: () => 'उत्तर देण्यासाठी सक्रिय प्रश्न नाही.',
  answer_nothing_pending: () => 'पुष्टीसाठी सांगितलेले उत्तर शिल्लक नाही.',
  answer_question_missing: () => 'तो प्रश्न आता उपलब्ध नाही. उत्तर पुन्हा सांगा.',
  answer_help: () => 'पुढच्या प्रश्नासाठी पुढचा प्रश्न म्हणा. उत्तर सांगून उत्तर निश्चित करा. उत्तर बदलण्यासाठी योग्य उत्तर सांगा आणि सुधारित उत्तर बोला. स्वतः संपादित करण्यासाठी उत्तर बदला, किंवा उत्तर टाकून देण्यासाठी उत्तर रद्द करा म्हणा.',
  lesson_help: () => 'धड्याचा सारांश ऐकण्यासाठी धडा सुरू करा म्हणा. पुढे किंवा मागे जाण्यासाठी पुढचा विभाग किंवा मागचा विभाग म्हणा. जतन केलेल्या ठिकाणाहून सुरू करण्यासाठी धडा पुढे चालू ठेवा म्हणा. पुन्हा, थांबा, विराम किंवा सुरू करा असेही म्हणू शकता.',
  teacher_help: () => 'तुमचा प्रश्न बोलून झाल्यावर प्रश्न पाठवा असे म्हणा. ब्राउझरचा आवाज उपलब्ध असल्यास AI शिक्षकांचे उत्तर ऐकू येईल. प्रश्न टाइप करून विचारा हेही वापरू शकता.',
  cancelled: () => 'रद्द केले. काहीही जमा झाले नाही.',
  nothing_to_confirm: () => 'पुष्टीसाठी काहीही शिल्लक नाही.',
  ambiguous_topic: (x) => `एकापेक्षा जास्त धडे जुळतात: ${x}. कृपया पूर्ण नाव सांगा.`,
  stopped: () => 'थांबवले.',
  paused: () => 'विराम दिला. पुढे ऐकण्यासाठी सुरू करा म्हणा.',
  doubt_prompt: () => 'विराम दिला. तुमची शंका विचारा. धडा पुढे ऐकण्यासाठी सुरू करा म्हणा.',
  resumed: () => '',
  nothing_to_repeat: () => 'पुन्हा ऐकण्यासाठी काहीही नाही.',
  session_ended: () => 'आवाज सत्र बंद झाले.',
  session_silence: () => 'खूप वेळ शांत राहिल्याने आवाज सत्र बंद झाले. पुन्हा सुरू करण्यासाठी Alt Shift V दाबा.',
  confirm_logout: () => 'तुम्हाला साइन आउट करायचे आहे का? साइन आउटसाठी होय किंवा राहण्यासाठी नाही म्हणा.',
  logged_out: () => 'तुम्ही साइन आउट झाले आहात.',
  confirm_logout_all: () => 'तुम्हाला सर्व उपकरणांवरून साइन आउट करायचे आहे का? होय किंवा रद्द करण्यासाठी नाही म्हणा.',
  logged_out_all: () => 'तुम्ही सर्व उपकरणांवरून साइन आउट झाले आहात.',
  no_headings: () => 'या पानावर आणखी शीर्षके नाहीत.',
  headphone_on: () => 'हेडफोन मोड चालू आहे. मी बोलत असताना थांबा, विराम, पुन्हा किंवा पुढचा विभाग म्हणून तुम्ही मला थांबवू शकता. हेडफोन वापरा, नाहीतर मायक्रोफोन माझा आवाज ऐकू शकतो.',
  headphone_off: () => 'हेडफोन मोड बंद आहे. मी बोलणे संपवल्यानंतरच्या छोट्या अंतरात थांबा म्हणा, किंवा Escape दाबा.',
}

export const say = (key: Key, lang: VoiceLang, x?: string) =>
  (lang === 'mr' ? MR[key] ?? M[key].en : M[key][lang])(x)

export const SPEECH_LANG: Record<VoiceLang, string> = { en: 'en-IN', hi: 'hi-IN', hinglish: 'en-IN', mr: 'mr-IN' }
