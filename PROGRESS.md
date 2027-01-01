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

## Latest implementation and verification (24 Dec 2026)

- Added public registration at `/register`, wired to the existing registration API, with labeled fields, password guidance, focused validation errors, and explicit voice-access disclosures. Login and registration voice submissions require the existing spoken confirmation flow and guard against duplicate in-flight submissions.
- Improved Web Speech recognition processing: use the current final result, suppress quick duplicate transcripts, restart after normal end with bounded backoff, stop on fatal permission/device errors, and cancel timers/recognition when explicitly stopped or signed out. Unit tests use a mocked recognizer; real microphone permissions, recognition accuracy, and speech synthesis remain unverified.
- Added voice question entry and explicit “send question” handling on AI Teacher; typed/voice responses retain accessible announcements, and voice-submitted answers are spoken when browser speech synthesis exists.
- Assessment drafts now use server-side version checks to prevent stale saves, retain the student's local answers on conflict, show recovery choices, and delete drafts within successful submission. Assessment submissions include a user/topic-scoped idempotency key so retrying the same request returns the existing attempt. Two additive migrations are present; they were not applied to any configured database.
- Latest frontend tests: `npm run test` — 108 passed across 5 files. TypeScript/production build: `npm run build` — passed. `npm run lint` — exit 0 with warnings listed in the terminal output; no lint errors.
- Backend: a direct route smoke test against an explicitly created `sqlite+pysqlite:///:memory:` database passed draft restore/version conflict, idempotent submission, and draft cleanup checks. `alembic heads` reports `b1784a2d6c9e (head)`. No project backend test suite, configured PostgreSQL database, migration application, or user data was touched.
- Browser verification: local Vite rendered login and registration at desktop and mobile viewport sizes in light and dark themes; the registration empty-form error was visible, focused, and announced. The Vite `/api` proxy returned HTTP 502 because the local backend/database connection is unavailable, so no account was created and no authenticated route or academic workflow was verified with real server data.
- Production build demo-credential scan, actual browser microphone, independent screen-reader, and blind-student testing still need to be completed.

## Voice learning continuation and verification (24 Dec 2026)

- Lesson narration now has type-safe narration logic for every structured lesson block, and `resume lesson` continues from the saved overview/section. Position writes are serialized to keep fast section changes from persisting out of order. The new user-scoped `PUT /api/progress/topics/{topic_id}/lesson-position` validates overview/section bounds. The additive migration `c83f2b41d7a9` is the sole Alembic head; offline SQL generation succeeded. No migration was applied to a configured database.
- Practice and assessment now share targeted voice-answer dispatch for MCQs, numeric answers, and short answers. Numeric parsing covers digit strings, English number words, and common Hindi/Hinglish number words, including negative decimals. Voice-triggered practice checks speak the server feedback; assessment submission still requires explicit confirmation, warns about unanswered items, and speaks the result/error.
- Added focused frontend tests for initial/previous/next question cursor behavior, targeted question answers, decimal speech parsing, and lesson-resume intent parsing.
- Latest verification: `npm test` — 126 passed across 8 files (Vitest prints a non-failing jsdom “Not implemented: navigation to another Document” diagnostic); `npm run build` — TypeScript and Vite production build passed; `npm run lint` — exit 0 with 12 warnings and no errors; `git diff --check` — passed.
- Safety-bounded backend verification: Alembic reports `c83f2b41d7a9 (head)` and `python -m alembic upgrade head --sql` emitted the complete chain and the `topic_progress.lesson_section` DDL without connecting to a database. A direct TestClient smoke test used only an explicitly created in-memory SQLite database and verified persistence, per-user separation, and 422 rejection for invalid section bounds.
- The project backend test suite remains deliberately unrun: `backend/tests/conftest.py` unconditionally downgrades its selected database to base before upgrading. Isolation of the configured test target has not been established. The last known local PostgreSQL connection attempt failed password authentication, and the local API was unavailable; no authenticated end-to-end learner journey was verified against real server data.
- Still unverified: actual browser microphone/recognition, audible speech on a supported device, real screen-reader behavior, blind-student completion, and authenticated page rendering with the configured backend. Do not claim independent voice-only completion until those are demonstrated.

