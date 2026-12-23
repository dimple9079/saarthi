# SAARTHI redesign: NVDA + Chrome test script and recording form

About 30 to 40 minutes. You do not need to be an NVDA expert: each step tells you which keys to press and what we
expect NVDA to say. Write down what NVDA actually says, even if it matches. If something is wrong, confusing, spoken
twice, or not spoken at all, that is exactly what we need to know.

Nothing in this file is a result yet. Results only count once you fill in the form below.

---

## 1. Setup (10 minutes, once)

1. Install the latest NVDA from [nvaccess.org/download](https://www.nvaccess.org/download/) (free). The "portable copy"
   option is fine if you do not want to install it.
2. Use Google Chrome (latest). Close other tabs.
3. Start NVDA (Ctrl+Alt+N). Keep the default voice and settings.
4. Turn on the Speech Viewer so you can copy exactly what NVDA said:
   NVDA menu (NVDA+N) → Tools → Speech viewer. A small window shows every spoken line. Before each test, clear it by
   closing and reopening it, or just note the last lines.
5. Open the SAARTHI preview in Chrome:
   [SAARTHI preview](https://www.perplexity.ai/computer/a/saarthi-preview-eeQORAYJTu.mx7HZ4naWyA)
   The preview only works while my sandbox server is running; if it does not load, tell me and I will restart it.
6. Demo account: `demo.student@saarthi.app` / `saarthi-demo-2026`.

"NVDA key" means Insert (or Caps Lock if you set that up). Useful keys:

| Key | What it does |
|---|---|
| H / Shift+H | Next / previous heading (browse mode) |
| D | Next landmark (banner, navigation, main, footer) |
| K | Next link |
| B | Next button |
| F | Next form field |
| Tab / Shift+Tab | Next / previous control |
| NVDA+Space | Switch between browse mode and focus mode (listen for the click sound) |
| NVDA+F7 | Elements list (all headings, links, landmarks) |
| NVDA+T | Read the window title |
| Ctrl | Stop speech |

---

## 2. Tests

For each test: do the steps, compare with "Expect", then fill the matching row in the form (section 3).

### T1. Sign-in page loads
1. Load the preview (or press F5 on it).
2. Listen without pressing anything. Then press NVDA+T.

Expect: focus lands on the main heading, "Sign in to SAARTHI, heading, level 1". Title: "Sign in | SAARTHI".
The large slogan "Science, by ear and by touch" and the floating shapes are decorative and should NOT be read when you
press H or arrow down.

### T2. Skip link
1. From the heading, press Shift+Tab until you hear "Skip to main content, link" (about 3 presses).
2. Press Enter.

Expect: the skip link is the first thing in the page. After Enter, NVDA reports the main area ("main landmark").

### T3. Demo account button
1. Press B until you hear "Use demo, button". Press Enter (or Space).

Expect: "Demo account details filled in. Press Sign in." and focus moves to the "Email" field.
Note if the message is cut off by the field announcement or spoken twice.

### T4. Sign in
1. Press Tab to the "Sign in" button and press Enter.

Expect: "Signed in. Welcome, Demo Student." and the heading "Welcome, Demo Student, heading, level 1".
Note if the heading is read in two broken pieces (the name is styled differently).

### T5. Header, landmarks and theme switch
1. Press D repeatedly through the page. Then press Ctrl+Home and Tab through the header.

Expect landmarks: banner, "Main" navigation, main, content info (footer). In the navigation, the current page reads
as "Dashboard, current page, link" (wording may vary). The theme switch reads "Dark theme, toggle button, not
pressed". Press Space on it: "pressed". Press Space again to switch back.

### T6. Dashboard progress and "Continue learning"
1. Press H to the "Your progress" heading and arrow down.
2. Press H to "Continue learning", then K through the links.

Expect: one sentence, "You have completed X of 11 available topics, and opened Y." The big "0 / 11" number is visual
only and should not be read separately. Each "Continue learning" card is ONE link that names the topic, chapter and
status. Note if any link name is too long, noisy or confusing.

### T7. Subject, chapter, topic
1. Follow the link containing "Class XI Physics". Listen to the new page.
2. Follow "Chapter 2: Motion in a Straight Line". Then follow "Equations of motion".

Expect: each new page announces its heading level 1 automatically ("Class XI Physics", "Chapter 2: ...",
"Topic 4: Equations of motion"). Each chapter or topic card is a single link, with its status spoken nearby.

### T8. Topic page: tools, language and outline
1. Press D to "Lesson tools" navigation and K through it.
2. Press F to the "Lesson language" group. Arrow down to Hindi.
3. Press NVDA+F7, choose Landmarks, open "On this page" navigation (or press K until you reach "Overview").
   Activate "Equation: First equation of motion" with Enter.

Expect:
- Four links: "Practice questions (3)", "Take the assessment (5 questions)", "Ask the AI Teacher about this
  topic", "Braille file and tactile diagrams".
- "Lesson language, grouping, English, radio button, checked". Choosing Hindi announces that a reviewed Hindi
  version is not available yet and English is shown. Switch back to English.
- After the outline link, NVDA reads the "First equation of motion" heading, and pressing Down arrow continues
  reading from there. The page address must not change to something odd.

### T9. Equations and tables
1. Arrow through the "First equation of motion" block.
2. If the lesson has a table, press T to reach it, then Ctrl+Alt+arrows to move between cells.

Expect: the equation is read in words ("Read as: v equals u plus a t" or similar), not as a string of symbols.
Tables read with column headers. A table may be inside a scrollable region that you can Tab to. That is intended.

### T10. Mark lesson completed
1. Press B to "Mark this lesson as completed" and press Enter. (If the topic is already completed, skip.)

Expect: "Equations of motion marked as completed. Your progress is saved." The tick icon should not be read.

### T11. Practice feedback
1. Go to "Practice questions". Press Tab to "Check answer to question 1" without typing anything. Press Enter.
2. Go back to the answer field (Shift+Tab), switch to focus mode if needed, type 99, press Tab and Enter on the
   check button.

Expect: (1) "Question 1: please give an answer before checking." (2) "Question 1: Not correct. The correct answer is
...", followed by the explanation. Note if any feedback is spoken twice or the "tick/cross" symbols are read.

### T12. Assessment: warning and result
1. Go to the assessment ("Take the assessment"). Without answering, press B to "Submit assessment" and press Enter.
2. Listen. Then press Tab to "Submit anyway" and press Enter.

Expect: (1) a warning naming the unanswered questions, read ONCE, with focus on it. (2) "Assessment submitted. You
scored 0 out of 5." then "Your result: 0 out of 5 (0 percent). Not passed yet., heading, level 2". The big
"0/5" number should not be read separately. Then press H through "Review of each question".

### T13. AI Teacher, out of scope question
1. Go to "AI Teacher" in the main navigation. Press F to "Your question". Type: Who won the cricket world cup?
2. Press Tab to "Ask" and press Enter. Wait up to a minute.

Expect: while waiting, "The AI Teacher is thinking...". Then exactly: "I cannot answer this reliably using the
currently available approved learning material. Please try a question from the available topic content." The
character counter ("0 / 500") and the empty placeholder panel should not be read.

### T14. Small screen menu (reflow)
1. In Chrome press Ctrl+Plus until zoom is 400% (or make the window very narrow).
2. Press Ctrl+Home, then Tab to "Menu, button". Press Enter.
3. Tab through the menu. Press Escape.

Expect: "Menu, dialog" (heading "Menu"), then "Close, button", links "Dashboard", "AI Teacher", "Settings",
"Sign out" button. Tab stays inside the menu. Escape closes it and NVDA is back on "Menu, button".
Reset zoom with Ctrl+0.

### T15. Braille and tactile downloads
1. On the topic page follow "Braille file and tactile diagrams".
2. Press F through the two option groups. Press K to "Download braille ready file (BRF)..." and press Enter.

Expect: two radio groups with clear names ("Braille code for mathematics and science", "English braille grade").
The download link is read as a link (not as a button), and you hear "Download started: topic-4.brf" (preview only).

### T16. Settings
1. Go to Settings. Press F through the four fields.

Expect: four combo boxes with clear labels and hints: "Lesson language", "AI Teacher explanation language",
"Voice command language", "Voice response language". Changing one announces, for example, "Lesson language set to English. Saved."

### T17 (optional). Animations off
Windows Settings → Accessibility → Visual effects → Animation effects: Off. Reload SAARTHI.
Expect: no sliding or moving content. Reading in NVDA is never interrupted by animation, with or without this setting.

---

## 3. Recording form

Copy this section into a reply (or a file) and fill it in. For "NVDA said", paste from the Speech Viewer if you can.
Result: Pass (as expected), Fail (wrong, missing, confusing), or Unsure.
Severity for failures: Blocker (cannot continue), Major (can continue but hard), Minor (wording or noise).

Environment
- Tester and date:
- Windows version:
- NVDA version (NVDA menu → Help → About):
- Chrome version (chrome://version):
- Voice / speech rate:
- Preview link or local:
- Did you change any NVDA settings? (default is fine):

| Test | Result | Severity if failed | What NVDA said | Notes |
|---|---|---|---|---|
| T1 Sign-in page loads | | | | |
| T2 Skip link | | | | |
| T3 Demo account button | | | | |
| T4 Sign in | | | | |
| T5 Header, landmarks, theme switch | | | | |
| T6 Dashboard progress, continue learning | | | | |
| T7 Subject, chapter, topic | | | | |
| T8 Topic tools, language, outline | | | | |
| T9 Equations and tables | | | | |
| T10 Mark lesson completed | | | | |
| T11 Practice feedback | | | | |
| T12 Assessment warning and result | | | | |
| T13 AI Teacher out of scope | | | | |
| T14 Small screen menu | | | | |
| T15 Braille and tactile downloads | | | | |
| T16 Settings | | | | |
| T17 Animations off (optional) | | | | |

Anything else you noticed (things read that should not be, things you could not find, places you got lost):

-

Overall: could a blind student complete sign in → lesson → practice → assessment with NVDA alone? Yes / No / Partly:

---

## 4. What happens next

Send the filled form back in the chat. I will fix every failure, rerun the automated checks, and record your session
as NVDA evidence in this folder with your environment details. Until then the redesign remains "not tested with
NVDA".
