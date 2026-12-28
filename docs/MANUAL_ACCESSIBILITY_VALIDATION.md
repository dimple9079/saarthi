# SAARTHI manual accessibility and device validation

This checklist is required before claiming the voice-first experience is ready for completely blind learners. Automated tests and simulated browser speech do not replace these checks.

## Test environment

- Windows 10/11 laptop with working microphone and speakers or headphones.
- Current Chrome or Edge.
- A real SAARTHI test deployment using a dedicated test database and test student account.
- NVDA installed from the official NV Access distribution for screen-reader checks.
- Record browser/OS versions, date, microphone model, output device, language settings and each pass/fail result.

Do not run destructive seed/reset commands against a production database. Use a disposable test environment.

## Real microphone and speech output

- [ ] Open SAARTHI in Chrome/Edge and grant microphone permission.
- [ ] Start the voice session with Alt+Shift+V. Confirm the app announces that listening has started.
- [ ] Speak commands without touching the mouse or keyboard: open Physics, open Motion in a Straight Line, start lesson, pause, resume, repeat, next section, previous section, stop.
- [ ] Confirm the microphone is not transcribing SAARTHI's own TTS output as student speech.
- [ ] Confirm spoken responses are audible through the selected output device and use the selected response language.
- [ ] Repeat with a headset, laptop speakers, normal room noise and a quieter environment.
- [ ] Deny microphone permission, disconnect the microphone, and verify an accessible spoken/text error plus a usable alternative.
- [ ] Stop listening, wait, then restart. Verify no duplicate recognizers or stuck microphone state.
- [ ] Leave the session silent long enough to reach its documented silence timeout; verify the user is told how to restart.
- [ ] Test Chrome and Edge separately. Do not infer one browser's result from the other.

## Hindi and Hinglish spoken answers

Set voice command and response language separately. Test both command language and response language combinations.

- [ ] Dictate Hindi numeric answers: एक, पच्चीस, इक्यावन, बानवे.
- [ ] Dictate Hinglish numeric answers: pachis, bees, minus two point five, do point paanch.
- [ ] Dictate negative values and decimal values; verify the confirmation repeats the interpreted value correctly.
- [ ] Dictate an MCQ option in English, Hindi and Hinglish; verify the intended option is selected.
- [ ] Dictate a short answer; confirm, correct, cancel, then confirm the corrected answer.
- [ ] Give an ambiguous or unsupported number phrase; verify SAARTHI asks for clarification rather than silently accepting a guessed value.
- [ ] Complete a practice question and an assessment question using voice only. Verify feedback and score are spoken.
- [ ] Repeat with actual Hindi and Hinglish speech recognition. Unit tests for phrase parsing are not evidence of microphone recognition accuracy.

## NVDA and keyboard

- [ ] Start NVDA, open SAARTHI in Chrome, and navigate the dashboard using only NVDA commands and the keyboard.
- [ ] Verify page title, main landmark, heading hierarchy, skip link and focus visibility.
- [ ] Register and sign in using accessible labels and error announcements. Do not speak passwords aloud.
- [ ] Navigate subjects, chapters, topics, lessons, practice, assessment, result and progress without a mouse.
- [ ] Verify focus moves to result headings and validation errors after consequential actions.
- [ ] Verify loading, save failure, network recovery and submission status are announced once and accurately.
- [ ] Verify equations, graphs, matrices and tables have meaningful nonvisual descriptions.
- [ ] Verify Hindi/Marathi language announcements are pronounced with the expected screen-reader voice where configured.
- [ ] Repeat the core journey with keyboard only and no screen reader.
- [ ] If a Braille display is available, verify navigation, labels, equations and answer entry on the actual device. A BRF file download alone is not a Braille-device test.

## Network interruption and resume

Use a test account and a non-production environment.

- [ ] Open a lesson and move to a later section.
- [ ] Disconnect Wi-Fi or use browser developer tools to switch the page to Offline.
- [ ] Move to another lesson section while offline; close and reopen the topic.
- [ ] Restore connectivity. Confirm the locally backed-up section is restored and synchronized to the server.
- [ ] With an authenticated session, briefly disconnect/reconnect the network and verify the app retries the existing session instead of requiring a fresh login.
- [ ] Start an assessment, enter answers, disconnect the network, and verify the visible unsaved/recovery state.
- [ ] Restore connectivity and verify answers synchronize without duplication or silent loss.
- [ ] Retry a submission after an interrupted response. Confirm one attempt exists for the same submission key.

## Evidence to retain

For each check, record PASS, FAIL or NOT TESTED, plus a short note. Capture screenshots or short recordings only when they do not expose student credentials or personal data. A failed or untested item must remain disclosed; do not label the product fully accessibility-validated until the complete independent learner journey has been demonstrated.