## Confirmed short answers and voice help

- Added the `short_answer` question type, reviewer-maintained `accepted_answers`, and a new additive migration (`d9d12c4e6a8b`). Grading uses Unicode normalization, case folding, punctuation/whitespace normalization, and exact matching against approved variants; it does not use fuzzy or AI grading. Student practice/assessment payloads do not expose accepted-answer variants. Assessment input over 100 characters is rejected rather than silently truncated.
- Practice and assessment provide a labeled short-answer textarea plus a text alternative to speech recognition. Spoken answer candidates are tied to the active question ID and must be explicitly confirmed; they can be corrected or discarded before being accepted. MCQ and numeric answers retain their existing handling. AI Teacher and lesson pages now provide contextual voice-help commands.
- Confirmation/correction/cancellation and contextual lesson, practice, assessment, and AI Teacher help now use the selected English, Hindi, or Hinglish voice-response language. Hindi answer dictation, confirmation, correction, and cancellation phrases are parsed explicitly; these are deterministic supported phrases, not general natural-language understanding.
- Added isolated backend `unittest` coverage for MCQ, numeric, and short-answer practice/assessment, accepted-answer privacy, retry idempotency, invalid authoring data, and overlong submissions. Tests use an explicitly in-memory SQLite database and dependency overrides; no configured database was touched.
- Validation: full frontend tests — 146 passed across 8 files (Vitest printed a non-failing jsdom navigation diagnostic); `npm run build` — TypeScript and Vite production build passed; `npm run lint` — exit 0 with 12 warnings and no errors; isolated backend unittest — 4 passed; `alembic heads` — `d9d12c4e6a8b (head)`; offline SQL generation emitted the short-answer enum/column changes; `git diff --check` — passed.
- No migration was applied. No project pytest suite was run because its fixture can downgrade the configured database. The live PostgreSQL login mismatch and stopped local API remain unresolved; registration, authenticated persistence, actual browser speech/microphone behavior, and screen-reader use remain unverified. No new curated short-answer course items were added; real items need educator approval, and no dedicated reviewer authoring UI was added.

## Local backend connection diagnosis (25 Dec 2026)

- Exact PostgreSQL failure: the running local PostgreSQL 18 server log reports `Role "saarthi" does not exist` for connections to `127.0.0.1:5432` and `::1:5432`; both matched the existing `pg_hba.conf` SCRAM password-authentication rules. The application has no root/backend `.env` or process `SAARTHI_DATABASE_URL` override and therefore defaults to user `saarthi`, database `saarthi`, localhost port 5432. No valid existing application database role/DSN was verified.
- Exact local HTTP failure: port 8000 was not listening. A temporary Uvicorn process started successfully, but read-only `GET /api/health` returned 500 because its `SELECT 1` hit the missing-role authentication failure. The Vite `/api` proxy points to port 8000; with no backend listener it produces the browser's proxy 502. The temporary API process was stopped and port 8000 confirmed closed afterward.
- No PostgreSQL role, password, `pg_hba.conf`, existing record, or database schema was changed. No migration was applied. The safe correction requires the owner/operator to configure a verified authorized existing app DSN locally; do not create/reset a role or redirect to another project's database without explicit authorization.
- Added `backend/tests/test_auth_isolated.py`, which runs the real FastAPI registration, login, cookie session, `/api/auth/me`, `/api/progress`, `/api/curriculum`, duplicate registration, and logout paths against an explicitly in-memory SQLite database. It passed along with `test_short_answer_grading.py` (1 auth flow and 4 short-answer tests). This is isolated route verification, not live PostgreSQL or seeded-dashboard integration.
- Current frontend verification: 146 Vitest tests passed and `npm run build` passed. Live registration/login and authenticated browser requests remain blocked on the authorized DSN; no backend destructive fixture was run.

## Prototype handoff snapshot (25 Dec 2026)

