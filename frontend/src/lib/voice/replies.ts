/**
 * Spoken replies that pages give to voice commands, in the student's voice response language.
 * Every entry must have English, Hindi and Hinglish (enforced by the type); Marathi falls back to English when missing.
 * Lesson and question content itself stays in the lesson language; only SAARTHI's own words are translated here.
 */
import type { VoiceLang } from './messages'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Fn = (...args: any[]) => string
interface Entry<F extends Fn> { en: F; hi: F; hinglish: F; mr?: F }
const e = <F extends Fn>(entry: Entry<F>) => entry

const list = (n: number[]) => n.join(', ')

export const R = {
  // Questions (practice and assessment)
  no_questions: e({
    en: () => 'There are no questions on this page.',
    hi: () => 'इस पेज पर कोई प्रश्न नहीं है।',
    hinglish: () => 'Is page par koi question nahi hai.',
    mr: () => 'या पानावर कोणताही प्रश्न नाही.',
  }),
  last_question: e({
    en: () => 'This is the last question.',
    hi: () => 'यह आखिरी प्रश्न है।',
    hinglish: () => 'Yeh aakhri question hai.',
    mr: () => 'हा शेवटचा प्रश्न आहे.',
  }),
  first_question: e({
    en: () => 'This is the first question.',
    hi: () => 'यह पहला प्रश्न है।',
    hinglish: () => 'Yeh pehla question hai.',
    mr: () => 'हा पहिला प्रश्न आहे.',
  }),
  pending_answer_first: e({
    en: (n: number) => `Question ${n} has an unconfirmed dictated answer. Say yes to keep it, no to discard it, or correct answer is followed by the correction.`,
    hi: (n: number) => `प्रश्न ${n} का बोला गया उत्तर अभी पक्का नहीं हुआ है। रखने के लिए हाँ, हटाने के लिए नहीं, या सुधारने के लिए सही उत्तर है बोलिए।`,
    hinglish: (n: number) => `Question ${n} ka bola hua answer abhi confirm nahi hua. Rakhne ke liye haan, hatane ke liye nahi, ya sudharne ke liye correct answer is boliye.`,
    mr: (n: number) => `प्रश्न ${n} चे सांगितलेले उत्तर अजून निश्चित झाले नाही. ठेवण्यासाठी होय, काढण्यासाठी नाही, किंवा सुधारण्यासाठी योग्य उत्तर सांगा.`,
  }),
  heard_pending: e({
    en: (spoken: string, n: number) => `I heard ${spoken} for question ${n}. Say yes to keep it, no to discard it, or correct answer is followed by your correction.`,
    hi: (spoken: string, n: number) => `प्रश्न ${n} के लिए मैंने ${spoken} सुना। रखने के लिए हाँ, हटाने के लिए नहीं, या सुधारने के लिए सही उत्तर है बोलिए।`,
    hinglish: (spoken: string, n: number) => `Question ${n} ke liye maine ${spoken} suna. Rakhne ke liye haan, hatane ke liye nahi, ya correct answer is ke baad sahi jawab boliye.`,
    mr: (spoken: string, n: number) => `प्रश्न ${n} साठी मी ${spoken} ऐकले. ठेवण्यासाठी होय, काढण्यासाठी नाही, किंवा योग्य उत्तर सांगा.`,
  }),
  no_question_to_edit: e({
    en: () => 'There is no active question to edit.',
    hi: () => 'बदलने के लिए कोई प्रश्न चुना हुआ नहीं है।',
    hinglish: () => 'Edit karne ke liye koi active question nahi hai.',
    mr: () => 'बदलण्यासाठी कोणताही प्रश्न निवडलेला नाही.',
  }),
  answer_field_focused: e({
    en: (n: number) => `Question ${n}: answer field focused.`,
    hi: (n: number) => `प्रश्न ${n}: उत्तर लिखने की जगह पर फोकस है।`,
    hinglish: (n: number) => `Question ${n}: answer field par focus hai.`,
    mr: (n: number) => `प्रश्न ${n}: उत्तराच्या जागेवर फोकस आहे.`,
  }),
  question_n: e({
    en: (n: number) => `Question ${n}:`,
    hi: (n: number) => `प्रश्न ${n}:`,
    hinglish: (n: number) => `Question ${n}:`,
    mr: (n: number) => `प्रश्न ${n}:`,
  }),
  answer_needed: e({
    en: (n: number) => `Question ${n}: please give an answer before checking.`,
    hi: (n: number) => `प्रश्न ${n}: जाँचने से पहले उत्तर दीजिए।`,
    hinglish: (n: number) => `Question ${n}: check karne se pehle answer dijiye.`,
    mr: (n: number) => `प्रश्न ${n}: तपासण्यापूर्वी उत्तर द्या.`,
  }),
  // Practice
  say_next_question: e({
    en: () => 'Say next question to continue.',
    hi: () => 'आगे बढ़ने के लिए अगला प्रश्न बोलिए।',
    hinglish: () => 'Aage badhne ke liye next question ya agla sawal boliye.',
    mr: () => 'पुढे जाण्यासाठी पुढचा प्रश्न म्हणा.',
  }),
  not_checked_yet: e({
    en: (n: number[]) => `Questions ${list(n)} are not checked yet.`,
    hi: (n: number[]) => `प्रश्न ${list(n)} अभी जाँचे नहीं गए हैं।`,
    hinglish: (n: number[]) => `Questions ${list(n)} abhi check nahi hue hain.`,
    mr: (n: number[]) => `प्रश्न ${list(n)} अजून तपासले नाहीत.`,
  }),
  last_question_unchecked: e({
    en: (n: number[]) => `This is the last question. Questions ${list(n)} are not checked yet. Say previous question to go back.`,
    hi: (n: number[]) => `यह आखिरी प्रश्न है। प्रश्न ${list(n)} अभी जाँचे नहीं गए हैं। वापस जाने के लिए पिछला प्रश्न बोलिए।`,
    hinglish: (n: number[]) => `Yeh aakhri question hai. Questions ${list(n)} abhi check nahi hue. Wapas jaane ke liye pichla sawal boliye.`,
    mr: (n: number[]) => `हा शेवटचा प्रश्न आहे. प्रश्न ${list(n)} अजून तपासले नाहीत. मागे जाण्यासाठी मागील प्रश्न म्हणा.`,
  }),
  practice_complete: e({
    en: (right: number, total: number) => `Practice complete. You got ${right} of ${total} correct. Say take the assessment, say repeat to hear a question again, or say go back to return to the lesson.`,
    hi: (right: number, total: number) => `अभ्यास पूरा हुआ। ${total} में से ${right} सही। टेस्ट के लिए टेस्ट शुरू करो, प्रश्न दोबारा सुनने के लिए दोबारा, या पाठ पर लौटने के लिए वापस बोलिए।`,
    hinglish: (right: number, total: number) => `Practice complete. ${total} mein se ${right} sahi. Assessment ke liye test shuru karo, question dobara sunne ke liye repeat, ya lesson par lautne ke liye wapas boliye.`,
    mr: (right: number, total: number) => `सराव पूर्ण झाला. ${total} पैकी ${right} बरोबर. चाचणीसाठी चाचणी सुरू करा, प्रश्न पुन्हा ऐकण्यासाठी पुन्हा, किंवा धड्यावर परत जाण्यासाठी मागे म्हणा.`,
  }),
  confirm_before_check: e({
    en: () => 'Say yes or no for the dictated answer before checking this question.',
    hi: () => 'जाँचने से पहले बोले गए उत्तर के लिए हाँ या नहीं बोलिए।',
    hinglish: () => 'Check karne se pehle bole hue answer ke liye haan ya nahi boliye.',
    mr: () => 'तपासण्यापूर्वी सांगितलेल्या उत्तरासाठी होय किंवा नाही म्हणा.',
  }),
  no_question_to_check: e({
    en: () => 'There is no question to check.',
    hi: () => 'जाँचने के लिए कोई प्रश्न नहीं है।',
    hinglish: () => 'Check karne ke liye koi question nahi hai.',
    mr: () => 'तपासण्यासाठी कोणताही प्रश्न नाही.',
  }),
  checking_answer: e({
    en: (n: number) => `Checking answer to question ${n}.`,
    hi: (n: number) => `प्रश्न ${n} का उत्तर जाँच रहे हैं।`,
    hinglish: (n: number) => `Question ${n} ka answer check kar rahe hain.`,
    mr: (n: number) => `प्रश्न ${n} चे उत्तर तपासत आहे.`,
  }),
  practice_correct: e({
    en: () => 'Correct.',
    hi: () => 'सही।',
    hinglish: () => 'Sahi.',
    mr: () => 'बरोबर.',
  }),
  practice_incorrect: e({
    en: (correct: string) => `Not correct. The correct answer is ${correct}.`,
    hi: (correct: string) => `सही नहीं। सही उत्तर है ${correct}।`,
    hinglish: (correct: string) => `Sahi nahi. Sahi answer hai ${correct}.`,
    mr: (correct: string) => `बरोबर नाही. योग्य उत्तर ${correct} आहे.`,
  }),
  // Assessment
  not_answered_yet: e({
    en: () => 'Not answered yet.',
    hi: () => 'अभी उत्तर नहीं दिया।',
    hinglish: () => 'Abhi answer nahi diya.',
    mr: () => 'अजून उत्तर दिले नाही.',
  }),
  current_answer: e({
    en: (a: string) => `Your current answer is ${a}.`,
    hi: (a: string) => `आपका अभी का उत्तर है ${a}।`,
    hinglish: (a: string) => `Aapka abhi ka answer hai ${a}.`,
    mr: (a: string) => `तुमचे सध्याचे उत्तर ${a} आहे.`,
  }),
  current_option: e({
    en: (id: string, text: string) => `Your current answer is option ${id}: ${text}.`,
    hi: (id: string, text: string) => `आपका अभी का उत्तर है विकल्प ${id}: ${text}।`,
    hinglish: (id: string, text: string) => `Aapka abhi ka answer hai option ${id}: ${text}.`,
    mr: (id: string, text: string) => `तुमचे सध्याचे उत्तर पर्याय ${id}: ${text} आहे.`,
  }),
  already_submitted: e({
    en: () => 'The assessment is already submitted. Say repeat to hear the result.',
    hi: () => 'टेस्ट पहले ही जमा हो चुका है। परिणाम सुनने के लिए दोबारा बोलिए।',
    hinglish: () => 'Assessment pehle hi submit ho chuka hai. Result sunne ke liye repeat boliye.',
    mr: () => 'चाचणी आधीच जमा झाली आहे. निकाल ऐकण्यासाठी पुन्हा म्हणा.',
  }),
  confirm_all_answered: e({
    en: (total: number) => `All ${total} questions are answered. Do you want to submit the assessment now? Say yes to submit, or no to cancel.`,
    hi: (total: number) => `सभी ${total} प्रश्नों के उत्तर दिए गए हैं। क्या अभी टेस्ट जमा करना है? जमा करने के लिए हाँ, रद्द करने के लिए नहीं बोलिए।`,
    hinglish: (total: number) => `Saare ${total} questions ke answer de diye hain. Kya abhi assessment submit karna hai? Submit ke liye haan, cancel ke liye nahi boliye.`,
    mr: (total: number) => `सर्व ${total} प्रश्नांची उत्तरे दिली आहेत. आत्ता चाचणी जमा करायची आहे का? जमा करण्यासाठी होय, रद्द करण्यासाठी नाही म्हणा.`,
  }),
  confirm_unanswered: e({
    en: (n: number[]) => `${n.length === 1 ? `Question ${n[0]} is` : `Questions ${list(n)} are`} unanswered. Say yes to submit anyway, or no to go back and answer ${n.length === 1 ? 'it' : 'them'}.`,
    hi: (n: number[]) => `प्रश्न ${list(n)} का उत्तर नहीं दिया गया है। फिर भी जमा करने के लिए हाँ, या वापस जाकर उत्तर देने के लिए नहीं बोलिए।`,
    hinglish: (n: number[]) => `Question ${list(n)} ka answer nahi diya hai. Phir bhi submit karne ke liye haan, ya wapas jaakar answer dene ke liye nahi boliye.`,
    mr: (n: number[]) => `प्रश्न ${list(n)} चे उत्तर दिलेले नाही. तरीही जमा करण्यासाठी होय, किंवा परत जाऊन उत्तर देण्यासाठी नाही म्हणा.`,
  }),
  saving_answers_wait: e({
    en: () => 'Saving your assessment answers. Please try submitting again in a moment.',
    hi: () => 'आपके उत्तर सेव हो रहे हैं। थोड़ी देर में फिर से जमा करो बोलिए।',
    hinglish: () => 'Aapke answers save ho rahe hain. Thodi der mein phir se submit boliye.',
    mr: () => 'तुमची उत्तरे जतन होत आहेत. थोड्या वेळाने पुन्हा जमा करा म्हणा.',
  }),
  draft_not_ready: e({
    en: () => 'Your saved answers are not ready yet. Restore or save the draft before submitting.',
    hi: () => 'आपके सेव किए उत्तर अभी तैयार नहीं हैं। जमा करने से पहले ड्राफ्ट वापस लाइए या सेव कीजिए।',
    hinglish: () => 'Aapke saved answers abhi ready nahi hain. Submit se pehle draft restore ya save kijiye.',
    mr: () => 'तुमची जतन केलेली उत्तरे अजून तयार नाहीत. जमा करण्यापूर्वी मसुदा परत आणा किंवा जतन करा.',
  }),
  assessment_result: e({
    en: (score: number, total: number, percent: number, passed: boolean) => `Assessment submitted. You scored ${score} out of ${total}, ${percent} percent. ${passed ? 'Passed.' : 'Not passed yet.'}`,
    hi: (score: number, total: number, percent: number, passed: boolean) => `टेस्ट जमा हो गया। आपको ${total} में से ${score} अंक मिले, ${percent} प्रतिशत। ${passed ? 'आप पास हैं।' : 'अभी पास नहीं हुए।'}`,
    hinglish: (score: number, total: number, percent: number, passed: boolean) => `Assessment submit ho gaya. Aapke ${total} mein se ${score} marks aaye, ${percent} percent. ${passed ? 'Aap pass hain.' : 'Abhi pass nahi hue.'}`,
    mr: (score: number, total: number, percent: number, passed: boolean) => `चाचणी जमा झाली. तुम्हाला ${total} पैकी ${score} गुण मिळाले, ${percent} टक्के. ${passed ? 'उत्तीर्ण.' : 'अजून उत्तीर्ण नाही.'}`,
  }),
  assessment_missed: e({
    en: (items: string[]) => `Missed ${items.length === 1 ? 'question' : 'questions'}: ${items.join('; ')}. Say repeat to hear full explanations.`,
    hi: (items: string[]) => `गलत प्रश्न: ${items.join('; ')}। पूरी व्याख्या सुनने के लिए दोबारा बोलिए।`,
    hinglish: (items: string[]) => `Galat questions: ${items.join('; ')}. Poori explanation sunne ke liye repeat boliye.`,
    mr: (items: string[]) => `चुकलेले प्रश्न: ${items.join('; ')}. संपूर्ण स्पष्टीकरण ऐकण्यासाठी पुन्हा म्हणा.`,
  }),
  missed_item: e({
    en: (n: number, correct: string) => `Question ${n}, correct answer ${correct}`,
    hi: (n: number, correct: string) => `प्रश्न ${n}, सही उत्तर ${correct}`,
    hinglish: (n: number, correct: string) => `Question ${n}, sahi answer ${correct}`,
    mr: (n: number, correct: string) => `प्रश्न ${n}, योग्य उत्तर ${correct}`,
  }),
  all_correct: e({
    en: () => 'All answers were correct.',
    hi: () => 'सभी उत्तर सही थे।',
    hinglish: () => 'Saare answers sahi the.',
    mr: () => 'सर्व उत्तरे बरोबर होती.',
  }),
  // Lesson
  lesson_loading: e({
    en: () => 'The lesson is still loading.',
    hi: () => 'पाठ अभी लोड हो रहा है।',
    hinglish: () => 'Lesson abhi load ho raha hai.',
    mr: () => 'धडा अजून लोड होत आहे.',
  }),
  last_topic: e({
    en: () => 'This is the last topic in the chapter.',
    hi: () => 'यह इस अध्याय का आखिरी टॉपिक है।',
    hinglish: () => 'Yeh is chapter ka aakhri topic hai.',
    mr: () => 'हा या प्रकरणातील शेवटचा विषय आहे.',
  }),
  first_topic: e({
    en: () => 'This is the first topic in the chapter.',
    hi: () => 'यह इस अध्याय का पहला टॉपिक है।',
    hinglish: () => 'Yeh is chapter ka pehla topic hai.',
    mr: () => 'हा या प्रकरणातील पहिला विषय आहे.',
  }),
  last_section: e({
    en: () => 'This is the last section.',
    hi: () => 'यह आखिरी अनुभाग है।',
    hinglish: () => 'Yeh aakhri section hai.',
    mr: () => 'हा शेवटचा विभाग आहे.',
  }),
  lesson_beginning: e({
    en: () => 'This is the beginning of the lesson.',
    hi: () => 'यह पाठ की शुरुआत है।',
    hinglish: () => 'Yeh lesson ki shuruaat hai.',
    mr: () => 'ही धड्याची सुरुवात आहे.',
  }),
  lesson_overview: e({
    en: (title: string) => `${title}. Overview.`,
    hi: (title: string) => `${title}। सारांश।`,
    hinglish: (title: string) => `${title}. Overview.`,
    mr: (title: string) => `${title}. सारांश.`,
  }),
  lesson_section: e({
    en: (n: number, total: number, heading: string) => `Section ${n} of ${total}: ${heading}.`,
    hi: (n: number, total: number, heading: string) => `अनुभाग ${total} में से ${n}: ${heading}।`,
    hinglish: (n: number, total: number, heading: string) => `Section ${n}, ${total} mein se: ${heading}.`,
    mr: (n: number, total: number, heading: string) => `विभाग ${total} पैकी ${n}: ${heading}.`,
  }),
  lesson_end: e({
    en: (title: string) => `End of the lesson ${title}. Say mark complete, start practice, or take the assessment.`,
    hi: (title: string) => `पाठ ${title} समाप्त। पाठ पूरा करो, अभ्यास शुरू करो, या टेस्ट शुरू करो बोलिए।`,
    hinglish: (title: string) => `Lesson ${title} khatam. Mark complete, practice shuru karo, ya test shuru karo boliye.`,
    mr: (title: string) => `धडा ${title} संपला. धडा पूर्ण करा, सराव सुरू करा, किंवा चाचणी सुरू करा म्हणा.`,
  }),
  already_completed: e({
    en: (title: string) => `${title} is already marked as completed.`,
    hi: (title: string) => `${title} पहले ही पूरा हो चुका है।`,
    hinglish: (title: string) => `${title} pehle hi complete mark ho chuka hai.`,
    mr: (title: string) => `${title} आधीच पूर्ण म्हणून नोंदवला आहे.`,
  }),
  marked_complete: e({
    en: (title: string) => `${title} marked as completed. Your progress is saved.`,
    hi: (title: string) => `${title} पूरा हो गया। आपकी प्रगति सेव हो गई है।`,
    hinglish: (title: string) => `${title} complete ho gaya. Aapki progress save ho gayi hai.`,
    mr: (title: string) => `${title} पूर्ण झाला. तुमची प्रगती जतन झाली आहे.`,
  }),
  saving_progress: e({
    en: () => 'Saving your progress. Please wait.',
    hi: () => 'आपकी प्रगति सेव हो रही है। कृपया रुकिए।',
    hinglish: () => 'Aapki progress save ho rahi hai. Thoda rukiye.',
    mr: () => 'तुमची प्रगती जतन होत आहे. कृपया थांबा.',
  }),
  marking_complete: e({
    en: (title: string) => `Marking ${title} as completed.`,
    hi: (title: string) => `${title} को पूरा चिह्नित कर रहे हैं।`,
    hinglish: (title: string) => `${title} ko complete mark kar rahe hain.`,
    mr: (title: string) => `${title} पूर्ण म्हणून नोंदवत आहे.`,
  }),
  // Dashboard
  no_lessons_started: e({
    en: () => 'You have not started any lessons yet. Say open physics to begin.',
    hi: () => 'आपने अभी कोई पाठ शुरू नहीं किया है। शुरू करने के लिए भौतिकी खोलो बोलिए।',
    hinglish: () => 'Aapne abhi koi lesson shuru nahi kiya. Shuru karne ke liye physics kholo boliye.',
    mr: () => 'तुम्ही अजून कोणताही धडा सुरू केलेला नाही. सुरू करण्यासाठी physics उघडा म्हणा.',
  }),
  continue_opening: e({
    en: (title: string) => `Opening ${title}. Say resume lesson to continue listening from where you stopped, or start practice.`,
    hi: (title: string) => `${title} खोल रहे हैं। जहाँ रुके थे वहीं से सुनने के लिए पाठ जारी रखो, या अभ्यास शुरू करो बोलिए।`,
    hinglish: (title: string) => `${title} khol rahe hain. Jahan ruke the wahin se sunne ke liye lesson jari rakho, ya practice shuru karo boliye.`,
    mr: (title: string) => `${title} उघडत आहे. जिथे थांबला होतात तिथून ऐकण्यासाठी धडा पुढे सुरू करा, किंवा सराव सुरू करा म्हणा.`,
  }),
  // AI Teacher
  no_teacher_answer: e({
    en: () => 'There is no answer yet. Say my question is, followed by your question.',
    hi: () => 'अभी कोई उत्तर नहीं है। मेरा सवाल के बाद अपना प्रश्न बोलिए।',
    hinglish: () => 'Abhi koi answer nahi hai. Mera sawal ke baad apna question boliye.',
    mr: () => 'अजून कोणतेही उत्तर नाही. माझा प्रश्न नंतर तुमचा प्रश्न सांगा.',
  }),
  no_question_heard: e({
    en: () => 'I did not hear a question. Please try again.',
    hi: () => 'मुझे कोई प्रश्न सुनाई नहीं दिया। कृपया फिर से बोलिए।',
    hinglish: () => 'Mujhe koi question sunai nahi diya. Phir se boliye.',
    mr: () => 'मला प्रश्न ऐकू आला नाही. कृपया पुन्हा सांगा.',
  }),
  teacher_busy: e({
    en: () => 'The AI Teacher is already answering your question.',
    hi: () => 'AI शिक्षक पहले से आपके प्रश्न का उत्तर दे रहे हैं।',
    hinglish: () => 'AI Teacher pehle se aapke question ka answer de rahe hain.',
    mr: () => 'AI शिक्षक आधीच तुमच्या प्रश्नाचे उत्तर देत आहेत.',
  }),
  teacher_thinking: e({
    en: () => 'The AI Teacher is thinking. This can take up to a minute.',
    hi: () => 'AI शिक्षक सोच रहे हैं। इसमें एक मिनट तक लग सकता है।',
    hinglish: () => 'AI Teacher soch rahe hain. Isme ek minute tak lag sakta hai.',
    mr: () => 'AI शिक्षक विचार करत आहेत. याला एक मिनिटापर्यंत वेळ लागू शकतो.',
  }),
  // Settings
  setting_busy: e({
    en: () => 'Another setting is still being saved.',
    hi: () => 'एक और सेटिंग अभी सेव हो रही है।',
    hinglish: () => 'Ek aur setting abhi save ho rahi hai.',
    mr: () => 'दुसरी सेटिंग अजून जतन होत आहे.',
  }),
  setting_unknown: e({
    en: () => 'That language setting is not available. Say help for the exact setting names.',
    hi: () => 'यह भाषा सेटिंग उपलब्ध नहीं है। सही नाम सुनने के लिए मदद बोलिए।',
    hinglish: () => 'Yeh language setting available nahi hai. Sahi naam sunne ke liye help boliye.',
    mr: () => 'ही भाषा सेटिंग उपलब्ध नाही. अचूक नावे ऐकण्यासाठी मदत म्हणा.',
  }),
  saving_setting: e({
    en: (label: string, option: string) => `Saving ${label}: ${option}.`,
    hi: (label: string, option: string) => `${label} सेव कर रहे हैं: ${option}।`,
    hinglish: (label: string, option: string) => `${label} save kar rahe hain: ${option}.`,
    mr: (label: string, option: string) => `${label} जतन करत आहे: ${option}.`,
  }),
  settings_help: e({
    en: () => 'You can say set lesson language to English or Hindi; set explanation language to English, Hindi, or Hinglish; set voice command or response language to English, Hindi, Hinglish, or Marathi; or headphone mode on or off.',
    hi: () => 'आप बोल सकते हैं: set lesson language to English या Hindi; set explanation language to English, Hindi या Hinglish; set voice response language to English, Hindi, Hinglish या Marathi; या हेडफोन मोड चालू या बंद।',
    hinglish: () => 'Aap bol sakte hain: set lesson language to English ya Hindi; set explanation language to English, Hindi ya Hinglish; set voice response language to English, Hindi, Hinglish ya Marathi; ya headphone mode on ya off.',
    mr: () => 'तुम्ही म्हणू शकता: set lesson language to English किंवा Hindi; set explanation language to English, Hindi किंवा Hinglish; set voice response language to English, Hindi, Hinglish किंवा Marathi; किंवा हेडफोन मोड चालू किंवा बंद.',
  }),
  // Sign in and registration
  signin_in_progress: e({
    en: () => 'Sign in is already in progress.',
    hi: () => 'साइन इन पहले से हो रहा है।',
    hinglish: () => 'Sign in pehle se ho raha hai.',
    mr: () => 'साइन इन आधीच सुरू आहे.',
  }),
  signin_submitting: e({
    en: () => 'Submitting sign in.',
    hi: () => 'साइन इन कर रहे हैं।',
    hinglish: () => 'Sign in kar rahe hain.',
    mr: () => 'साइन इन करत आहे.',
  }),
  register_in_progress: e({
    en: () => 'Account creation is already in progress.',
    hi: () => 'खाता पहले से बन रहा है।',
    hinglish: () => 'Account pehle se ban raha hai.',
    mr: () => 'खाते आधीच तयार होत आहे.',
  }),
  register_submitting: e({
    en: () => 'Creating your account.',
    hi: () => 'आपका खाता बना रहे हैं।',
    hinglish: () => 'Aapka account bana rahe hain.',
    mr: () => 'तुमचे खाते तयार करत आहे.',
  }),
  // Voice provider
  going_back: e({
    en: () => 'Going back.',
    hi: () => 'वापस जा रहे हैं।',
    hinglish: () => 'Wapas ja rahe hain.',
    mr: () => 'मागे जात आहे.',
  }),
  selected_option: e({
    en: (o: string) => `Selected option ${o}.`,
    hi: (o: string) => `विकल्प ${o} चुना।`,
    hinglish: (o: string) => `Option ${o} select kiya.`,
    mr: (o: string) => `पर्याय ${o} निवडला.`,
  }),
  answer_entered_plain: e({
    en: () => 'Answer entered.',
    hi: () => 'उत्तर भर दिया।',
    hinglish: () => 'Answer bhar diya.',
    mr: () => 'उत्तर भरले.',
  }),
  command_timeout: e({
    en: () => 'That command took too long to finish. Please try again.',
    hi: () => 'यह आदेश पूरा होने में बहुत समय लगा। कृपया फिर से बोलिए।',
    hinglish: () => 'Yeh command poora hone mein bahut time laga. Phir se boliye.',
    mr: () => 'ही आज्ञा पूर्ण होण्यास खूप वेळ लागला. कृपया पुन्हा सांगा.',
  }),
  command_failed: e({
    en: () => 'Could not complete that command. Please try again.',
    hi: () => 'यह आदेश पूरा नहीं हो सका। कृपया फिर से बोलिए।',
    hinglish: () => 'Yeh command poora nahi ho saka. Phir se boliye.',
    mr: () => 'ही आज्ञा पूर्ण झाली नाही. कृपया पुन्हा सांगा.',
  }),
  signout_failed: e({
    en: () => 'Could not sign out right now. Please try again.',
    hi: () => 'अभी साइन आउट नहीं हो सका। कृपया फिर से कोशिश कीजिए।',
    hinglish: () => 'Abhi sign out nahi ho saka. Phir se try kijiye.',
    mr: () => 'आत्ता साइन आउट झाले नाही. कृपया पुन्हा प्रयत्न करा.',
  }),
  progress_failed: e({
    en: () => 'Could not load your progress. Check your connection and try again.',
    hi: () => 'आपकी प्रगति लोड नहीं हो सकी। इंटरनेट जाँचकर फिर से कोशिश कीजिए।',
    hinglish: () => 'Aapki progress load nahi ho saki. Internet check karke phir try kijiye.',
    mr: () => 'तुमची प्रगती लोड झाली नाही. इंटरनेट तपासून पुन्हा प्रयत्न करा.',
  }),
  topics_failed: e({
    en: () => 'Could not load available topics. Check your connection and try again.',
    hi: () => 'उपलब्ध टॉपिक लोड नहीं हो सके। इंटरनेट जाँचकर फिर से कोशिश कीजिए।',
    hinglish: () => 'Available topics load nahi ho sake. Internet check karke phir try kijiye.',
    mr: () => 'उपलब्ध विषय लोड झाले नाहीत. इंटरनेट तपासून पुन्हा प्रयत्न करा.',
  }),
  language_failed: e({
    en: () => 'Could not save the language setting.',
    hi: () => 'भाषा सेटिंग सेव नहीं हो सकी।',
    hinglish: () => 'Language setting save nahi ho saki.',
    mr: () => 'भाषा सेटिंग जतन झाली नाही.',
  }),
  progress_summary: e({
    en: (done: number, total: number, started: number) => `You have completed ${done} of ${total} available topics and started ${started}.`,
    hi: (done: number, total: number, started: number) => `आपने ${total} उपलब्ध टॉपिक में से ${done} पूरे किए हैं और ${started} शुरू किए हैं।`,
    hinglish: (done: number, total: number, started: number) => `Aapne ${total} mein se ${done} topics complete kiye hain. ${started} topics shuru kiye hain.`,
    mr: (done: number, total: number, started: number) => `तुम्ही ${total} उपलब्ध विषयांपैकी ${done} पूर्ण केले आहेत आणि ${started} सुरू केले आहेत.`,
  }),
  progress_assessment_summary: e({
    en: (count: number, passed: number, best: string) => `Assessments taken: ${count}, passed: ${passed}. Best score: ${best}.`,
    hi: (count: number, passed: number, best: string) => `दिए गए टेस्ट: ${count}, पास: ${passed}। सर्वश्रेष्ठ अंक: ${best}।`,
    hinglish: (count: number, passed: number, best: string) => `Diye gaye assessments: ${count}, pass: ${passed}. Best score: ${best}.`,
    mr: (count: number, passed: number, best: string) => `दिलेल्या चाचण्या: ${count}, उत्तीर्ण: ${passed}. सर्वोत्तम गुण: ${best}.`,
  }),
  progress_weak_areas: e({
    en: (topics: string) => `Topics needing review: ${topics}.`,
    hi: (topics: string) => `दोहराने वाले विषय: ${topics}।`,
    hinglish: (topics: string) => `Revision ke liye topics: ${topics}.`,
    mr: (topics: string) => `पुन्हा सरावासाठी धडे: ${topics}.`,
  }),
  progress_resume_rec: e({
    en: (topic: string) => `Recommended next: resume ${topic}.`,
    hi: (topic: string) => `आगे का सुझाव: ${topic} जारी रखें।`,
    hinglish: (topic: string) => `Next recommendation: ${topic} resume kariye.`,
    mr: (topic: string) => `पुढील शिफारस: ${topic} पुढे सुरू करा.`,
  }),
  // Spoken-answer matching
  answer_not_option: e({
    en: (n: number) => `Question ${n} expects a typed or spoken answer, not an option. Say my answer is, followed by your answer.`,
    hi: (n: number) => `प्रश्न ${n} में विकल्प नहीं हैं। मेरा जवाब है के बाद अपना उत्तर बोलिए।`,
    hinglish: (n: number) => `Question ${n} mein option nahi hai. My answer is ke baad apna jawab boliye.`,
    mr: (n: number) => `प्रश्न ${n} मध्ये पर्याय नाहीत. माझे उत्तर आहे नंतर तुमचे उत्तर सांगा.`,
  }),
  option_ambiguous: e({
    en: (n: number) => `That could match more than one choice for question ${n}. Say the option letter.`,
    hi: (n: number) => `यह प्रश्न ${n} के एक से ज़्यादा विकल्पों से मिलता है। विकल्प का अक्षर बोलिए।`,
    hinglish: (n: number) => `Yeh question ${n} ke ek se zyada options se match karta hai. Option ka letter boliye.`,
    mr: (n: number) => `हे प्रश्न ${n} च्या एकापेक्षा जास्त पर्यायांशी जुळते. पर्यायाचे अक्षर सांगा.`,
  }),
  option_unmatched: e({
    en: (n: number) => `I could not match that to an option for question ${n}. Say option A, B, C, or D.`,
    hi: (n: number) => `यह प्रश्न ${n} के किसी विकल्प से नहीं मिला। विकल्प ए, बी, सी या डी बोलिए।`,
    hinglish: (n: number) => `Yeh question ${n} ke kisi option se match nahi hua. Option A, B, C ya D boliye.`,
    mr: (n: number) => `हे प्रश्न ${n} च्या कोणत्याही पर्यायाशी जुळले नाही. पर्याय ए, बी, सी किंवा डी म्हणा.`,
  }),
  number_unclear: e({
    en: () => 'I could not understand that as a number. Say it again, or type the answer.',
    hi: () => 'यह संख्या समझ नहीं आई। फिर से बोलिए या उत्तर टाइप कीजिए।',
    hinglish: () => 'Yeh number samajh nahi aaya. Phir se boliye ya answer type kijiye.',
    mr: () => 'ही संख्या समजली नाही. पुन्हा सांगा किंवा उत्तर टाइप करा.',
  }),
  answer_empty: e({
    en: (n: number) => `I did not hear an answer for question ${n}. Say it again or type it.`,
    hi: (n: number) => `प्रश्न ${n} का उत्तर सुनाई नहीं दिया। फिर से बोलिए या टाइप कीजिए।`,
    hinglish: (n: number) => `Question ${n} ka answer sunai nahi diya. Phir se boliye ya type kijiye.`,
    mr: (n: number) => `प्रश्न ${n} चे उत्तर ऐकू आले नाही. पुन्हा सांगा किंवा टाइप करा.`,
  }),
  answer_too_long: e({
    en: () => 'That answer is longer than the 100-character limit. Shorten it or type it.',
    hi: () => 'यह उत्तर 100 अक्षरों से लंबा है। छोटा कीजिए या टाइप कीजिए।',
    hinglish: () => 'Yeh answer 100 characters se lamba hai. Chhota kijiye ya type kijiye.',
    mr: () => 'हे उत्तर 100 अक्षरांपेक्षा मोठे आहे. लहान करा किंवा टाइप करा.',
  }),
}

export type ReplyKey = keyof typeof R

/** The reply for `key` in `lang`, with arguments type-checked against the English template. */
export function reply<K extends ReplyKey>(key: K, lang: VoiceLang, ...args: Parameters<(typeof R)[K]['en']>): string {
  const entry = R[key] as Entry<Fn>
  return (lang === 'mr' ? entry.mr ?? entry.en : entry[lang])(...args)
}
