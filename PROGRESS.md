# SAARTHI progress record

## Current phase
Phase 2 complete (local): the full Physics journey works. Next: Phase 3, practice and assessments for the 3 other showcase chapters.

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

## Key decisions
- Single service (FastAPI serves the SPA).
- Equations are shown as Unicode notation plus a "Read as" form; no MathJax yet.
- Syllabus session 2026-27, following the rationalised NCERT texts. Determinant properties are labelled as enrichment.
- AI retrieval is lexical (BM25) inside the app, so there is no vector database.
- For free verification, the AI was tested with local Ollama `qwen2.5:1.5b-instruct`.

## Tests actually executed (23 Dec 2026, local sandbox, PostgreSQL 18, Chromium headless)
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
- Hindi and Hinglish AI explanations need a stronger model than the 1.5B local one.
- The AI rate limit is in memory (per process). No login rate limiting.
- The local model is slow (about 20–50 s per answer on CPU).
- Not deployed.

## Next tasks
- Phase 3: practice and assessment questions for Biology, Maths and Chemistry (reusing the same components).
- Phase 4: deployment with a hosted OpenAI-compatible free-tier key held as a server secret, plus login rate limiting.