- Repository: existing worktree `saarthi-git`; branch `feat/voice-first-core`; HEAD `47ac7ba07fc86369fb21f0e157d53d2a9bc84536`. No commit/push was made. All current changes remain saved and uncommitted.
- Final worktree check: `git diff --check` passed. `git status --short` reports 40 modified tracked files, 19 untracked files, zero deletions.
- Exact validation evidence:
  - `frontend`: `npm test -- --run` — exit 0, 8 test files and 146 tests passed; Vitest emitted a non-failing jsdom navigation diagnostic.
  - `frontend`: `npm run build` — exit 0; `tsc -b` passed and Vite production build transformed 61 modules and completed successfully.
  - `frontend`: last `npm run lint` — exit 0, 12 warnings, no errors.
  - `backend`: `python -m unittest discover -s tests -p test_auth_isolated.py -v` — 1 test passed. It exercised real FastAPI registration, cookie auth, `/api/auth/me`, `/api/progress`, `/api/curriculum`, duplicate registration, logout, and login on explicitly in-memory SQLite; curriculum contains empty XI/XII subject lists because this test does not seed course data.
  - `backend`: `python -m unittest discover -s tests -p test_short_answer_grading.py -v` — 4 tests passed on explicitly in-memory SQLite.
  - Alembic offline inspection: `d9d12c4e6a8b (head)`; generated SQL includes the additive short-answer enum/column. No migration was applied. Project pytest/backend suite remains deliberately unrun because `backend/tests/conftest.py` downgrades its selected database to base.
- Work is incomplete for live prototype use: no authorized existing application DSN is configured. PostgreSQL's log says `Role "saarthi" does not exist`; app port 8000 is not running. The safe next action is for an authorized operator to configure the correct existing app DSN locally, then verify `/api/health` read-only before testing real registration/login and seeded curriculum. Do not create/reset a role or use another application's DB without explicit approval.
- Other outstanding verification: apply migrations only after the correct database is identified and approved; verify seeded dashboard and persistence against that DB; test refresh/network recovery, real browser microphone and speech synthesis, screen readers, and a blind student's end-to-end independent use. No live registration, authenticated browser journey, or blind-user completion is claimed.

### Modified tracked files

`PROGRESS.md`, `README.md`, `backend/app/grading.py`, `backend/app/models.py`, `backend/app/routers/assessment.py`, `backend/app/routers/curriculum.py`, `backend/app/routers/progress.py`, `backend/app/routers/review.py`, `backend/app/schemas.py`, `backend/app/seed/questions.py`, `backend/app/seed/run.py`, `backend/tests/test_api.py`, `backend/tests/test_phase2.py`, `backend/tests/test_security.py`, `docs/DEPLOYMENT.md`, `frontend/src/App.tsx`, `frontend/src/components/CommandBar.tsx`, `frontend/src/components/Layout.tsx`, `frontend/src/components/QuestionField.tsx`, `frontend/src/index.css`, `frontend/src/lib/a11y.tsx`, `frontend/src/lib/api.ts`, `frontend/src/lib/auth.tsx`, `frontend/src/lib/types.ts`, `frontend/src/lib/voice/VoiceProvider.tsx`, `frontend/src/lib/voice/intents.test.ts`, `frontend/src/lib/voice/intents.ts`, `frontend/src/lib/voice/messages.ts`, `frontend/src/lib/voice/useQuestionCursor.ts`, `frontend/src/pages/AccessibleFormatsPage.tsx`, `frontend/src/pages/AskTeacherPage.tsx`, `frontend/src/pages/AssessmentPage.tsx`, `frontend/src/pages/ChapterPage.tsx`, `frontend/src/pages/DashboardPage.tsx`, `frontend/src/pages/LoginPage.tsx`, `frontend/src/pages/PracticePage.tsx`, `frontend/src/pages/ReviewPage.tsx`, `frontend/src/pages/SettingsPage.tsx`, `frontend/src/pages/SubjectPage.tsx`, `frontend/src/pages/TopicPage.tsx`.

### Untracked files

