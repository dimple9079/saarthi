# SAARTHI progress record

## Current phase
Phase 3 complete (local): all 4 showcase chapters have lessons, practice, assessments, results and saved progress. Next: Phase 4, deployment and demo readiness.

## Completed deliverables
### Phase 1
- FastAPI, React, PostgreSQL and Alembic. Cookie JWT auth with a CSRF header guard. Every endpoint checks permissions on the server.
- Database-driven curriculum: 105 chapters across Classes XI and XII, with 11 showcase topics that have approved English lessons, provenance and review data.
- Backend approval gate (`content_access.py`). A Hindi draft is seeded in review and is never served.
- Accessible UI: skip link, heading focus, live regions, breadcrumbs, landmarks, and nonvisual equations, graphs and matrices.

### Phase 2 (Physics XI: Motion in a Straight Line)
- Questions, practice answers, assessment attempts and AI query log tables (migration `2d4831392cd7`).
- 40 approved questions: 5 topics, each with 3 practice and 5 assessment questions, multiple-choice and numeric, each with an explanation. All answers were hand-checked.
- Numeric grading accepts the Unicode minus, a trailing unit and a decimal comma. "1e5"-style input is rejected (a bug found by tests and fixed).
- Practice: answers are graded on the server, and feedback (correct answer and explanation) is announced through the live region. The last result is remembered. Answers are never sent to the browser before checking, and assessment questions cannot be checked through the practice endpoint.
- Assessment: pass mark 60%. You are warned about unanswered questions before submitting. Focus moves to the result heading, and the result shows the score, percentage and a per-question review. Previous attempts are listed. A pass marks the topic completed. Attempts are private to each user (404 for anyone else).
- AI Teacher (`/topics/:id/ask`, `/ask`):
  - BM25 retrieval over approved English lessons only, with Hindi and Hinglish query expansion.
  - Three outcomes. Answered: AI-generated notice plus source sections. No content: the exact required message, without calling the model. Unavailable: a notice plus the matching lesson passages.
  - Looping or degenerate model output is detected and treated as unavailable.
  - Provider-independent, OpenAI-compatible adapter; no key needed when switched off. Rate limit of 15 questions per minute per user. Each query is logged with its outcome and sources.
- Dashboard shows best assessment scores. Lessons link to practice, assessment and the AI Teacher.

### Phase 3 (Biology, Mathematics, Chemistry and language and commands)
- 48 new approved questions, 88 in total: Biology (monohybrid, dihybrid), Maths (matrices, determinants), Chemistry (cells, emf/Nernst). Each topic has 3 practice and 5 assessment questions, with answers hand-checked against the approved lessons. All use the same server grading, explanations, attempts and dashboard results as Physics.
- Four independent language settings (Settings page, stored per user; migration `0b3ea54419a5`): lesson language (English or Hindi only), AI explanation language, voice command language and voice response language (each English, Hindi or Hinglish).
- Commands: a Command box on every page (typed) and a "Speak a command" button (Web Speech API, shown only when the browser supports it).
  - A rule-based intent parser (`frontend/src/lib/voice/intents.ts`), no LLM, understands English, Hindi and Hinglish.
  - Supported intents: open subject or topic, practice, assessment, AI Teacher, next or previous question and topic, repeat, check answer, submit, dashboard, back, help.
  - Pages register their own actions. Replies follow the voice response language; spoken commands get a speechSynthesis reply, typed ones use the live region.
- AI Hindi and Hinglish: off by default (`SAARTHI_LLM_NON_ENGLISH_VERIFIED=false`), so the approved passages are shown and the model is not called. When an operator enables it, answers are also rejected if the script is wrong (Devanagari for Hindi, Latin for Hinglish) or the output loops.

## Key decisions
- Single service (FastAPI serves the SPA).
- Equations are shown as Unicode notation plus a "Read as" form; no MathJax yet.
- Syllabus session 2026-27, following the rationalised NCERT texts. Determinant properties are labelled as enrichment.
- AI retrieval is lexical (BM25) inside the app, so there is no vector database.
- For free verification, the AI was tested with local Ollama `qwen2.5:1.5b-instruct`.