`backend/alembic/versions/58dc3d9e1a4_assessment_drafts.py`, `backend/alembic/versions/b1784a2d6c9e_assessment_submission_idempotency.py`, `backend/alembic/versions/c83f2b41d7a9_lesson_position.py`, `backend/alembic/versions/d9d12c4e6a8b_short_answer_questions.py`, `backend/alembic/versions/e2b9f4d11c36_assessment_draft_version.py`, `backend/tests/test_auth_isolated.py`, `backend/tests/test_short_answer_grading.py`, `frontend/src/components/QuestionAnswerReview.tsx`, `frontend/src/components/QuestionField.test.tsx`, `frontend/src/components/VoiceAccessPanel.tsx`, `frontend/src/lib/assessmentSubmission.test.ts`, `frontend/src/lib/assessmentSubmission.ts`, `frontend/src/lib/voice/VoiceProvider.test.tsx`, `frontend/src/lib/voice/questionAnswer.ts`, `frontend/src/lib/voice/spokenNumber.test.ts`, `frontend/src/lib/voice/spokenNumber.ts`, `frontend/src/lib/voice/useAnswerConfirmation.ts`, `frontend/src/lib/voice/useQuestionCursor.test.tsx`, `frontend/src/pages/RegisterPage.tsx`.

## Full product repair (28 Dec 2026, branch `repair/full-product-2026-12-28`)
Baseline `a0d6998` (preserve branch): pytest 104 passed, Vitest 205 passed, Playwright 16 passed / 10 failed.

Fixed (each with a regression test):
- Voice journey regressions behind the 10 Playwright failures.
- Continuous "Listen to this lesson" player, controllable by voice (start, pause, resume, next/previous section, stop); resume after reload.
- Assessment answers survive network failures: device backup copy, persistent "not saved yet" notice, automatic retry; backups cleared on sign-out.
- Full journey by voice alone (end-to-end test): navigation, lesson, mark complete, practice with spoken summary, assessment with yes/no confirmation of dictated answers and of submit, results, progress, continue lesson, AI Teacher question by dictation, confirmed sign-out.
- Headphone mode: short interrupt commands while SAARTHI speaks.
- Backend: per-IP registration limit, 409 instead of 500 on duplicate sign-up race, `/api/health` 503 when DB down or schema behind, test-database guard.

Follow-up (same day):
- Parser: "second option" selected D; "lesson shuru karo" searched for a topic "shuru"; "lesson jari rakho" did not resume the lesson. Fixed, with ordinal, numbered and Hindi option forms.
- About 60 spoken page replies were English-only for Hindi/Hinglish users; they now follow the voice response language (`lib/voice/replies.ts`). Sign-in pages use the language last used on the device.
- A test checks that every command named in spoken help is understood by the parser.

Verified by execution (sandbox, Chromium headless, PostgreSQL): pytest 108 passed, Vitest 365 passed, Playwright 31 passed, `tsc -b` clean, lint 0 errors, Alembic single head, `alembic check` clean.

Not verified: real microphone input and recognition accuracy, audible speech output, NVDA/JAWS, testing with blind or low-vision students, Hindi/Hinglish recognition accuracy, AI Teacher with a configured model (`llm_provider=none` in this environment). No production deployment.


## Graph-rich showcase chapter update (29 Dec 2026)

- Added a separate feature branch `feat/graph-rich-chapters`; the production/default branch was not modified.
- Active showcase selection is now one chapter per subject: Physics XI — Motion in a Straight Line (existing); Mathematics XII — Applications of Derivatives; Chemistry XII — Chemical Kinetics; Biology XII — Organisms and Populations.
- Added two structured lesson topics for each of the three new chapters. Lessons include accessible equation/definition/table/worked-example blocks and graph blocks with axis labels, units, shape descriptions, key points, interpretation and numeric data tables.
- Added 3 practice and 5 assessment questions per new topic (48 questions total across the six new topics). Added independent numeric-answer calculations to `scripts/academic_check.py`.
- Retained the previous Maths, Chemistry and Biology chapter content and question rows in the database. Their chapters are marked not active by the curriculum seed; student curriculum, available-topic discovery, progress totals and AI retrieval now scope to chapters explicitly marked available. No database was seeded or migrated by this branch work.
- Updated API and browser test expectations for the four active chapters, topic names, progress and tactile graph downloads.
- Improved tactile graph axis placement to support negative x/y coordinates, needed for the derivative curve. The Biology age-profile tactile graph uses numeric x/y points; the three age profiles are also presented in a comparison table.
- Not verified in this environment: Python imports, backend tests, frontend tests/build, Playwright/axe, tactile SVG generation on the new graph blocks, live database seeding, deployed app behaviour, subject-expert review. The content is build-team authored and still requires independent teacher review. The branch is not merged or deployed.


## Repository status after Class XI–XII showcase and voice-result work (29 Dec 2026)

- Student-published content remains 4 chapters and 11 English topics: Physics XI Motion in a Straight Line (5 topics), Mathematics XII Applications of Derivatives (2), Chemistry XII Chemical Kinetics (2), and Biology XII Organisms and Populations (2). The original 88 questions remain the published question set.
- Four additional chapters have been added as review-only content: Physics XII Current Electricity, Mathematics XI Straight Lines, Chemistry XI Chemical Bonding and Molecular Structure, and Biology XI Cell: The Unit of Life. These add 8 lesson topics and 32 questions in review. They are intentionally not visible to students until independent approval; each is a selected showcase slice, not full NCERT chapter coverage.
- The reviewer queue therefore contains 20 latest lesson-language versions and 120 latest questions (including the Hindi draft version). Build-team review cannot publish content. Independent-teacher identity is assigned from the operator-managed SAARTHI_INDEPENDENT_REVIEWER_EMAILS allowlist.
- Voice command routing includes topic listing and opening a topic by number. After assessment submission, voice commands can navigate and repeat individual result-review entries; keyboard focus follows the spoken entry. The voice-only Playwright test uses a simulated recogniser and synthesiser and covers topic listing, numbered topic opening, assessment result navigation and focus.
- These browser tests validate application wiring, not real microphone recognition or audio quality. Real blind-student testing, NVDA/JAWS testing, certified Braille transcription review, refreshable Braille display testing, and physical tactile production/inspection remain outstanding.
- The four new chapters still need independent subject-teacher review for syllabus coverage, terminology, calculations, graph/diagram accuracy and question answer keys before publication. Current Electricity and Straight Lines have tactile graph templates; Chemical Bonding and Cell currently have structured Braille tables and spoken spatial descriptions but do not yet generate dedicated tactile SVG diagrams.

- Known syllabus-coverage gaps to close before calling these full chapters: Physics XII Current Electricity still needs mobility, non-linear V-I characteristics, electrical energy/power, internal resistance and emf, cell combinations, Kirchhoff's rules and Wheatstone bridge; Mathematics XI Straight Lines still needs lines parallel to axes, two-point form, angle between lines and point-to-line distance (normal form and general equation are listed as formative in the CBSE syllabus); Chemistry XI Chemical Bonding still needs Valence Bond Theory, hybridisation, Molecular Orbital Theory, homonuclear diatomic molecules and hydrogen bonding; Biology XI Cell still needs fuller coverage of cell-envelope modifications, cytoskeleton, cilia/flagella, centrioles and nucleus/chromosome structure.

## Current reconciled state (Pre-Review Release Hardening, `integration/dec30-recovery`)

- **Runtime policy:** Python 3.13, PostgreSQL 18 (aligned in `.github/workflows/verification.yml` with push trigger on `integration/**`), React 19, Vite 8. Repository default LLM provider is `none` (`backend/app/config.py`); local `.env` overrides stay untracked.
- **Database state (Alembic single head `f2a3b4c5d6e7`):** `105` chapters (`4` approved, `4` review_required, `97` not_started), `19` topics, `22` `TopicContent` rows (`11` approved, `9` review, `2` draft), `164` questions (`88` approved, `32` review, `44` draft), `0` classified difficulty, `0` `ContentReview` rows. Not all eight showcase chapters are approved.
- **Capabilities added since Phase 3:** Persistent contextual AI agent (`AgentContext`, `AgentExecution`, allowlisted tools), offline-first PWA (`sw.js`, `localTts.ts`, conflict archive), personalized learning profiles, misconception diagnosis (`DiagnosticEvent`), adaptive Socratic teaching (`SocraticSession`), difficulty-aware TVD learning comparisons, curriculum readiness dashboard (`/readiness`), review workbench filters + subject-scoped independent reviewer authorization, and deterministic matrix multiplication (`matrix_multiply`).
- **Remaining blockers:** External independent subject-teacher review/approval and difficulty classification via `/review`, physical NVDA/JAWS/Braille/microphone/blind-student validation, and running integration-branch GitHub Actions CI after commit/push approval.