## Phase 3 tests actually executed (23 Dec 2026, same environment)
- Pytest: 57 passed. Adds self-consistency for all 88 questions; independent language settings (Hinglish rejected as a lesson language); available-topics lists only approved topics; every showcase topic has 3 practice and 5 assessment questions; Hindi and Hinglish AI off by default with no LLM call; script checks when enabled.
- Vitest: 46 passed (41 command-parsing cases in English, Hinglish and Hindi, plus topic matching).
- Playwright plus axe: 15 passed.
  - All four chapters, 11 topics: practice feedback, a failing then a 5/5 passing assessment for every topic, re-login showing 11 of 11 completed and 11 best scores; zero axe violations on the pages checked.
  - Settings persistence and Hinglish replies.
  - Typed command journey (open physics → open acceleration → repeat → agla topic → practice shuru karo → agla sawal / पिछला प्रश्न → check answer → test shuru karo → submit kar do / जमा करो → dobara bolo → गणित खोलो → dihybrid cross kholo).
  - Spoken-command wiring with a simulated recogniser (hi-IN passed to the recogniser, transcript executed, reply spoken with hi-IN).
  - All Phase 1 and 2 tests unchanged and passing.
- Real model (Ollama qwen2.5 1.5B): the English Daniell-cell emf answer was correct (1.10 V). One Law of Segregation run looped and was caught; another run answered but added an incorrect elaboration. Hindi and Hinglish questions returned passages without calling the model.
- Not executed: real microphone speech recognition, audible speech output, real screen readers, blind-student testing.

## Tests actually executed, Phase 1–2 (23 Dec 2026, local sandbox, PostgreSQL 18, Chromium headless)
- Pytest, 52 passed:
  - Phase 1 suite.
  - Grading parser.
  - Self-consistency of every seeded answer.
  - Practice hides answers, grades and persists.
  - Empty answers and assessment questions are rejected by the practice check.
  - Assessment 40% fail and 60% pass, persistence after re-login, foreign question IDs (422), another user's attempt (404), unapproved questions never served.
  - AI with a fake provider: grounded answer with sources; no-content without calling the LLM; the NO_ANSWER sentinel; provider error and disabled provider are unavailable with passages; degenerate output falls back; Hindi and Hinglish retrieval; rate limit; validation; drafts excluded from the corpus.
- Vitest, 3 passed.
- Playwright plus axe-core (WCAG 2.0/2.1 A and AA plus best-practice tags), 11 passed:
  - Phase 1 suite.
  - Full Physics journey: lesson → practice (error and feedback) → assessment (unanswered warning, fail result, retake, 5/5 pass) → sign out and in → dashboard shows the completion and best score. Zero axe violations on the practice, assessment, result, AI Teacher and dashboard pages.
  - AI out-of-scope question gets the exact no-content message.
  - AI in-scope question: passed both with AI off (unavailable plus passages) and with real Ollama (grounded answer in about 21 s).
- Real model checks (Ollama qwen2.5:1.5b, CPU):
  - English answers to "first equation of motion" and "slope of position–time graph" were accurate and grounded (17–27 s).
  - "Newton's third law" was refused without calling the model.
  - Hindi ("त्वरण क्या है?") and Hinglish answers looped or were meaningless; the guard now shows the lesson passages instead.
- Not executed: real screen readers (NVDA, JAWS, VoiceOver, TalkBack), testing with blind students, a hosted LLM.

## Known bugs / limitations
- Content checked by the build team only; independent teacher review is pending.
- Hindi lessons are not approved, and there is no Hindi UI.
- Hindi and Hinglish AI explanations are off until a stronger model is verified; the 1.5B local model also adds occasional wrong elaborations in English.
- Voice: real speech recognition accuracy (especially Hinglish through en-IN) and audible output are untested; the Speak button appears only in browsers with the Web Speech API (Chrome and Edge send audio to the browser vendor's service).
- The AI rate limit is in memory (per process). No login rate limiting.
- The local model is slow (about 20–50 s per answer on CPU).
- Not deployed.

## Next tasks
- Phase 4: deployment with a hosted OpenAI-compatible free-tier key held as a server secret, plus login rate limiting.
