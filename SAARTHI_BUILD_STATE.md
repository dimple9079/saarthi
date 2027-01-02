# SAARTHI — Build State & Verification Evidence

**Branch:** `integration/dec30-recovery` (`@ 8e1f284`, CI Run #249 `success`; `main @ 9085aa6`, `0` ahead / `2` behind)
**Database:** PostgreSQL 18 (`saarthi` at `127.0.0.1:5432`, single linear Alembic head `f2a3b4c5d6e7` verified via `alembic heads` & `alembic_version`, `4` subjects, `105` chapters [`4` available], `23` topics, `26` `TopicContent` rows [`11` approved, `9` review, `6` draft], `183` questions [`88` approved, `32` review, `63` draft], `0` classified difficulty, `0` review audit rows)
**Runtime:** Python `3.13.15`, FastAPI, React 19, TypeScript, Vite 8, Node `v20.19.5`, npm `11.6.2`, PostgreSQL 18
**LLM Provider (local `.env`, not committed):** `openai_compatible:gemini-3.5-flash-lite` (repository default in `backend/app/config.py` is `SAARTHI_LLM_PROVIDER=none`)
**Braille Runtime:** `lou_translate (Liblouis) 3.40.0` at `C:\Users\sirvi\AppData\Local\Programs\liblouis` (User `PATH` + `LOUIS_TABLEPATH`)
**Open PRs (inspected read-only, not merged):** PR `#9` (`feat/docker-local-prototype@097f1b2` → `main`, `6` files `+123/-1`), PR `#12` (`feat/voice-chapter-navigation@f40652a` → `main`, `5` files `+138/-9`)

> **Latest P0/P3 Update (2027-01-02):**
> - **P0 Baseline reconciled:** Confirmed single Alembic head `f2a3b4c5d6e7` matches live DB `saarthi`, zero stashes, clean working tree at `8e1f284`, Run #249 **GREEN** (`completed / success`).
> - **P3 Language Policy & Difficulty Rubric Completed (uncommitted):**
>   - `backend/app/config.py`: Explicit per-language allowlist (`SAARTHI_LLM_VERIFIED_NON_ENGLISH_LANGUAGES`: `hi` / `hinglish`, whitespace/case normalized) + mandatory `SAARTHI_LLM_NON_ENGLISH_REVIEW_REF` + non-`none` provider check. `teacher.py` checks `language in verified_non_english_languages(get_settings())` while keeping `script_mismatch()` intact.
>   - `backend/app/routers/review.py`: Added canonical `DIFFICULTY_RUBRIC` + reviewer-only `GET /api/review/difficulty-rubric` endpoint; documented that classifying `draft`/`review` questions is permitted because `REQUIRED_QUESTION_APPROVAL_CHECKS` includes `"difficulty"`, while student-facing adaptive selection (`app.ai.remediation`) strictly filters `Question.status == ContentStatus.approved`.
>   - `frontend/src/pages/ReviewPage.tsx`: Added concise accessible rubric guidance beside the difficulty selector.
>   - `backend/tests/test_config_and_llm.py` & `backend/tests/test_remediation_engine.py`: Added regression tests for allowlist normalization, independent `hi`/`hinglish` gating, `script_mismatch()` protection, unclassified fallback, draft-question exclusion, viewing-lesson non-mastery, read idempotency, repeated-mistake `guided_practice`, practice-only `independent_retest`, and assessment-gated `step_up_challenge` (`hard`).
> - **Automated Tests Verified:**
>   - `python -m unittest tests.test_config_and_llm tests.test_remediation_engine tests.test_ai_teacher_upgrade tests.test_personal_teacher -v` → **`35/35` passed** (`0.808s`).
>   - `python -m unittest discover -s tests` → **`135/135` passed** (`9.018s`).
>   - `frontend`: `npx tsc --noEmit` → exit **`0`**.
>   - `git diff --check` → exit **`0`**.
> - **Remaining BLOCKED (External/Human):** `0/183` questions have difficulty classified and `0` `ContentReview` rows exist solely because `SAARTHI_INDEPENDENT_REVIEWER_EMAILS` / `SAARTHI_INDEPENDENT_REVIEWER_SUBJECTS` are unset (no operator-assigned independent subject teachers configured); Chapter 4 (`Laws of Motion`) remains `draft`/unpublished; live non-English Gemini review approval pending (never fabricated); physical NVDA/JAWS/Braille/microphone/blind-student validation pending; HTTPS production deployment pending.
> - **Single Next Highest-Priority Task:** Operator-configure independent subject-teacher reviewer accounts (`SAARTHI_INDEPENDENT_REVIEWER_EMAILS` and `SAARTHI_INDEPENDENT_REVIEWER_SUBJECTS`) to classify difficulty on the `88` approved questions and complete independent review of Chapter 4 (`Laws of Motion`).

> **Status tags used below:**
> `NOT IMPLEMENTED` · `IMPLEMENTED` · `AUTOMATED TESTED` · `REAL-WORLD VERIFIED`

---

## Six Intelligence Systems — Verified Status

| System | Status | Evidence | Remaining Gaps |
| --- | --- | --- | --- |
| **1. Central AI Intelligence** | `AUTOMATED TESTED` (live Chromium + Gemini) | 7/7 live Chromium voice-agent flows passed (`open_topic`, `ask_teacher` follow-up, explicit resume, ambiguous clarification, negated correction → `/assessment`, unknown refusal, duplicate guard) + live Gemini exam-status routing (`200`, `2521 ms`, `action=exam_status`). `test_agent.py` 8/8, `intents.test.ts` 212/212, `mockExamIntents.test.ts` 6/6, `naturalConversation.test.ts` 6/6, `workflow.test.ts` 4/4, `agentOrchestration.test.tsx` 5/5. | Physical microphone & live speech recognition (`REAL-WORLD VERIFIED` pending). |
| **2. Personal AI Teacher** | `AUTOMATED TESTED` (live Gemini) | `GET /api/ai-teacher/status` → `200 {"configured":true}`. Extended with 3 new teaching strategies (`analogy`, `guided`, `alternative`) in `DEPTH_RULES` + `resolve_explanation_mode()`, plus student-isolated adaptive misconception context injection (`status`, `repeated_mistakes`, `hints_used`, `stem_incorrect`, `missed_concept`) in `ai_teacher.py`. Keeps approved-only retrieval, `ungrounded_numbers()`, `verify_calculations()`, and `script_mismatch()` intact. `test_personal_teacher.py` + `test_ai_teacher_history.py` + `test_ai_teacher_upgrade.py` + `test_adaptive.py` + `test_stem.py` + `test_agent.py` = **`34/34` (`0.985s`)**. | Independent quality review before enabling `SAARTHI_LLM_NON_ENGLISH_VERIFIED=true`; UI dropdown exposure for `analogy`/`guided`/`alternative`. |
| **3. Advanced STEM Intelligence** | `AUTOMATED TESTED` (live Playwright + deterministic solvers) | Shared deterministic STEM reasoning engine (`backend/app/stem/engine.py`, `solvers.py`, `/api/stem/capabilities` & `/api/stem/solve` in `backend/app/routers/stem.py`, registered in `main.py`). Accessible **STEM Lab** UI (`frontend/src/pages/StemLabPage.tsx` at `/stem`, linked in `Layout.tsx`) with dynamic capability loading, step-by-step navigation (`Previous`/`Repeat`/`Next`/`Read summary`/`Explain with AI Teacher`), voice context (`useVoiceContext`/`usePageCommands`), and voice intents (`open_stem` in `intents.ts`, `VoiceProvider.tsx`, `agent.py`). Viewing a solution explicitly does not count as mastery. Verified: `test_stem.py`+`test_math_speech.py`+`test_mock_exams.py`+`test_agent.py` = **`28/28` (`0.631s`)**, Vitest focused = **`223/223` (`4/4` files)**, build exit **`0`** (`80` modules, `403 ms`), and live Chromium `e2e/stem-lab.spec.ts` = **`1/1` (`3.4s`)** across all 5 domains + validation error + step navigation. | Chemistry reaction mechanisms/3D molecular structures, Biology diagram expansion beyond Daniell cell (`Electrochemistry` review gate pending), and physical NVDA/mic/TTS testing. |
| **4. Student Learning Intelligence** | `AUTOMATED TESTED` (live PostgreSQL + Gemini) | Additive migrations `c2d4e6f8a0b2` (`topic_progress.hints_used`) and `d4e5f6a7b8c9` (`hint_events` unique constraint `(user_id, topic_id, request_key)`) applied to PostgreSQL 18. Request-level idempotency verified both sequentially and **concurrently** (5 parallel HTTP requests sharing one `Idempotency-Key` → `counts={1}, fresh=1, dups=4`). Live `POST /api/practice/questions/{id}/check` verified (`200` with `{"response": ...}`). Live assessment submission (`201`) → adaptive diagnosis (`needs_review`, `alt_exp=True`, `recs=['alternative_explanation']`) → Gemini voice-agent recommendation (`200`, `1365 ms`, `adaptive_recommendations`). | None for the core adaptive loop; physical student testing pending. |
| **5. Accessibility Intelligence** | `AUTOMATED TESTED` | Playwright E2E `16/16` cumulative across `journey.spec.ts` (9/9, incl. keyboard-only + axe zero-violation checks on all 11 approved topics), `voice-only.spec.ts` (3/3), `audio-graph.spec.ts` (1/1), `mock-exams.spec.ts` (1/1), `stem-lab.spec.ts` (1/1), and `interactive-teacher.spec.ts` (1/1). Real Braille conversion verified via `liblouis 3.40.0` (`ueb-g1`, `ueb-g2`, `hi`, BRF `4517` bytes). Milestone 6 adds student-isolated offline storage/sync queue (`frontend/src/lib/offline.ts`, `offline.test.ts`) and accessible online/offline live-region announcements in `Layout.tsx`. | Physical NVDA, Braille display/embosser, live microphone, browser TTS, and blind-student usability testing (`REAL-WORLD VERIFIED` pending). |
| **6. Exam Intelligence** | `AUTOMATED TESTED` (live PostgreSQL + Playwright + Gemini) | Complete vertical slice: `MockExam` model, migration `d4e5f6a7b8c9`, `mock_exams.py`, `MockExamsPage.tsx` (`/exams` linked in `Layout.tsx` + `DashboardPage.tsx`), voice intents (`open_exams`, `create_mock_exam`, `resume_mock_exam`, `exam_time_remaining`, `exam_status`, confirmation-gated `submit`), backend agent actions, `test_mock_exams.py`, `mockExamIntents.test.ts` (6/6), and `e2e/mock-exams.spec.ts` (`1/1`, `2.7s`: dashboard → `/exams` → create → timer → save → reload resume → submit → results/readiness → conflict `409` on retry with different key). Live multi-student isolation verified (`GET`/`PUT`/`POST` → `404`). Live Gemini routed `"Could you tell me if I am prepared enough for my upcoming science test?"` → `exam_status` (`200`, `2521 ms`). | Per-question time tracking and rubric-grounded subjective grading beyond `app.grading.grade()`; physical NVDA/mic/TTS testing pending. |

---

## Baseline Test & Build Summary

- **Alembic migration head (PostgreSQL 18):** `d4e5f6a7b8c9 (head)` (`c2d4e6f8a0b2` → `d4e5f6a7b8c9`, additive, applied cleanly).
- **Backend unit tests (Milestone 3 run):** `20/20` passed (`1.034s`) across `test_mock_exams`, `test_adaptive`, `test_adaptive_practice`, and `test_agent`.
- **Backend DB-free unit tests (earlier baseline):** `48/48` passed (`test_config_and_llm`, `test_auth_isolated`, `test_adaptive`, `test_adaptive_practice`, `test_agent` [8/8], `test_ai_teacher_history`, `test_ai_teacher_upgrade`, `test_math_speech` [10/10]).
- **Frontend production build (`tsc -b && vite build`, Milestone 3 run):** Exit `0` (`79` modules, `432 ms`).
- **Frontend Vitest (unsandboxed baseline):** `30/30` files, `483/483` tests passed.
- **Live PostgreSQL 18 + Gemini Milestone 3 journey:** Temporary user registered and cleaned up (`CLEANUP_TEMP_USER: OK`). Verified hint idempotency (`duplicate=False` → retry `duplicate=True` → new key `hints_used=2`), assessment submit (`201`), adaptive memory (`needs_review`, `alt_exp=True`, `['alternative_explanation']`), Gemini agent (`200`, `1365 ms`, `adaptive_recommendations`), mock exam create (`201`, `4` questions, `remaining=899`), autosave (`200`), submit (`200`, retry OK, conflicting key `409`), and readiness (`building`, `confidence=low`, `assess=1`, `exams=1`).
- **Playwright E2E (baseline, live FastAPI + PostgreSQL 18 + `liblouis 3.40.0`):** `13/13` passed (`journey.spec.ts`, `voice-only.spec.ts`, `audio-graph.spec.ts`).
- **Live Gemini voice-agent Chromium verification (baseline):** `7/7` flows passed (`open_topic`, `ask_teacher` follow-up, explicit resume, ambiguous clarification, negated correction → `/topics/1/assessment`, unknown refusal, duplicate guard).

---

## Changes Made in Milestone 3

- `backend/app/models.py`: Added `HintEvent` (`hint_events`, `UniqueConstraint("user_id", "topic_id", "request_key")`) and `MockExam` (`mock_exams`, `UniqueConstraint("user_id", "submission_key")`); restored `created_at` onto `ContentReview`.
- `backend/alembic/versions/d4e5f6a7b8c9_exam_intelligence_and_hint_idempotency.py`: New additive Alembic migration creating `hint_events` and `mock_exams`.
- `backend/app/routers/progress.py`: Request-level idempotency on `POST /api/progress/topics/{topic_id}/hint` via `Idempotency-Key` header or `request_key` JSON body.
- `backend/app/routers/mock_exams.py` + `backend/app/main.py`: New router exposing `POST /api/exams`, `GET /api/exams`, `GET /api/exams/readiness`, `GET /api/exams/{exam_id}`, `PUT /api/exams/{exam_id}/answers`, and `POST /api/exams/{exam_id}/submit` (reusing `app.grading.grade()`).
- `frontend/src/pages/MockExamsPage.tsx` + `frontend/src/App.tsx`: New accessible `/exams` page under `<RequireAuth>`.
- `backend/tests/test_mock_exams.py`: Regression tests covering hint idempotency, approved-only multi-chapter creation, student isolation (`404`), autosave, idempotent/conflicting submission, expiry blocking autosave, and `insufficient_evidence` readiness.
- `SAARTHI_BUILD_STATE.md`: Updated with Milestone 3 evidence and remaining gaps.

---

## Milestone 3.1 Verification Summary

- **Backend unit tests:** `20/20` passed (`1.056s`) across `test_mock_exams`, `test_adaptive`, `test_adaptive_practice`, and `test_agent`.
- **Frontend production build (`tsc -b && vite build`):** Exit `0` (`79` modules, `409 ms`).
- **Frontend focused Vitest (unsandboxed):** `5/5` files, `232/232` tests passed (`mockExamIntents.test.ts` 6/6, `intents.test.ts` 212/212, `naturalConversation.test.ts` 6/6, `workflow.test.ts` 4/4, `App.routes.test.tsx` 4/4).
- **Playwright E2E (`e2e/mock-exams.spec.ts`):** `1/1` passed (`2.7s`, total `3.9s`).
- **Live PostgreSQL 18 + Gemini checks:**
  - `POST /api/practice/questions/{id}/check` (`{"response": ...}`) → `200`
  - 5× concurrent `POST /api/progress/topics/1/hint` with shared `Idempotency-Key` → `counts={1}`, `fresh=1`, `dups=4`
  - Multi-student isolation on `MockExam` (`GET`/`PUT`/`POST` by Student B) → `404`/`404`/`404`
  - Live Gemini exam-readiness voice agent → `200`, `2521 ms`, `action=exam_status`

## Milestone 4 — Advanced STEM Intelligence (Deterministic Engine)

- `backend/app/stem/__init__.py`, `backend/app/stem/engine.py`: Shared `StemSolution` / `StemStep` dataclasses, `fmt_num()`, and zero-`eval` `safe_eval_numeric()`.
- `backend/app/stem/solvers.py`: Deterministic solvers for Mathematics, Physics, Chemistry (exact `fractions.Fraction` RREF chemical equation balancer + nested brackets + atom conservation audit), Biology (monohybrid Punnett square), and Graph data analysis.
- `backend/app/routers/stem.py` + `backend/app/main.py`: Registered `GET /api/stem/capabilities` and `POST /api/stem/solve` (authenticated via `require_student` + CSRF guard).
- `backend/tests/test_stem.py`: `7/7` tests covering no-`eval` safety, Math/Physics/Chemistry/Biology/Graph solvers, auth (`401`/`403`), and validation (`422`). Combined run: `28/28` passed (`0.631s`).

## Milestone 4.1 — Accessible STEM Lab & Voice Integration

- `frontend/src/pages/StemLabPage.tsx` + `frontend/src/App.tsx` (`/stem`) + `frontend/src/components/Layout.tsx` (`STEM Lab` nav link).
- `frontend/src/lib/voice/intents.ts`, `frontend/src/lib/voice/VoiceProvider.tsx`, `backend/app/routers/agent.py`: Added `open_stem` intent & agent action routing natural requests for quadratic, derivative, balancing, half-life, Punnett square, kinematics, and Newton's 2nd Law.
- `frontend/src/lib/voice/stemIntents.test.ts`: `1/1` passed (combined Vitest run `4/4` files, `223/223` passed).
- `frontend/e2e/stem-lab.spec.ts`: `1/1` passed (`3.4s`) on live FastAPI + PostgreSQL 18 covering Math quadratic + step nav, Physics Ohm's Law + `alert` validation, Chemistry nested balancing, Biology Punnett square, and Graph trend analysis.

## Milestone 4.2 — Conversational STEM Intelligence (In-Conversation Solver)

- `backend/app/routers/agent.py`: Added `"stem_solve"` to `ALLOWED_ACTIONS`, validated `stem_params` via `_sanitize_stem_params()` (strict allowlist of `problem_type` & scalar/list keys; rejects booleans, unknown keys, oversized strings/arrays), and instructed Gemini to extract structured parameters without computing answers itself.
- `frontend/src/lib/voice/VoiceProvider.tsx`: Added `activeStemRef` (cleared on sign-out for cross-student isolation), direct in-conversation `POST /api/stem/solve` execution without navigating to `/stem`, step navigation (`next step`, `previous step`, `repeat step N`, `explain the second step again` in both `case 'repeat':` and priority 2.7), and AI Teacher formula follow-up grounded in the verified answer.
- `frontend/src/lib/voice/intents.ts`: Excluded `step` from bare 2-word `next`/`previous` question matching so `"next step"` / `"previous step"` stay deterministic.
- `backend/tests/test_stem.py`: Added `test_agent_stem_params_sanitizer` (`test_stem.py` + `test_agent.py` = **`16/16` passed, `0.353s`**).
- `frontend/src/lib/voice/conversationalStem.test.tsx`: Verified in-conversation `POST /api/stem/solve` execution without leaving `/` plus `next step` / `previous step` / `explain the second step again` (`5/5` files, **`244/244` Vitest passed**; build exit **`0`**, `80` modules, `385 ms`).
- **Live Gemini + PostgreSQL 18 verification:** `"Find the roots of x squared minus 5x plus 6 equals 0"` → `POST /api/agent/command` `200` (`3827 ms`, `action=stem_solve`, `stem_params={'problem_type': 'math_quadratic', 'a': 1, 'b': -5, 'c': 6}`) → `POST /api/stem/solve` `200` (`answer=x = 3, 2`, `verified=True`); temp user cleaned up (`CLEANUP_M42: OK`).

## Milestone 4.3 — Persistent STEM Learning Intelligence

- `backend/app/models.py` + `backend/alembic/versions/e6f7a8b9c0d1_stem_interactions.py`: Added `StemInteraction` (`stem_interactions`, unique `(user_id, request_key)`). Applied cleanly to PostgreSQL 18 (`e6f7a8b9c0d1 (head)`).
- `backend/app/stem/engine.py`: Added deterministic `check_explanation_consistency(solution_answer, explanation)` checking key numeric values in supplementary AI Teacher prose.
- `backend/app/routers/stem.py`: Persisted `POST /api/stem/solve` with idempotent `Idempotency-Key`/`request_key`, plus `GET /api/stem/history`, `GET /api/stem/latest`, `PATCH /api/stem/{id}/step` (`event_type="solution_viewed"`, never mastery), `POST /api/stem/{id}/attempt` (`attempted`/`correct`), and `POST /api/stem/{id}/check-explanation`.
- `backend/app/routers/agent.py` + `frontend/src/lib/voice/VoiceProvider.tsx`: Added `"stem_resume"` and `"stem_history"` actions for cross-session/device continuity without leaving the conversation.
- `backend/tests/test_stem.py`: Verified persistence, idempotency, step updates, attempt evaluation, consistency check, and cross-student `404` isolation (`test_stem` + `test_agent` + `test_mock_exams` = **`20/20`, `1.358s`**).
- Frontend build exit **`0`** (`80` modules, `380 ms`); Vitest focused = **`4/4` files, `32/32` passed**.

## Milestone 4.3.1 — STEM Adaptive Learning Bridge

- `backend/app/adaptive.py`: Integrated persisted `StemInteraction` evidence strictly per student into `compute_adaptive_summary()` (zero migrations, zero duplicate engines).
  - Added `stem_solutions_viewed`, `stem_attempts`, `stem_correct`, `stem_incorrect` on `TopicDiagnosis` and `*_total` totals on `AdaptiveSummary`.
  - Viewed-only solutions (`solution_requested`/`solution_viewed`) **never** set `has_evidence=True` or award mastery.
  - Repeated incorrect topic-linked STEM attempts (`>= 2`) increment `repeated_mistake_count`, trigger `needs_review` (when no passing assessment exists), and emit `alternative_explanation` recommendations.
- `backend/tests/test_adaptive.py`: Added `test_stem_viewed_never_grants_mastery_and_independent_attempts_drive_recommendations`.
- **Backend regression suite:** `test_adaptive` + `test_adaptive_practice` + `test_stem` + `test_mock_exams` + `test_agent` → **`30/30` passed (`1.169s`)**.
- **Live PostgreSQL 18 + Gemini check:** `LIVE_M431_OK: {'viewed_no_mastery': True, 'incorrect_triggers_review': True, 'status': 'needs_review', 'alt_exp': True, 'gemini_status': 200, 'gemini_ms': 4372, 'gemini_action': 'adaptive_recommendations'}` (temp user removed: `CLEANUP_M431`).

## Milestone 5 — Advanced Personal AI Teacher Intelligence

- `backend/app/ai/teacher.py`: Added `analogy`, `guided` (Socratic hint without revealing final answer), and `alternative` teaching strategies to `DEPTH_RULES` and `resolve_explanation_mode()`, optional `student_context` injection (verified persisted adaptive evidence only), and a topic-scoped retrieval fallback when pedagogy wording (`"real life analogy"`, `"hint without telling"`) lowers BM25 coverage (strictly within the open approved `topic_id`).
- `backend/app/routers/ai_teacher.py`: Expanded `explanation_mode` Literal and computed read-only student-isolated `student_context` from `compute_adaptive_summary(db, user)` when a topic has real misconception/hint/STEM-error evidence.
- `backend/tests/test_personal_teacher.py`: Added focused tests for new strategies & mode detection (`test_personal_teacher` + `test_ai_teacher_history` + `test_ai_teacher_upgrade` + `test_adaptive` + `test_stem` + `test_agent` = **`34/34`, `0.985s`**).
- **Targeted live verification (PostgreSQL 18 + Gemini, Topic 1 `Position and displacement`, Student A with 2 incorrect STEM attempts vs isolated Student B):**
  - `alternative`: `200` (`4082 ms`), **`outcome=answered`**, `sources=2` (different mental model grounded in approved passages).
  - `analogy`: `200` (`1885 ms`), retrieval succeeded; safety guard (`LOW_QUALITY_MESSAGE`, e.g. `ungrounded_numbers`) honestly fell back to verbatim approved passages rather than weakening grounding.
  - `guided`: `200` (`4861 ms`), retrieval succeeded; safety guard (`LOW_QUALITY_MESSAGE`) honestly fell back to verbatim approved passages.
  - Student B remained isolated (`has_evidence=False`, `stem_attempts_total=0`); temp users cleaned up (`CLEANUP_M5V`).

## Milestone 5.0.1 — Grounded Teaching Strategy Reliability

- **Root cause reproduced:** Live diagnostic on Topic 1 (`Position and displacement`) proved `guided` (and `analogy`) drafts occasionally introduced illustrative numbers absent from approved passages (e.g., `ungrounded_numbers: {'5'}`), triggering the strict `LOW_QUALITY_MESSAGE` guard.
- `backend/app/ai/teacher.py`:
  - Tightened `DEPTH_RULES["analogy"]`, `DEPTH_RULES["guided"]`, and `DEPTH_RULES["alternative"]` to use qualitative wording without inventing numbers.
  - Added **controlled single-retry regeneration** (max 1 retry) only when `ungrounded_numbers()` is non-empty, passing the offending numbers back to rewrite qualitatively and running the **exact same full validation guards** on the regenerated draft. Zero safety checks weakened.
- `backend/tests/test_personal_teacher.py`: Added `test_controlled_retry_regenerates_without_ungrounded_numbers`.
- **Backend regression suite:** `test_personal_teacher` + `test_ai_teacher_history` + `test_ai_teacher_upgrade` + `test_adaptive` + `test_stem` + `test_agent` → **`35/35` passed (`0.980s`)**.
- **Live 7/7 mode verification (PostgreSQL 18 + `gemini-3.5-flash-lite`, Topic 1 `Position and displacement`, after adding `"exam"` to topic-scoped fallback):**
  - `simple`: `200` (`2797 ms`), **`answered`**, `sources=4`
  - `detailed`: `200` (`5012 ms`), **`answered`**, `sources=4`
  - `example`: `200` (`4869 ms`), **`answered`**, `sources=2`
  - `exam`: `200` (`1772 ms`), **`answered`**, `sources=4`
  - `alternative`: `200` (`2618 ms`), **`answered`**, `sources=4`
  - `analogy`: `200` (`6313 ms`), **`answered`**, `sources=2`
  - `guided`: `200` (`7832 ms`), **`answered`**, `sources=2`
  - Regression: `test_personal_teacher` + `test_ai_teacher_history` + `test_ai_teacher_upgrade` → **`14/14` passed (`0.337s`)**.
  - Cleanup: `CLEANUP_M502: removed 1 temp users`.

## Milestone 5.1 — Interactive Teaching Intelligence

- `backend/app/routers/ai_teacher.py`: Added `POST /api/ai-teacher/teach/question` (approved question selection prioritizing missed/unseen questions) and `POST /api/ai-teacher/teach/evaluate` (deterministic `app.grading.grade()`, persists `PracticeAnswer` into `adaptive.py`, returns `increase_challenge` / `exam` on correct, `diagnose_and_hint` / `guided` without spoiler on first mistake, `alternative_explanation` / `alternative` on repeated mistake).
- `frontend/src/pages/AskTeacherPage.tsx`: Exposed all 7 verified teaching strategies (`simple`, `detailed`, `example`, `exam`, `analogy`, `guided`, `alternative`) in the mode selector.
- `backend/tests/test_personal_teacher.py`: Added `test_interactive_teach_question_evaluate_and_adaptive_loop` (`37/37` backend tests passed in `1.496s`).
- Frontend build exit **`0`** (`80` modules, `448 ms`).
- Live PostgreSQL 18 check: `LIVE_M51_OK: {'qid': 1, 'e1_mode': 'guided', 'e1_spoiler': False, 'e2_mode': 'alternative'}` (temp user removed: `CLEANUP_M51`).

## Milestone 5.1.1 — Complete Interactive Teaching Experience

- `frontend/src/pages/AskTeacherPage.tsx`: Added the accessible **"Quiz me interactively"** card (`aria-labelledby="quiz-heading"`) wired to existing `POST /api/ai-teacher/teach/question` and `POST /api/ai-teacher/teach/evaluate`, featuring MCQ/numeric/text inputs, `Check answer`, `Next diagnostic question`, `Exit interactive quiz`, live `role="status"` feedback, and one-click strategy buttons (`Get a guided hint` / `Explain another way`).
- `frontend/e2e/interactive-teacher.spec.ts`: Added live Chromium E2E covering `/topics/1/ask` quiz start → question load → answer evaluation → next diagnostic question → clean exit (**`1/1` passed, `2.3s`**, total `3.3s`; temp user removed: `CLEANUP_TEACH_E2E`).
- Frontend production build (`tsc -b && vite build`): Exit **`0`** (`80` modules, `366 ms`).

## Milestone 5.1.2 — Voice-First Interactive Teaching Intelligence

- `frontend/src/lib/voice/intents.ts`: Added `start_quiz`, `quiz_hint`, and `stop_quiz` intents (with `stop_quiz` placed before generic `stop_speaking` so `"stop the interactive session"` never collides).
- `frontend/src/lib/voice/VoiceProvider.tsx`: Added `'start_quiz' | 'quiz_hint' | 'stop_quiz'` to `PageAction`, `ACTION_LABEL`, and dispatch switch.
- `frontend/src/pages/AskTeacherPage.tsx`: Connected the interactive quiz card to `usePageCommands` (`start_quiz`, `quiz_hint`, `stop_quiz`, `select_option`, `dictate_answer`, `correct_answer`, `check_answer`, `next_question`, and context-aware `repeat`). Spoken answers and corrections save as drafts and evaluate **only** when explicitly checked.
- `frontend/src/lib/voice/quizVoiceIntents.test.ts`: Added focused intent & correction tests.
- Server-side DB idempotency: `backend/app/models.py` (`PracticeAnswer.request_key` + `UniqueConstraint("user_id", "request_key")`), additive migration `backend/alembic/versions/f7a8b9c0d1e2_practice_answer_request_key.py` applied to PostgreSQL 18 (`f7a8b9c0d1e2 (head)`), `backend/app/routers/ai_teacher.py` (`Idempotency-Key` / `request_key`, `409` on conflict, `duplicate` flag, `IntegrityError` handling), and `quizAttemptKeyRef` retry-key preservation in `AskTeacherPage.tsx`.
- **Database-level concurrency proof (PostgreSQL 18):** 5 parallel requests sharing one `Idempotency-Key` → **`fresh=1, dups=4, conflict_409=409, new_dup=False, pg_rows=2`** (`EXACTLY_ONCE_PG_VERIFIED: OK`).
- Backend regression suite: **`40/40` passed (`1.368s`)** across `test_personal_teacher`, `test_ai_teacher_history`, `test_ai_teacher_upgrade`, `test_adaptive`, `test_stem`, `test_mock_exams`, and `test_agent`.
- Frontend production build (`tsc -b && vite build`): Exit **`0`** (`80` modules, `374 ms`).
- Frontend focused Vitest (unsandboxed): **`6/6` files, `247/247` passed** (`quizVoiceIntents`, `stemIntents`, `mockExamIntents`, `intents`, `conversationalStem`, `VoiceProvider`).
- Duplicate-submission fix: Added synchronous `quizInFlightRef` guard + shared `evaluateQuizAnswer()` (`setQuizBusy(true/false)`) in `AskTeacherPage.tsx`, and fixed missing `joinedload` import in `backend/app/routers/progress.py` (which caused `500` on `GET /api/progress`).
- Playwright E2E (live FastAPI + PostgreSQL 18): **`4/4` passed (`1.2m`)** across `e2e/interactive-teacher.spec.ts` (`2.2s`) and all 3 `e2e/voice-only.spec.ts` tests (`51.3s`, `6.3s`, `10.6s`); temp users removed (`CLEANUP_E2E: removed 4 temp users`).

## Milestone 6 — Accessibility & Offline Intelligence Foundation

- `frontend/src/lib/offline.ts`: Student-isolated offline lesson cache (`saarthi:offline:${userId}:lessons`) and idempotent pending event sync queue (`saarthi:offline:${userId}:queue`) with `saveOfflineLesson`, `getOfflineLesson`, `listOfflineLessons`, `removeOfflineLesson`, `enqueuePendingEvent`, `syncPendingEvents`, and `clearUserOfflineData`. Never caches passwords, cookies, or tokens.
- `frontend/src/components/Layout.tsx`: Added global accessible `role="status"` offline banner & live online/offline transition announcements clearly stating that saved lessons work offline while live Gemini AI Teacher requires connectivity.
- `frontend/src/lib/offline.test.ts`: Verified student isolation, cleanup, event deduplication, and failed-event retry preservation.

### Manual Accessibility Checklist (`REAL-WORLD VERIFIED` — Pending)
- [ ] NVDA + Chromium walkthrough: Login → Dashboard → Subject/Chapter/Topic → Lesson → AI Teacher → Interactive Quiz → STEM Lab → Mock Exam → Braille BRF download.
- [ ] Physical microphone speech recognition in English, Hindi, Hinglish, and Marathi.
- [ ] Browser TTS narration clarity, long-answer pause/resume, and headphone barge-in (`"ruko"`).
- [ ] Physical Braille display / embosser check of generated `.brf` files (`ueb-g1`, `ueb-g2`, `hi`).
- [ ] Blind-student usability session collecting real task-completion feedback.

## Milestone 6.1 — Complete Offline Learning Experience

- `frontend/src/pages/TopicPage.tsx`: Added accessible **"Save lesson offline"** / **"Saved offline (remove)"** button reusing `saveOfflineLesson` / `getOfflineLesson` / `removeOfflineLesson` (saves only approved lesson content) plus offline cached-copy fallback banner with `saved_at` timestamp when API fetch fails.
- `frontend/src/components/Layout.tsx`: Wired automatic `syncPendingEvents()` on reconnect & authenticated mount (announcing synced/pending counts) and `clearUserOfflineData(user.id)` on logout so student data never leaks.
- `frontend/e2e/offline.spec.ts`: Live Chromium E2E verifying saving an approved lesson offline, student-namespaced `localStorage` with zero secrets, and automatic cleanup on sign-out (**`1/1` passed, `2.1s`**, total `3.4s`).
- Frontend build exit **`0`** (`81` modules, `493 ms`); Vitest focused **`2/2` files, `6/6` passed** (`offline.test.ts`, `App.routes.test.tsx`).

## Milestone 6.2 — Offline-First PWA Shell & Bookmarks

- `frontend/public/manifest.webmanifest`: Added installable PWA web manifest (`SAARTHI — Learning Atlas`, standalone display).
- `frontend/public/sw.js`: Added versioned Service Worker (`saarthi-shell-v1`) caching app shell & static assets only (**strictly skips `/api/*`**, never caches tokens/cookies/student data in shared Cache Storage), cleaning obsolete `saarthi-shell-*` caches without touching `localStorage`.
- `frontend/index.html` + `frontend/src/main.tsx`: Linked manifest and progressively registered `/sw.js` in production builds (`import.meta.env.PROD`).
- `frontend/src/lib/offline.ts` + `frontend/src/lib/offline.test.ts`: Added student-isolated `toggleOfflineBookmark` / `listOfflineBookmarks` cleared on sign-out via `clearUserOfflineData`.
- Build verified: `dist/sw.js` & `dist/manifest.webmanifest` present; Vitest `2/2` files, `7/7` passed.
- **Live Chromium PWA E2E (`e2e/pwa-offline.spec.ts` + `e2e/offline.spec.ts`):** **`2/2` passed (`4.3s`)** — verified Service Worker activated, `/index.html` cached, **zero `/api/*` entries in Cache Storage**, full browser reload succeeded with `context.setOffline(true)` (`383ms`), and logout cleared student-namespaced offline storage (`2.4s`).

## Milestone 6.3 — Offline Practice & Learning Continuity

- `frontend/src/lib/offline.ts`: Extended student-isolated storage with `getOfflineNote`/`saveOfflineNote`, `getOfflinePracticeDraft`/`saveOfflinePracticeDraft`, deterministic provisional grader `gradeOfflineAnswer()` (MCQ & numeric with tolerance, always returning `provisional: true`), and per-user concurrent sync guard `activeSyncUsers` inside `syncPendingEvents()`.
- `frontend/src/pages/TopicPage.tsx`: Added accessible offline study notes textarea & bookmark toggle inside the cached offline lesson view (cleared on sign-out via `clearUserOfflineData`).
- `frontend/src/lib/offline.test.ts`: Added tests covering notes isolation, draft recovery, provisional MCQ/numeric grading, concurrent sync deduplication, and logout cleanup.
- Frontend production build (`tsc -b && vite build`): Exit **`0`**; Vitest focused passed (see exact totals in report).

## Milestone 6.3.1 — Complete Interactive Offline Practice

- `frontend/src/lib/offline.ts`: Extended `OfflineLesson` with optional `practice_questions?: OfflineSavedQuestion[]`.
- `frontend/src/components/OfflinePracticePanel.tsx`: Accessible offline MCQ/numeric practice panel with keyboard-first question navigation (`Previous question` / `Next question`), automatic draft persistence via `saveOfflinePracticeDraft()`, deterministic local grading via `gradeOfflineAnswer()`, explicit **`PROVISIONAL · Not server-confirmed`** status banner & live announcements, and idempotent event queuing via `enqueuePendingEvent()`.
- `frontend/src/pages/TopicPage.tsx`: Mounted `<OfflinePracticePanel>` inside the cached offline lesson view when `savedOffline.practice_questions?.length` > 0.
- `frontend/src/components/OfflinePracticePanel.test.tsx`: Verified MCQ & numeric answering, draft persistence across remount, `PROVISIONAL` labelling, and idempotent event queuing (**`3/3` files, `9/9` passed**; build exit **`0`**, `82` modules, `394 ms`).

## Milestone 6.3.2 — Automatic Offline Learning Package

- `backend/app/routers/assessment.py`: Added authenticated `GET /api/topics/{topic_id}/offline-package` serving **only approved** MCQ/numeric practice questions (`correct_option` / `numeric_answer` + `tolerance`) for the selected approved topic (`404` on unapproved/missing topics; never cached in shared SW cache because `/api/*` is excluded).
- `frontend/src/pages/TopicPage.tsx`: Clicking **"Save lesson offline"** now fetches `/api/topics/{id}/offline-package` and saves the lesson + `practice_questions` together atomically in `saveOfflineLesson()`, preserving any prior saved copy on download failure.
- `frontend/e2e/offline.spec.ts`: Verified downloaded `practice_questions.length > 0` in student-namespaced `localStorage`, zero secrets, and logout cleanup.
- **Live verification:** Frontend build exit **`0`** (`82` modules, `399 ms`); Playwright `e2e/offline.spec.ts` + `e2e/pwa-offline.spec.ts` = **`2/2` passed (`3.7s`)**; `e2e/offline-journey.spec.ts` = **`1/1` passed (`2.8s`, total `4.1s`)** covering online auth → SW active → download package → zero `/api/*` in Cache Storage → zero secrets in `localStorage` → aborted lesson fetch falls back to cached lesson + `OfflinePracticePanel` → answer & `PROVISIONAL (not server-confirmed)` grading → pending idempotent queue (`len=1`) → sign-out clears `lessons`, `queue`, and `practice` (`CLEANUP_633: removed 1 temp users`).

- **Live offline sync proof (`e2e/offline-sync.spec.ts` + PostgreSQL 18):** **`1/1` passed (`1.8s`, total `3.0s`)** — verified reconnect triggers `Layout.tsx` `syncPendingEvents()`, valid event drains to backend, failed event (`fail-1`) stays preserved in queue, duplicate re-sync with same `request_key` drains cleanly, and PostgreSQL 18 confirms **`practice_answers=1`** (`CLEANUP_634: removed 1 temp users`).

## Milestone 6.3.5 — Secure Offline Authentication Continuity

- `frontend/src/lib/offline.ts`: Added minimal non-credential `OfflineGrant` (`saveOfflineGrant`, `readOfflineGrant`, `clearOfflineGrant`, 24h TTL, stores ONLY `user_id`, `display_name`, `class_level`, `expires_at` — zero passwords, tokens, emails, or cookies).
- `frontend/src/lib/auth.tsx`: Saves grant on online `/api/auth/me`, `login`, and `register`; clears grant on `401`, `logout`, `logoutAll`, and `BroadcastChannel` `logout`; restores strictly read-only `student` view **only** on transport failure when `!navigator.onLine` and the grant is unexpired. Server revocation cannot be checked while completely offline (documented limitation).
- `frontend/src/lib/offline.test.ts`: Added unit test verifying no credentials/tokens, expiry deletion, and logout cleanup (**`4/4` Vitest files, `14/14` passed**; build exit **`0`**, `82` modules, `386 ms`).
- **Live Playwright E2E:** **`4/4` passed (`7.9s`)** across `offline-journey.spec.ts` (`2.9s`), `offline-sync.spec.ts` (`1.6s`), `offline.spec.ts` (`2.0s`), and `pwa-offline.spec.ts` (`279ms`); temp users removed (`CLEANUP_635: removed 3 temp users`).

- **Live real-offline auth E2E (`e2e/offline-auth.spec.ts`):** **`1/1` passed (`2.5s`, total `3.6s`)** — genuine `context.setOffline(true)` + full `page.reload()` on `/topics/1` opens cached lesson & `OfflinePracticePanel`, expired grant denies access (`/login`), reconnect restores normal server session, and logout clears `saarthi:offline:grant` (`CLEANUP_636: removed 1 temp users`).
- **Security classification:** Non-credential 24h TTL local grant enables read-only offline viewing only (never authorizes `/api/*`). Server-side revocation cannot be checked while offline, and a shared device user with DevTools access could tamper with `localStorage` — server-signed asymmetric grants remain an optional future hardening step.

- **Milestone 6.3.7 — Real-UI Offline Practice-to-Sync E2E (`e2e/offline-practice-to-sync.spec.ts` + full 6-spec suite):** **`6/6` passed (`13.6s`)** — unseeded UI flow: login → SW active → download Topic 1 → `context.setOffline(true)` → full reload on `/topics/1` → answer via `OfflinePracticePanel` → `PROVISIONAL (not server-confirmed)` → reload offline confirms draft persists → reconnect drains queue to PostgreSQL 18 → **`PG_REAL_UI_P2S_COUNT: user_id=55 practice_answers=1`** → logout clears grant (`CLEANUP_637: removed 5 temp users`).

## Milestone 6.4 — Offline Voice & Accessibility Intelligence

- `frontend/src/lib/voice/localTts.ts`: Strictly filters `speechSynthesis.getVoices()` to `localService === true` (never claims cloud voices work offline), handles missing TTS/voices honestly with screen-reader text fallback, supports `pauseLocalTts`, `resumeLocalTts`, `stopLocalTts`, and persists clamped speaking rate (`0.75×`–`1.5×`).
- `frontend/src/pages/TopicPage.tsx`: Added accessible **`Offline narration controls`** toolbar (`Read lesson aloud`, `Pause`, `Resume`, `Stop`, `Speed` selector, `voiceschanged` listener, live `role="status"` readout) inside the cached offline lesson view. Explicitly states that cloud speech recognition & Gemini AI Teacher require connectivity while keyboard/screen-reader controls work offline.
- `frontend/src/lib/voice/localTts.test.ts`: Verified speaking-rate clamping/persistence and strict `localService === true` filtering.
- Frontend production build (`tsc -b && vite build`): Exit **`0`** (`83` modules, `374 ms`); Vitest **`4/4` files, `12/12` passed**.
- **Milestone 6.4.1 — Live Chromium offline narration E2E (`e2e/offline-narration.spec.ts`):** **`1/1` passed (`2.5s`)** on Windows + Chromium:
  - Real detected voices: **`5` total, `5` `localService: true`** (incl. `Microsoft David - English (United States)`, `Microsoft Ravi - English (India)`, `Microsoft Heera - English (India)`).
  - Verified full `context.setOffline(true)` reload, persistent speaking rate (`1.25×`), `Read lesson aloud` / `Pause` / `Resume` / `Stop` status announcements, and **zero external cloud TTS/STT requests** while offline (`CLEANUP_641: removed 1 temp users`).

## Milestone 6.5 — Offline Production Hardening

- `frontend/src/lib/offline.ts`:
  - Added `saveOfflineLessonSafe()` returning explicit `{ ok: false, reason: 'quota_exceeded' | 'storage_unavailable' }` without deleting prior saved lessons.
  - Added `getOfflineStorageUsageBytes(userId)` for student-isolated storage visibility.
  - Hardened `syncPendingEvents()` with bounded exponential backoff (`next_retry_at`, capped at 60s), `attempts` / `last_error` tracking, and explicit **`409` conflict preservation** (`conflict: true`, returned in `{ synced, failed, conflicts }`).
- `frontend/src/lib/offline.test.ts`: Added tests for `QuotaExceededError`, student-isolated byte usage, prior-lesson preservation on failure, and `409` conflict preservation.

## Milestone 6.5.1 — Offline Recovery & Sync Retry Cap

- `frontend/src/lib/offline.ts`:
  - Added `permanent_failure?: boolean` to `PendingOfflineEvent` and `MAX_SYNC_ATTEMPTS = 5` inside `syncPendingEvents()` to stop infinite retry loops while preserving failed events for inspection.
  - Added `resolveOfflineConflict(userId, requestKey)` to explicitly dismiss/resolve a preserved conflict or failed queue item.
- `frontend/src/pages/TopicPage.tsx`:
  - Switched "Save lesson offline" from `saveOfflineLesson()` to `saveOfflineLessonSafe()`, announcing `quota_exceeded` / `storage_unavailable` with `'assertive'` while preserving previously saved lessons.
  - Added total offline storage usage (`KB` via `getOfflineStorageUsageBytes(user.id)`) to the save announcement.
- `frontend/src/lib/offline.test.ts`:
  - Added test verifying `next_retry_at` backoff skipping premature retries and `permanent_failure: true` after `MAX_SYNC_ATTEMPTS`.
  - Extended conflict test to assert `resolveOfflineConflict(1, 'conf-1')` removes the conflict entry.
- **Verification:**
  - Frontend production build (`tsc -b && vite build`): Exit `0` (`83` modules, `285 ms`).
  - Frontend focused Vitest (unsandboxed): `5/5` files, `18/18` passed (`offline.test.ts` 7/7, `OfflinePracticePanel.test.tsx` 1/1, `localTts.test.ts` 2/2, `auth.test.tsx` 4/4, `App.routes.test.tsx` 4/4).
## Milestone 6.5.1.1 — Offline Browser Recovery E2E

- `frontend/src/components/Layout.tsx`: Added accessible `Offline sync conflicts` region (`role="region"`) surfacing `conflict` (HTTP 409) and `permanent_failure` queue items with a `Resolve conflict` button wired to `resolveOfflineConflict(user.id, ev.request_key)` (leaving unrelated pending events intact) and updated sync live announcements to include conflict count.
- `frontend/e2e/offline-recovery.spec.ts`: Added 5 live Chromium E2E tests covering:
  1. Simulated `QuotaExceededError` & storage unavailable error → assertive announcement (`Device storage is full` / `Offline storage is unavailable`), storage usage KB display, prior saved lesson preserved.
  2. Real HTTP 409 sync conflict (live PostgreSQL) → conflict stays queued, visible in `Offline sync conflicts` region, resolved via UI button while unrelated pending event remains untouched.
  3. Real HTTP Service Worker cache-version update (`saarthi-shell-v1` → `saarthi-shell-v2` via temporary `dist/sw.js` update, restored in `finally`) → obsolete `saarthi-shell-v1` cache deleted, zero `/api/*` in Cache Storage, offline reload succeeds, lessons/notes/drafts/pending queue preserved.
  4. Persistent Chromium browser restart (`chromium.launchPersistentContext`) → genuine `OfflinePracticePanel` pending event, `OfflineGrant`, and cached lesson survive full browser close/reopen offline; reconnect drains queue to PostgreSQL with exact count (`1` row).
  5. Two-student account isolation → lessons, notes, bookmarks, grants, and queues isolated; Student A logout clears only Student A's namespace and never deletes Student B's keys.
- **Verification:**
  - Frontend production build (`tsc -b && vite build`): Exit `0` (`83` modules, `286 ms`).
  - Full frontend Vitest (unsandboxed): **`37/37` files, `504/504` tests passed** (`12.82s`).
  - Playwright offline E2E suite (live FastAPI + PostgreSQL 18): **`12/12` passed** across 8 specs:
    - Existing 7 specs (`offline-auth`, `offline-journey`, `offline-narration`, `offline-practice-to-sync`, `offline-sync`, `offline`, `pwa-offline`): `7/7` passed.
    - `offline-recovery.spec.ts`: **`5/5` passed (`14.5s`)**.
  - PostgreSQL restart-sync proof: `PG_RESTART_SYNC: [('offrec.restart.1798742424774.646@saarthi.app', 1), ('offrec.restart.1798742519356.360@saarthi.app', 1)]` and `('offrec.restart.1798742556776.828@saarthi.app', 1)`. Temp users cleaned up (`19` + `6` removed).

## Milestone 6.5.1.2 — Conflict Data Preservation

- `frontend/src/lib/offline.ts`:
  - Added `ArchivedOfflineConflict` (`user_id`, `request_key`, `status: 'resolved' | 'discarded'`, `archived_at`, full `original_event`) stored in student-scoped `saarthi:offline:${userId}:conflict_archive`.
  - Updated `resolveOfflineConflict(userId, requestKey, status = 'resolved')` so resolving never silently deletes a conflicted event — it archives the complete original event (`request_key`, `endpoint`, `payload`, `last_error`, `created_at`, `archived_at`, `user_id`) and removes only that key from the active queue.
  - Added `discardOfflineConflict(userId, requestKey)` storing an auditable `status: 'discarded'` archive entry.
  - `syncPendingEvents()` reads only `queueKey(userId)`, so archived events can never accidentally synchronize again.
  - Included `conflictArchiveKey(userId)` in `getOfflineStorageUsageBytes(userId)` and `clearUserOfflineData(userId)`.
- `frontend/src/components/Layout.tsx`:
  - Upgraded `Offline sync conflicts` region to display distinct counts for `pending`, `conflict/stopped`, `resolved`, and `discarded`.
  - Wired `Resolve (archive)` (preserves full original event) and inline two-step `Discard` → `Confirm discard` / `Cancel` confirmation (no native `window.confirm()` popup).
  - Added accessible `<details>` panel (`Archived conflict details — never resubmitted automatically`) showing status, `request_key`, `endpoint`, `last_error`, timestamps, and full formatted `payload` JSON.
- `frontend/src/lib/offline.test.ts`: Added assertions verifying full archived event preservation, `discardOfflineConflict` `status: 'discarded'`, unrelated pending event preservation, archived events never re-syncing, and cross-student archive isolation/cleanup.
- `frontend/e2e/offline-recovery.spec.ts`: Extended real HTTP 409 conflict E2E to test `Resolve (archive)`, two-step `Discard` → `Cancel` → `Confirm discard`, inspecting archived details, confirming archived events are never resubmitted on `online`, and verifying `conflict_archive` isolation across two students on logout.
- **Verification:**
  - Frontend production build (`tsc -b && vite build`): Exit `0` (`83` modules, `302 ms`).
  - Frontend focused Vitest (unsandboxed): **`5/5` files, `18/18` tests passed** (`3.90s`).
  - Playwright `e2e/offline-recovery.spec.ts` (live FastAPI + PostgreSQL 18): **`5/5` passed (`15.3s`)**; `PG_RESTART_SYNC: [('offrec.restart.1798742783349.779@saarthi.app', 1)]`; `CLEANUP_USERS: 6`.

## Milestone 6.5.2 — Cross-Browser & Final Offline Hardening

- **Environment:** Microsoft Windows 11 Home Single Language · Chromium (`chromium-1260`) · Firefox `162.0.1` (`firefox-1589`) · PostgreSQL 18 (`127.0.0.1:5432`).
- **Two genuine runtime defects found & fixed:**
  1. `frontend/public/sw.js`: `install` now extracts same-origin `/assets/*.js` and `/assets/*.css` references from `/index.html` and precaches them atomically inside `cache.addAll()` before `skipWaiting()`. On any install failure (e.g., missing asset or mid-update network drop), the partial cache is deleted and the previous SW stays active — preventing mixed JS/CSS bundles and broken offline reloads.
  2. `frontend/src/lib/voice/localTts.ts`: Added `activeGeneration` token guard so Firefox's trailing `utterance.onend` fired after `speechSynthesis.cancel()` no longer overwrites `"Narration stopped."` with `"Finished reading offline lesson."`.
- `frontend/e2e/offline-hardening.spec.ts`: Added live Chromium E2E covering:
  1. Independent **Build A → Build B** update (genuinely changed JS/CSS asset hashes + `saarthi-shell-v1` → `saarthi-shell-v2`), failed-update rollback (missing Build B JS keeps Build A active with zero lingering `v2` cache), zero mixed assets, zero `/api/*` cached, and full survival of lessons/notes/drafts/pending queue on offline reload.
  2. Multi-lesson scale storage (Topics 1–4 saved with monotonic byte growth), safe removal of Topic 4 preserving pending queue and archived conflicts, and keyboard-only offline accessibility landmarks & `Tab` traversal.
- **Verification:**
  - Production build (`tsc -b && vite build`): Exit `0` (`83` modules, `414 ms`).
  - Full frontend Vitest (unsandboxed): **`37/37` files, `504/504` tests passed** (`14.19s`), plus `localTts.test.ts` **`2/2`** after Firefox fix.
  - **Chromium (`chromium-1260`) offline E2E (9 specs, live FastAPI + PostgreSQL 18):** **`14/14` passed (`39.8s`)**, `PG_RESTART_SYNC: [('offrec.restart.1798743149180.444@saarthi.app', 1)]`, `CLEANUP_USERS: 14`.
  - **Firefox `162.0.1` offline E2E (7 specs, live FastAPI + PostgreSQL 18):** **`7/7` passed** (`offline-auth` 3.8s, `offline-journey` 2.8s, `offline-practice-to-sync` 4.0s, `offline-sync` 1.6s, `offline` 2.2s, `pwa-offline` 1.0s, and `offline-narration` 4.7s after `activeGeneration` fix; `7` total / `7` `localService: true` voices detected, incl. `Microsoft David`, `Microsoft Ravi`, `Microsoft Heera`).
  - Re-verified `offline-narration.spec.ts` on Chromium after fix: **`1/1` passed (`2.7s`)** (`5` total / `5` `localService: true` voices). Temp users cleaned up (`6` + `2` removed).
- **Documented browser-specific & manual limitations:**
  - Firefox does not support Chromium's desktop PWA install prompt (`beforeinstallprompt`) or Web Speech `SpeechRecognition` (cloud STT); offline reading, practice, SW caching, local TTS, and reconnect sync all work.
  - Manual verification still required for **NVDA**, **JAWS**, **physical Windows speech clarity**, **Braille display/embosser output**, and **blind-student usability sessions**.

## Milestone 7 — Advanced Central AI Agent

- `backend/app/models.py` + `backend/alembic/versions/b8c9d0e1f2a3_agent_contexts.py`: Added student-isolated, TTL-bounded `AgentContext` (`agent_contexts`, `UniqueConstraint("user_id")`, 24h expiry). Applied cleanly to PostgreSQL 18 (`f7a8b9c0d1e2 -> b8c9d0e1f2a3 (head)`).
- `backend/app/routers/agent.py`:
  - Expanded safe multi-step `ALLOWED_WORKFLOW_STEPS` (`open_topic`, `open_practice`, `open_assessment`, `progress`, `ask_teacher`, `adaptive_recommendations`, `open_exams`, `open_stem`).
  - Added student-isolated `GET /api/agent/context`, `PUT /api/agent/context` (approved-topic validation, `404` on unapproved), and `DELETE /api/agent/context`.
  - Updated `AGENT_SYSTEM_PROMPT` for structured multi-step `plan`, negation/self-corrections, mixed-language requests (English/Hindi/Hinglish/Marathi), and strict data-vs-instruction prompt-injection safety.
  - Integrated persisted non-expired `AgentContext` into `POST /api/agent/command`, returning `plan_status` (`current`/`pending`) and `context_restored: bool` while persisting only verified non-`unknown` actions.
- `frontend/src/lib/voice/workflow.ts`: Extended `WorkflowStep` with `ask_teacher`, `adaptive_recommendations`, `open_exams`, and `open_stem` (routes + localized labels in `en`/`hi`/`hinglish`/`mr`), and added `restoreWorkflow()` and `cancelWorkflowWithSummary()`.
- **Verification:**
  - Backend unit tests (`test_agent`, `test_stem`, `test_mock_exams`, `test_adaptive`): **`27/27` passed (`1.899s`)** — includes multi-step plan sanitization, context lifecycle, TTL expiry ignoring stale context, cross-student isolation, and unapproved-topic `404`.
  - Frontend production build (`tsc -b && vite build`): Exit `0` (`83` modules, `447 ms`).
  - Frontend voice-agent Vitest (`5/5` files): **`42/42` passed (`2.89s`)** (`workflow.test.ts` 5/5, `agentOrchestration`, `conversationalStem`, `naturalConversation`, `VoiceProvider`).
  - **Live Gemini (`gemini-3.5-flash-lite`) + PostgreSQL 18 multi-turn proof:**
    - Turn 1 (`"Position and displacement revise karo, phir practice aur test lena"`, `4062 ms`): `action=open_topic`, `topic_id=1`, `plan=['open_topic','open_practice','open_assessment']`, persisted in `agent_contexts`.
    - `GET /api/agent/context` (`12 ms`): `topic_id=1`, `subject='physics'`, `expired=False`.
    - Turn 2 self-correction (`"Nahi, mera matlab sirf AI Teacher se simple explanation tha"`, `3358 ms`): **`context_restored=True`**, resolved `topic_id=1` without repetition, switched to `action=ask_teacher`. Temp user cleaned up (`CLEANUP_M7: 1`).

## Milestone 7.1 — Persistent Agent Context Auto-Restoration

- `frontend/src/lib/api.ts`: Added `api.delete(path)` reusing the existing `request()` helper.
- `frontend/src/lib/voice/intents.ts`: Guarded `resume_speaking` and `no` so explicit `"task"` / `"plan"` phrases (`"continue my previous task"`, `"cancel that task"`) reach the workflow/context handler instead of colliding.
- `frontend/src/lib/voice/VoiceProvider.tsx`:
  - Added once-per-session `GET /api/agent/context` auto-restoration when authenticated, `!auth.loading`, and online (StrictMode-safe via `restoredContextUserIdRef`).
  - Account switching & logout increment `contextReqIdRef` and reset local context/workflow state so late responses from an old account can never overwrite a newer account.
  - Restores workflows via `restoreWorkflow()` **without auto-navigating or auto-executing**, announcing the restored plan via `role="status"`.
  - Added natural local commands (zero LLM required): `"what were we doing?"`, `"continue my previous task"`, and `"cancel that task"` (which calls `DELETE /api/agent/context` so cancelled plans never resume).
- `frontend/src/lib/voice/contextRestore.test.tsx`: Added 4 focused Vitest tests covering unauthenticated/loading skip, StrictMode single-fetch + no auto-execute + what/continue/cancel flow, expired/empty context handling, and account-switching late-response rejection.
- `frontend/e2e/agent-context.spec.ts`: Added live Chromium E2E covering persisted multi-step plan in PostgreSQL → full `page.reload()` → no auto-navigation + `"Restored your previous learning plan (3 steps)"` status → `"What were we doing?"` → `"Continue my previous task"` (`/topics/1`) → `"Cancel that task"` (verifies PostgreSQL cleared).
- **Verification:**
  - Frontend production build (`tsc -b && vite build`): Exit `0` (`83` modules, `390 ms`).
  - Full frontend Vitest (unsandboxed): **`38/38` files, `509/509` tests passed** (`13.11s`).
  - Live Chromium E2E (`e2e/agent-context.spec.ts`, live FastAPI + PostgreSQL 18): **`1/1` passed (`2.8s`, total `3.8s`)**; `CLEANUP_USERS: 2`.
  - (Milestone 7 file-count correction: Milestone 7 itself changed **7** files — 6 modified + 1 new migration `b8c9d0e1f2a3_agent_contexts.py`.)

## Milestone 7.2 — Advanced Contextual Conversation & Task Recovery

- `frontend/src/lib/voice/workflow.ts`:
  - Added explicit `WorkflowStepStatus` (`'pending' | 'running' | 'completed' | 'failed' | 'cancelled'`).
  - Extended `LearningWorkflow` with `workflowId`, `originalRequest`, `requestKey`, `paused`, `stepStates`, and `lastResult`.
  - Updated `startWorkflow()` (initializes `stepStates` with step 0 `'running'`) and `advanceWorkflow()` (marks current step `'completed'`, next step `'running'`, never repeating completed steps).
  - Added `markWorkflowStepState()`, `pauseWorkflow()`, `resumePausedWorkflow()`, `getWorkflowSummary()`, and `isPauseWorkflowCommand()`.
  - Extended `isAdvanceWorkflowCommand()` with `"ab next wala karo"` / `"next wala karo"`.
- `frontend/src/lib/voice/intents.ts`: Guarded `pause_speaking` with `!t.includes('task') && !t.includes('plan')` so `"pause my task"` / `"task roko"` reach the workflow handler.
- `frontend/src/lib/voice/VoiceProvider.tsx`: Wired `isPauseWorkflowCommand()` (pauses without losing state and persists summary to `PUT /api/agent/context`) and `resumePausedWorkflow()` into `"continue my previous task"`.
- `frontend/src/lib/voice/workflow.test.ts` + `frontend/src/lib/voice/contextRestore.test.tsx`: Added tests verifying explicit step states, `workflowId`, `requestKey`, `failed` reporting, pause/resume persistence, and Hinglish advance commands.
- **Verification:**
  - Frontend production build (`tsc -b && vite build`): Exit `0` (`83` modules, `440 ms`).
  - Full frontend Vitest (unsandboxed): **`38/38` files, `510/510` tests passed** (`13.39s`).
  - Live Chromium E2E (`e2e/agent-context.spec.ts`, live FastAPI + PostgreSQL 18): **`1/1` passed (`2.7s`, total `3.6s`)**; `CLEANUP_USERS: 1`.

## Milestone 7.3 — Advanced Agent Planning & Tool Orchestration

- `backend/app/models.py` + `backend/alembic/versions/c9d0e1f2a3b4_agent_executions.py`: Added persistent `AgentExecution` (`agent_executions`, `UniqueConstraint("user_id", "request_key")`) with step status tracking, attempts, idempotency keys, verified results, errors, and lease expiration. Applied cleanly to PostgreSQL 18 (`b8c9d0e1f2a3 -> c9d0e1f2a3b4 (head)`).
- `backend/app/ai/tools.py`: Centralized typed `TOOL_REGISTRY` with strict Pydantic `extra="forbid"` schemas, risk classification (`read_only` / `reversible` / `consequential`), approved-topic checks, and student-isolated DB execution (`open_topic`, `ask_teacher`, `open_practice`, `open_assessment`, `progress`, `adaptive_recommendations`, `open_exams`, `open_stem`).
- `backend/app/routers/agent.py`: Added controlled execution endpoints (`POST /api/agent/executions`, `GET /api/agent/executions/latest`, `GET /api/agent/executions/{id}`, `POST /api/agent/executions/{id}/step`, `POST /api/agent/executions/{id}/cancel`, `PATCH /api/agent/executions/{id}/steps/{index}`), idempotent `request_key` / `Idempotency-Key` creation, execution lease concurrency protection (`409`), `MAX_STEP_ATTEMPTS = 3`, stale-lease recovery, and `409` protection on completed steps.
  - **Real PostgreSQL bug caught & fixed:** In `run_next_execution_step()`, mutating the `steps` JSON list in place skipped SQLAlchemy dirty-tracking on PostgreSQL. Fixed by assigning fresh `[dict(s) for s in steps]` copies and calling `flag_modified(row, "steps")` on every commit.
- `frontend/src/lib/voice/VoiceProvider.tsx`: Added local voice commands backed by `/api/agent/executions/*` (`"what has been completed"`, `"what is remaining"`, `"retry the failed step"`, `"start that plan"`).
- `backend/tests/test_agent_orchestrator.py`: Added 6 tests covering allowlist/arg rejection, idempotent creation + cross-student `404`, **partial failure on Step 3 + retry WITHOUT repeating Steps 1–2**, completed-step protection (`409`) + cancel, lease concurrency/recovery, and unapproved-topic fail-closed behavior.
- **Verification:**
  - Backend orchestrator + regression (`test_agent_orchestrator`, `test_agent`, `test_stem`, `test_mock_exams`, `test_adaptive`): **`33/33` passed (`1.263s`)**; post-fix `test_agent_orchestrator` + `test_agent`: **`16/16` passed (`0.603s`)**.
  - Frontend production build (`tsc -b && vite build`): Exit `0` (`83` modules, `392 ms`).
  - Full frontend Vitest (unsandboxed): **`38/38` files, `510/510` tests passed** (`13.44s`).
  - **Live PostgreSQL 18 4-step proof:** `PG_M73_SEQ: [('partial', 1, 3), ('partial', 2, 2), ('partial', 3, 1), ('completed', 4, 0)]`, verified real DB outputs (`open_topic` → `/topics/1`, `ask_teacher` → `grounded: True`, `open_practice` → `practice_count: 3`, `open_exams` → `/exams`), duplicate retry returned `duplicate=True`, Student B isolation `{'get': 404, 'step': 404}`, temp users cleaned up (`CLEANUP_M73: 2`).

## Milestone 7.3.1 — Live Gemini-to-Execution Orchestration E2E

- **Real bug caught & fixed in Chromium E2E:** While on `/topics/1/ask`, `AskTeacherPage`'s `dictate_question` handler intercepted `"What has been completed"` and pasted it into the question textbox instead of running the execution status command. Fixed in `frontend/src/lib/voice/VoiceProvider.tsx` by guarding `dictate_question` with `!isTaskControl` for exact-match task/execution control phrases.
- `frontend/e2e/agent-orchestrator.spec.ts`: Added live Chromium multi-turn E2E verifying persisted 4-step execution (`open_topic`, `ask_teacher`, `open_practice`, `open_exams`) → `"Start that plan"` ×2 (`/topics/1`, `/topics/1/ask`) → full `page.reload()` without auto-executing Steps 3–4 (`status='partial'`, `completed=2`, `remaining=2`) → `"What has been completed"` status announcement → `"Start that plan"` ×2 (`/topics/1/practice`, `/exams`) → PostgreSQL `status='completed'`, `attempts=1` on all 4 steps.
- **Verification:**
  - **Live Gemini (`gemini-3.5-flash-lite`) → PostgreSQL 18 proof:**
    - Prompt: `"Physics ka Motion in a Straight Line lesson kholo, simple explanation do, phir practice karao aur mock test open karo."` (`1648 ms`).
    - Returned `action='open_topic'`, `topic_id=1`, `plan=['open_topic', 'ask_teacher', 'open_practice', 'open_assessment']`.
    - All 4 steps executed sequentially with `attempts=1`, duplicate retry returned `duplicate=True`, completed-step `PATCH` returned `409`, separate pending execution cancelled cleanly, Student B isolation returned `404`/`404` (`CLEANUP_M731: 2`).
  - **Real Chromium E2E (`e2e/agent-orchestrator.spec.ts`):** **`1/1` passed (`3.7s`, total `4.8s`)**.
  - **Frontend production build (`tsc -b && vite build`):** Exit `0` (`83` modules, `372 ms`).
  - **Focused Vitest (`VoiceProvider` + `contextRestore`):** **`2/2` files, `29/29` tests passed (`2.46s`)**.

## Milestone 7.4 — Unified Learning Intelligence Integration

- `backend/app/ai/tools.py`: Extended `TOOL_REGISTRY` (zero duplication, zero new migrations) with 4 deep intelligence tools returning **verified backend outputs**, not just navigation URLs:
  1. `teacher_explain` (`TeacherExplainToolArgs`): Calls `app.ai.teacher.ask()` directly with approved-only `topic_id`, `language`, `explanation_mode`, and student-isolated adaptive context; preserves all grounding guards and `SourceRef` attribution.
  2. `stem_solve` (`StemToolArgs`): Calls existing deterministic solvers (`app.stem.solvers`), persists `StemInteraction` (`event_type='solution_requested'`, never awards mastery), and enforces `request_key` idempotency (`duplicate=True`).
  3. `practice_question` (`TopicToolArgs`): Selects an approved practice question (prioritizing unseen for this student) without leaking `correct_option`.
  4. `exam_status` (`EmptyToolArgs`): Queries student-owned `MockExam` rows (`total_exams`, `in_progress_exam_id`, `latest_score`, `latest_passed`).
  - Also fixed `AdaptiveSummary.diagnoses`, `TopicDiagnosis.status != "insufficient_evidence"`, and `Recommendation.action_type` field mappings in `tools.py`.
- `backend/tests/test_unified_tools.py`: Added tests covering the unified 6-step workflow (`open_topic` → `teacher_explain` → `stem_solve` → `adaptive_recommendations` → `practice_question` → `exam_status`), `StemInteraction` non-mastery persistence, `request_key` idempotency, student isolation, and unapproved-topic rejection.
- **Verification:**
  - **Deterministic backend regression** (`test_unified_tools`, `test_agent_orchestrator`, `test_agent`, `test_stem`, `test_mock_exams`, `test_adaptive`, `test_personal_teacher`): **`40/40` passed (`1.508s`)**.
  - **Live Gemini (`gemini-3.5-flash-lite`) + PostgreSQL 18 6-step unified workflow (`2084 ms` total):**
    - `STEP 1 open_topic`: `completed` (`topic_id=1`)
    - `STEP 2 teacher_explain` (`1953 ms` live Gemini): `completed` (`outcome='answered'`, `grounded=True`)
    - `STEP 3 stem_solve`: `completed` (`answer='v = 10 m/s, s = 25 m'`, `deterministic=True`)
    - `STEP 4 adaptive_recommendations`: `completed` (`count=1`)
    - `STEP 5 practice_question`: `completed` (`question_id=1`, `correct_option` withheld)
    - `STEP 6 exam_status`: `completed` (`total_exams=0`)
    - Temp user cleaned up (`CLEANUP_M74: 1`).

## Milestone 7.4.1 — Real Unified Learning Journey E2E

- `frontend/e2e/agent-unified-learning.spec.ts`: Added real Chromium E2E running against live FastAPI + PostgreSQL 18 + live **Gemini (`gemini-3.5-flash-lite`)** (zero mocks):
  - Creates a persisted 6-step unified execution (`open_topic`, `teacher_explain`, `stem_solve`, `adaptive_recommendations`, `practice_question`, `exam_status`) for approved Topic 1 (`Position and displacement`).
  - Runs Steps 1–2 via real CommandBar (`"Start that plan"` → `/topics/1`, `/topics/1/ask`) verifying live Gemini `outcome='answered'`, `grounded=true`, and approved `sources`.
  - Reloads the real browser mid-workflow verifying NO auto-execution (`status='partial'`, `completed=2`, `remaining=4`) and accurate `"What has been completed"` live announcement.
  - Runs Steps 3–6 sequentially via CommandBar verifying deterministic STEM (`v = 10 m/s`, `event_type='solution_requested'`), `adaptive_recommendations`, `practice_question` with zero `correct_option` leak, and read-only `exam_status` (`total_exams=0`).
  - Separately verifies `POST /api/exams` (creation using Topic 1's real `chapter_id`, `status='in_progress'`) and `POST /api/exams/{id}/submit` (`status='submitted'`, idempotent key) so `exam_status` is never conflated with exam creation/grading.
- **Verification:**
  - Frontend production build (`tsc -b && vite build`): Exit `0` (`83` modules, `478 ms`).
  - Full frontend Vitest (unsandboxed): **`38/38` files, `510/510` tests passed** (`14.62s`).
  - Live Chromium E2E (`e2e/agent-unified-learning.spec.ts`): **`1/1` passed (`5.4s`, total `6.5s`)**; `CLEANUP_USERS: 1`.
- **Honest scope limitations:**
  - `backend/app/stem/solvers.py` does not currently include a **matrix multiplication** solver (supported deterministic solvers remain `math_expression`, `math_quadratic`, `math_derivative`, `physics_kinematics`, `physics_ohms_law`, `physics_force`, `chemistry_balance`, `chemistry_half_life`, `biology_punnett`, and `graph_analyze`).
  - Exam **grading-result verification** is not established by the `agent-unified-learning.spec.ts` evidence alone (it verifies creation `status='in_progress'`, submission `status='submitted'`, and separate `exam_status` read-only retrieval).

## Milestone 7.5 — Agent Reliability, Safety & Production Hardening

- **Four genuine production-hardening fixes in `backend/app/routers/agent.py`:**
  1. **Duplicate concurrent create safety:** Wrapped `db.commit()` in `create_execution()` with `IntegrityError` handling (rolls back and returns existing execution with `duplicate=True` instead of HTTP `500`).
  2. **Atomic row-level locking:** Added `.with_for_update()` on single-row `AgentExecution` queries (`get_execution`, `run_next_execution_step`, `cancel_execution`, `replace_pending_step`) for strict concurrent lease protection on PostgreSQL.
  3. **Max-retry JSON dirty-tracking fix:** Assigned fresh `[dict(s) for s in steps]` + `flag_modified(row, "steps")` inside the `attempts >= MAX_STEP_ATTEMPTS` branch so `"Maximum retry attempts reached."` always persists on PostgreSQL.
  4. **Mid-execution cancel race protection:** Re-reads `row.status` via `db.refresh(row)` after `execute_tool()` finishes so a step that was cancelled while running (e.g., slow Gemini call) never overwrites `cancelled` back to `partial` or `completed`.
- `backend/tests/test_agent_orchestrator.py`: Added `test_max_retry_cap_persists_failure_and_prompt_injection_rejected` verifying 3-attempt cap persistence and `422` rejection of injected extra tool arguments (`{"sql": "SELECT * FROM users"}`).
- **Verification (clearly separated):**
  - **Deterministic / mocked backend regression** (`test_unified_tools`, `test_agent_orchestrator`, `test_agent`, `test_stem`, `test_mock_exams`, `test_adaptive`, `test_personal_teacher`): **`41/41` passed (`1.434s`)**.
  - **Real PostgreSQL 18 concurrency stress test:** 5 simultaneous `POST /api/agent/executions` sharing one `Idempotency-Key` → **`statuses: [201, 201, 201, 201, 201], unique_ids: [11], dups: 4`** (`CLEANUP_M75: 1`).
  - **Production build (`tsc -b && vite build`):** Exit `0` (`83` modules, `378 ms`).
  - **Full frontend Vitest (unsandboxed):** **`38/38` files, `510/510` tests passed (`13.15s`)**.
  - **Real Chromium agent E2E suite (3 specs, live FastAPI + PostgreSQL 18 + live Gemini):** **`3/3` passed (`10.5s`)** — `agent-context` (`2.2s`), `agent-orchestrator` (`2.0s`), `agent-unified-learning` (`5.1s`); `CLEANUP_USERS: 3`.
- **Remaining honest limitations:**
  - Matrix multiplication solver is not implemented in `backend/app/stem/solvers.py`.
  - Exam grading-result verification is not established by `agent-unified-learning.spec.ts` alone.
  - Physical NVDA / JAWS / Windows speech / Braille hardware / blind-student usability testing and independent teacher review of the 4 review-gated chapters + `Electrochemistry` remain pending.

## Milestone 8 — Advanced Personalized AI Teacher

- `backend/app/ai/personalize.py`: Added evidence-based `UnderstandingProfile` & `build_understanding_profile()` reusing `compute_adaptive_summary()` directly (zero duplicate learning-memory storage):
  - Classifies `evidence_state` (`insufficient_evidence`, `unconfirmed_error`, `probable_misconception`, `demonstrated_difficulty`, `developing`, `demonstrated_mastery`) with explicit `confidence` (`none`/`low`/`medium`/`high`) and `misconception_category`.
  - Automatically selects a teaching strategy (`simple`, `detailed`, `example`, `exam`, `analogy`, `guided`, `alternative`) with an explainable `strategy_reason`.
  - Tracks real `baseline_percent`, `latest_percent`, and `improvement_delta` when comparable assessments exist.
  - Viewing a STEM solution alone never grants mastery or invents weakness; 1 ambiguous error stays `unconfirmed_error` (`low` confidence).
- `backend/app/routers/ai_teacher.py`:
  - Added student-isolated `GET /api/ai-teacher/profile/{topic_id}` (`404` on unapproved topics).
  - Wired `build_understanding_profile()` into `POST /api/ai-teacher/ask` for `explanation_mode="auto"` (manual strategy overrides remain fully respected) and added backward-compatible `strategy_reason` & `evidence_state` to `AskOut`.
- `backend/app/ai/tools.py`: Updated `_run_teacher_explain` to reuse `build_understanding_profile()` / `format_profile_for_prompt()` so both `/api/ai-teacher/ask` and the central agent share the exact same personalization engine.
- `backend/tests/test_milestone8_personalization.py`: Verified 4 distinct student profiles (`probable_misconception`→`alternative`, `insufficient_evidence`→`simple`, `unconfirmed_error`→`guided`, `demonstrated_mastery`+`+30%`→`exam`), unapproved topic `404`, `auto` personalization, and manual override winning.
- **Verification:**
  - **Deterministic / mocked backend regression** (`test_milestone8_personalization`, `test_unified_tools`, `test_agent_orchestrator`, `test_agent`, `test_stem`, `test_mock_exams`, `test_adaptive`, `test_personal_teacher`): **`43/43` passed (`1.716s`)**.
  - **Live Gemini (`gemini-3.5-flash-lite`) + PostgreSQL 18 two-student personalization proof** (same question `"Explain position and displacement"`, `explanation_mode="auto"`, Topic 1):
    - **Student A** (2 wrong practice attempts): `evidence_state='developing'`, `chosen_mode='detailed'`, `outcome='answered'` (`2045 ms`).
    - **Student B** (0 attempts): `evidence_state='insufficient_evidence'`, `chosen_mode='simple'`, `outcome='answered'` (`1603 ms`).
    - Temp users cleaned up (`CLEANUP_M8: 2`).

## Milestone 8.1 — Understanding Profile UI Integration

- `frontend/src/components/LearningProfilePanel.tsx`: Added accessible **"Your Learning Profile"** section (`role="region"`, `aria-labelledby="learning-profile-heading"`) fetching `GET /api/ai-teacher/profile/{topic_id}` for the currently authenticated student and approved topic:
  - Displays all 6 honest student-friendly states (`Insufficient evidence`, `Unconfirmed error`, `Probable misconception`, `Demonstrated difficulty`, `Developing`, `Demonstrated mastery`), evidence confidence, selected teaching strategy, and explainable `strategy_reason`.
  - Shows `Baseline score`, `Latest score`, and `Measured change` **only when non-null** (zero fabricated numbers).
  - Clears profile immediately on `(userId, topicId)` change and guards stale responses via `reqIdRef` so an old account/topic response can never overwrite newer state.
  - Announces refreshed profile updates via `useAnnounce()` after new quiz evaluations.
- `frontend/src/pages/AskTeacherPage.tsx`: Mounted `<LearningProfilePanel>` above the interactive teaching check and incremented `profileRefresh` after `evaluateQuizAnswer()` persists a new answer.
- `frontend/src/components/LearningProfilePanel.test.tsx`: Added 3 Vitest tests covering insufficient evidence (no fabricated scores), demonstrated mastery + `+30%` delta, stale-response rejection on account/topic switch, and error alert state.
- `frontend/e2e/learning-profile.spec.ts`: Live Chromium E2E verifying Student A (2 wrong practice answers → `Developing` + `detailed`), manual `analogy` override, sign-out → Student B (0 attempts → `Insufficient evidence` + `simple`, zero cross-student leakage).
- **Verification:**
  - Frontend production build (`tsc -b && vite build`): Exit `0` (`84` modules, `377 ms`).
  - Frontend Vitest: `LearningProfilePanel.test.tsx` **`3/3` passed (`193 ms`)** (earlier full suite `38/38` other files / `510/510` passed in the same run).
  - Live Chromium E2E (`e2e/learning-profile.spec.ts`, live FastAPI + PostgreSQL 18): **`1/1` passed (`4.9s`, total `5.9s`)**; `CLEANUP_USERS: 2`.

## Milestone 8.2 — Evidence-Based Misconception Detection & Diagnostic Teaching

- `backend/app/ai/personalize.py`: Added structured diagnostic taxonomy (`conceptual_misunderstanding`, `formula_selection_error`, `calculation_error`, `prerequisite_gap`, `procedural_error`, `isolated_error`, `unknown`), `DiagnosticStatus` lifecycle (`suspected`, `diagnostic_pending`, `confirmed`, `rejected`, `inconclusive`), `MisconceptionDiagnosis` schema, `diagnose_misconceptions()`, and `evaluate_diagnostic_outcome()` (zero duplicate storage, zero new migrations).
  - Viewing a STEM solution alone produces `[]` (no invented diagnosis).
  - One ambiguous error produces `isolated_error` / `inconclusive` / `low` confidence.
  - Repeated STEM errors without practice failure produce `calculation_error` (or `formula_selection_error` when `hints_used >= 2`).
  - Repeated practice + STEM errors produce `conceptual_misunderstanding` / `suspected` (never auto-confirmed!) / `alternative` strategy with traceable `evidence_refs`.
  - `evaluate_diagnostic_outcome()` conservatively moves `suspected → rejected` (on correct), `inconclusive` (on ambiguous), or `suspected → diagnostic_pending → confirmed` (only after repeated verified wrong diagnostic answers).
  - Attached `diagnoses` to `UnderstandingProfile` returned by `build_understanding_profile()`.
- `backend/app/routers/ai_teacher.py`: Added student-isolated `GET /api/ai-teacher/diagnose/{topic_id}` (`404` on unapproved topics).
- `backend/app/ai/tools.py`: Added controlled read-only `diagnose_misconception` tool to `TOOL_REGISTRY` reusing `diagnose_misconceptions()` directly.
- `backend/tests/test_misconception_diagnosis.py`: Verified lifecycle rules, viewed-only empty result, isolated vs calculation vs conceptual categories, traceable `evidence_refs`, unapproved-topic `404`, central agent tool execution, and student isolation.
- **Verification:**
  - **Deterministic / mocked backend regression** (`test_misconception_diagnosis`, `test_milestone8_personalization`, `test_unified_tools`, `test_agent_orchestrator`, `test_agent`, `test_stem`, `test_mock_exams`, `test_adaptive`, `test_personal_teacher`): **`45/45` passed (`1.481s`)**.

## Milestone 8.2.1 — Misconception Diagnosis UI & Student Interaction

- `frontend/src/components/LearningProfilePanel.tsx`: Extended **"Your Learning Profile"** with an accessible **`Diagnostic checks`** section showing student-friendly category titles (`Conceptual misunderstanding`, `Formula selection mistake`, `Calculation error`, `Missing prerequisite`, `Procedural mistake`, `Isolated error`, `Not enough evidence`), explicit status (`Suspected`, `Diagnostic pending`, `Confirmed`, `Rejected`, `Inconclusive`), confidence (`low`/`medium`/`high` — never color-only), supporting evidence refs, recommended corrective strategy, empty state (*"No suspected misconceptions yet…"*), and accessible **`Check my understanding`** / **`Use <strategy> explanation`** actions.
- `frontend/src/pages/AskTeacherPage.tsx`: Connected `onStartCheck={() => void startQuiz([])}` (launches approved interactive diagnostic quiz) and `onApplyStrategy` (switches explanation style with live announcement).
- `frontend/src/components/LearningProfilePanel.test.tsx`: Added test covering `conceptual_misunderstanding`/`suspected` card rendering, `Check my understanding` & `Use alternative explanation` callbacks, and empty no-diagnosis state.
- `frontend/e2e/learning-profile.spec.ts`: Extended live Chromium two-student E2E to assert Student B sees the empty no-diagnosis state alongside `Insufficient evidence` + `simple`.
- **Verification:**
  - Frontend production build (`tsc -b && vite build`): Exit `0` (`84` modules, `349 ms`).
  - Full frontend Vitest (unsandboxed): **`39/39` files, `514/514` tests passed** (`15.26s`).
  - Live Chromium E2E (`e2e/learning-profile.spec.ts`, live FastAPI + PostgreSQL 18): **`1/1` passed (`4.0s`, total `6.6s`)**; `CLEANUP_USERS: 2`.
- **Honest scope note:** Updated in **Milestone 8.2.2** below with additive `diagnostic_events` persistence.

## Milestone 8.2.2 — Persistent Diagnostic Learning Lifecycle

- `backend/app/models.py` + `backend/alembic/versions/d0e1f2a3b4c5_diagnostic_events.py`: Added additive `DiagnosticEvent` (`diagnostic_events`) table revising `c9d0e1f2a3b4` → **`d0e1f2a3b4c5` (head)** with `UniqueConstraint("user_id", "request_key", name="uq_diagnostic_event_user_key")`, preserving full student-isolated audit history (`event_kind`, `response`, `is_correct`, `previous_status`, `new_status`, `created_at`).
- `backend/app/ai/personalize.py`: Added `_overlay_persisted_events()` so `diagnose_misconceptions()` and `build_understanding_profile()` overlay the latest persisted `DiagnosticEvent` status (`suspected → diagnostic_pending → confirmed / rejected / inconclusive`) and append `diagnostic_events=<N>` to `evidence_refs`.
- `backend/app/routers/ai_teacher.py`: Added:
  - `GET /api/ai-teacher/diagnose/{topic_id}/history` (student-isolated, `404` on unapproved topics).
  - `POST /api/ai-teacher/diagnose/evaluate` (deterministic `grade()`, idempotent `Idempotency-Key` / `request_key` with `IntegrityError` recovery, `404` on unapproved/wrong-topic questions, `422` when key missing).
  - `POST /api/ai-teacher/diagnose/challenge` (`event_kind="challenge"`, `is_correct=None`, `new_status="inconclusive"`, preserves original evidence without erasing attempts).
- `frontend/src/components/LearningProfilePanel.tsx`: Added inline **`Disagree / challenge`** button and accessible form calling `POST /api/ai-teacher/diagnose/challenge` and refreshing via `localRefresh`.
- `backend/tests/test_diagnostic_lifecycle.py` (new): Verified `suspected → diagnostic_pending → confirmed`, duplicate `request_key` (`duplicate=True`), `correct → rejected`, student challenge (`inconclusive` + original evidence preserved), reload overlay on `/diagnose` and `/profile`, cross-student isolation, unapproved/wrong-topic `404`, and missing-key `422`.
- **Verification:**
  - Alembic PostgreSQL 18 migration: upgraded `c9d0e1f2a3b4 → d0e1f2a3b4c5 (head)` (single linear head).
  - Backend regression (`test_diagnostic_lifecycle`, `test_misconception_diagnosis`, `test_milestone8_personalization`, `test_unified_tools`, `test_agent_orchestrator`, `test_agent`, `test_stem`, `test_mock_exams`, `test_adaptive`, `test_personal_teacher`): **`49/49` passed (`1.783s`)**.
  - Frontend production build (`tsc -b && vite build`): Exit **`0`** (`84` modules, `456 ms`).
  - Full frontend Vitest: **`39/39` files, `514/514` tests passed (`13.23s`)**.
  - Live Chromium E2E (`e2e/learning-profile.spec.ts`, live FastAPI + PostgreSQL 18): **`1/1` passed (`2.9s`, total `3.7s`)**.

## Milestone 8.2.3 — Diagnostic Quiz-to-Persistence Integration

- `frontend/src/components/LearningProfilePanel.tsx`: Updated `onStartCheck` to pass the selected misconception `category` when clicking **Check my understanding**.
- `frontend/src/pages/AskTeacherPage.tsx`:
  - Added `quizDiagnosticCategory` tracking so **Check my understanding** launches a category-bound diagnostic check while ordinary **Quiz me interactively** / `start_quiz` voice commands continue calling `/api/ai-teacher/teach/evaluate` (never conflating ordinary practice with diagnostic evaluations).
  - Connected diagnostic submissions to `POST /api/ai-teacher/diagnose/evaluate` with stable `request_key` (preserved across retries of the same answer; reset on answer change or new question), deterministic evaluation feedback (`previous_status → new_status`), accessible live announcements, and `LearningProfilePanel` refresh.
  - Added student- and topic-scoped `sessionStorage` draft persistence (`saarthi:diag-draft:${user.id}:${topicId}`) so reloading during an unfinished diagnostic session restores the exact diagnostic question, category, and answer draft (cleared on submit, exit, `stop_quiz`, or student/topic mismatch).
- `frontend/src/components/LearningProfilePanel.test.tsx`: Updated callback assertion to verify `onStartCheck('conceptual_misunderstanding')`.
- `frontend/e2e/diagnostic-lifecycle.spec.ts` (new): Live Chromium E2E covering evidence-backed suspected misconception → **Check my understanding** → mid-session reload draft recovery → UI submission (`suspected → diagnostic_pending`) → reload verifies persisted status & `diagnostic_events=1` → `Use alternative explanation` → follow-up UI submission (`diagnostic_pending → confirmed`) → Student B isolation (`[]` history, `Insufficient evidence`, empty diagnosis state).
- **Verification:**
  - **Deterministic / mocked backend regression** (SQLite in-memory, `test_diagnostic_lifecycle` + 9 suites): **`49/49` passed (`1.815s`)**.
  - **Frontend production build (`tsc -b && vite build`):** Exit **`0`** (`84` modules, `409 ms`).
  - **Full frontend Vitest (mocked unit/component tests):** **`39/39` files, `514/514` tests passed (`15.64s`)**.
  - **Live Chromium E2E (live FastAPI + PostgreSQL 18):** **`2/2` passed (`7.7s`)** — `e2e/diagnostic-lifecycle.spec.ts` (`4.5s`) and `e2e/learning-profile.spec.ts` (`2.2s`).
  - **Direct PostgreSQL 18 audit proof:** `('m823.a.1798769561778@saarthi.app', 'conceptual_misunderstanding', 'suspected', 'diagnostic_pending', False)` followed by `('m823.a.1798769561778@saarthi.app', 'conceptual_misunderstanding', 'diagnostic_pending', 'confirmed', False)`.

## Milestone 8.3 — Adaptive Socratic Teaching & Guided Problem Solving

- `backend/app/ai/socratic.py` (new): Reusable Socratic teaching engine (zero new DB tables/migrations) featuring:
  - 8 explicit teaching stages (`assessing`, `questioning`, `hinting`, `guided_practice`, `corrective_explanation`, `independent_check`, `completed`, `paused`).
  - Controlled progressive hint ladder (`1` conceptual nudge, `2` relevant principle/formula, `3` guided first step, `4` partial worked reasoning, `5` explicit full explanation only when `reveal_full=True`), suppressing consecutive duplicate levels (`<4`) and never spoiling the final answer prematurely.
  - Subject-specific Socratic cues for `physics`, `mathematics`, `chemistry`, and `biology` (plus neutral `science` fallback).
  - Bounded adaptive difficulty (`1..3`) where heavy hint usage prevents auto-promotion to level 3 mastery.
  - Adaptive response selector covering independent correct, hint-assisted correct, isolated wrong, repeated wrong, ambiguous, simpler request, explicit answer request, and paused state.
- `backend/app/routers/ai_teacher.py`: Added `POST /api/ai-teacher/socratic/hint` (approved topic/question check, increments existing `TopicProgress.hints_used` without duplicating storage) and `POST /api/ai-teacher/socratic/next` (reuses `build_understanding_profile()` + `diagnose_misconceptions()`).
- `backend/app/ai/tools.py`: Added controlled allowlisted `socratic_hint` tool to `TOOL_REGISTRY` reusing `build_socratic_hint()`.
- `frontend/src/lib/voice/intents.ts`: Added natural Hinglish/Hindi hint phrases (`hint do`, `thoda aur clue`, `aur clue`, `next step samjhao`, `answer mat batao`, `clue`) routing to `quiz_hint`.
- `frontend/src/pages/AskTeacherPage.tsx`: Added progressive **`Get progressive hint`** (`Next hint (Level N)`) and explicit **`Show full explanation`** controls inside `Interactive teaching check`, with stage/level live announcements and non-spoiler labelling.
- `backend/tests/test_socratic_teaching.py` (new): Verified hint ladder non-repeat & non-spoiler guarantees, explicit reveal, subject-specific cues, adaptive difficulty & response matrix, `404` content guards, `TopicProgress.hints_used` tracking, and central agent `socratic_hint` tool execution.
- **Verification:**
  - Backend regression (`test_socratic_teaching` + 10 suites, SQLite in-memory): **`53/53` passed** (`test_socratic_teaching`: `4/4` in `0.195s`; prior 10 suites: `49/49`).
  - Frontend production build (`tsc -b && vite build`): Exit **`0`** (`84` modules, `2.36s`).
  - Full frontend Vitest: **`39/39` files, `514/514` tests passed (`48.78s`)**, including all `212/212` voice intent tests.

## Milestone 8.3.1 — Live Adaptive Socratic Teaching E2E

- **Real integration fix found & applied:** In `frontend/src/pages/AskTeacherPage.tsx`, `quiz_hint` voice command previously bypassed the progressive hint ladder by jumping straight to the Gemini form. Updated `quiz_hint` to invoke `requestSocraticHint(false)` when a quiz question is active (capping cleanly at level 4 with an explicit message) and cleared `socraticHint` on `stop_quiz` and `Exit interactive quiz`.
- `frontend/e2e/socratic-teaching.spec.ts` (new): Live Chromium E2E covering:
  - Student A (2 wrong practice answers on approved Physics Topic 1) vs Student B (0 evidence) receive distinct Socratic recommendations (`corrective_explanation`/`alternative` vs `assessing`/`simple`).
  - Real UI progression through **Hint 1 → Hint 2 → Hint 3 → Hint 4** with `(final answer withheld)`, zero duplicate consecutive hints, and button disabling at `All hints shown`.
  - Real UI answer submission with deterministic grading (`Correct` / `Incorrect — Next step:`).
  - Explicit **`Show full explanation`** reveal (`Full grounded explanation`).
  - Hint-assisted correct answer stays at `independent_check` (`difficulty <= 2`, never auto-promoted to mastery).
- **Verification (distinguished by test layer):**
  - **Deterministic logic / SQLite backend tests:** **`53/53` passed** (prior 8.3 run).
  - **Frontend production build (`tsc -b && vite build`):** Exit **`0`** (`84` modules, `373 ms`).
  - **Live Chromium E2E (live FastAPI + PostgreSQL 18):** **`3/3` passed (`11.5s`)** — `e2e/socratic-teaching.spec.ts` (`3.1s`), `e2e/diagnostic-lifecycle.spec.ts` (`4.6s`), `e2e/learning-profile.spec.ts` (`2.3s`).
  - **Direct PostgreSQL 18 audit proof:** `PG_SOCRATIC_HINTS: [('m831.a.1798770022208@saarthi.app', 4)]` (explicit reveal did not increment `hints_used`); `PG_SOCRATIC_PRACTICE: [('m831.a.1798770022208@saarthi.app', 3)]`; `CLEANED_USERS: 6`.
- **Honest scope note:** Updated in **Milestone 8.3.2** below with additive `socratic_sessions` persistence and `HintEvent` idempotency.

## Milestone 8.3.2 — Persistent Socratic Session Continuity

- `backend/app/models.py` + `backend/alembic/versions/e1f2a3b4c5d6_socratic_sessions.py`: Added additive `SocraticSession` (`socratic_sessions`, revising `d0e1f2a3b4c5 → e1f2a3b4c5d6 (head)`) keyed by `UniqueConstraint("user_id", "topic_id", name="uq_socratic_session_user_topic")` — keeping per-`(student, topic)` state completely isolated from `AgentContext` multi-step workflows while reusing `HintEvent`, `TopicProgress`, `PracticeAnswer`, and `DiagnosticEvent` as the authoritative evidence ledgers.
- `backend/app/routers/ai_teacher.py`:
  - Added `GET /api/ai-teacher/socratic/session/{topic_id}`, `PUT /api/ai-teacher/socratic/session/{topic_id}` (refuses client-forged `completed` via `Literal["active","paused","cancelled"]`), and `DELETE /api/ai-teacher/socratic/session/{topic_id}` (marks `cancelled`).
  - Upgraded `POST /api/ai-teacher/socratic/hint` with optional `request_key` / `Idempotency-Key` backed by existing **`HintEvent`** (`uq_hint_event_user_topic_key`) so duplicate/retried requests return the previously delivered hint without incrementing `TopicProgress.hints_used`, and persisted delivered hints onto `SocraticSession.delivered_hints`.
  - Upgraded `POST /api/ai-teacher/teach/evaluate` and `POST /api/ai-teacher/diagnose/evaluate` to mark active `SocraticSession` rows `completed` (clearing `answer_draft`).
- `frontend/src/pages/AskTeacherPage.tsx`: Restores active/paused `SocraticSession` on mount (exact question, hint level/text, draft, diagnostic category, seen IDs — never incrementing `hints_used` or auto-submitting), persists drafts via debounced `PUT`, sends stable `request_key` per hint level, displays a completion notice for finished sessions, and cancels via `DELETE` on exit.
- `backend/tests/test_socratic_session.py` (new): Verified hint idempotency, draft/diagnostic recovery without re-counting, rejecting client-forged `completed` (`422`), backend evaluation completion, duplicate answer suppression, topic isolation, wrong-topic/unapproved `404`, student isolation, and cancellation.
- `frontend/e2e/socratic-continuity.spec.ts` (new): Live Chromium E2E verifying login → start → Hint 1 & 2 → answer draft → reload restores exact question/Hint 2/draft → Hint 3 (no repeat) → submit → reload shows completed state.
- **Verification:**
  - Alembic PostgreSQL 18 migration: upgraded `d0e1f2a3b4c5 → e1f2a3b4c5d6 (head)` (single linear head).
  - Backend regression (12 suites, SQLite in-memory): **`55/55` passed (`2.039s`)**.
  - Frontend production build (`tsc -b && vite build`): Exit **`0`** (`84` modules, `416 ms`).
  - Full frontend Vitest: **`39/39` files, `514/514` tests passed (`12.17s`)**.
  - Live Chromium E2E (live FastAPI + PostgreSQL 18): **`4/4` passed (`13.9s`)** — `e2e/socratic-continuity.spec.ts` (`3.1s`), `e2e/socratic-teaching.spec.ts` (`3.0s`), `e2e/diagnostic-lifecycle.spec.ts` (`4.3s`), `e2e/learning-profile.spec.ts` (`2.4s`).
  - **Direct PostgreSQL 18 audit proof:** `PG_SOC_SESSION: ('m832.a.1798770544274@saarthi.app', 'completed', 3)`, `PG_SOC_HINTS_USED: 3`, `PG_SOC_HINT_EVENTS: 3`, `PG_SOC_PRACTICE: 1`, `CLEANED_USERS: 7`.

## Milestone 8.4 — Measurable Learning Improvement

- **Zero new migrations / zero duplicate evidence tables:** Reuses existing `PracticeAnswer`, `HintEvent`, `TopicProgress`, `AIQueryLog`, and `DiagnosticEvent` tables (Alembic remains single linear head `e1f2a3b4c5d6`).
- `backend/app/ai/improvement.py` (new): Evidence-based `compute_topic_improvement()` and `compute_improvement_summary()` analyzer:
  - Enforces minimum **3 distinct questions** in baseline AND **3 fresh non-overlapping distinct questions** in follow-up before showing a directional comparison (`insufficient_evidence` with `delta_percent=None` otherwise — zero fabricated scores!).
  - Distinguishes all 5 classifications: `insufficient_evidence`, `early_positive_signal`, `improvement_observed`, `no_measurable_improvement`, and `performance_declined`.
  - Tracks real interventions (`hints_used`, `hint_events`, `ai_explanations`, `diagnostic_events`, `has_hint_assistance`) and misconception state counts.
  - Explicitly refuses to label hint-assisted or small-sample gains as proof of independent mastery or causal teaching effectiveness (`independent_mastery_proven=False`).
- `backend/app/routers/ai_teacher.py`: Added authenticated student-isolated `GET /api/ai-teacher/improvement/summary` and `GET /api/ai-teacher/improvement/{topic_id}` (`404` on unapproved topics).
- `backend/app/ai/tools.py`: Added controlled read-only `learning_improvement` tool to `TOOL_REGISTRY` reusing `compute_topic_improvement()`.
- `frontend/src/components/LearningProfilePanel.tsx`: Added accessible **`Learning improvement evidence`** subsection displaying status, confidence, baseline/follow-up/delta (only when sample criteria are met), intervention counts, and explicit non-causal/hint caveats.
- `backend/tests/test_learning_improvement.py` (new): Verified all 5 classifications, non-overlapping follow-up enforcement, hint-assistance caveat, intervention counts, student isolation, unapproved topic `404`, and `learning_improvement` agent tool.
- `frontend/src/components/LearningProfilePanel.test.tsx`: Updated mock routing and added test verifying `improvement_observed` comparison + hint caveat.
- **Verification:**
  - Alembic PostgreSQL 18 head: `e1f2a3b4c5d6 (head)` (single linear head, unchanged).
  - Backend regression (13 suites, SQLite in-memory): **`57/57` passed (`2.140s`)**.
  - Frontend production build (`tsc -b && vite build`): Exit **`0`** (`84` modules, `403 ms`).
  - Frontend Vitest: **`39/39` files, `515/515` tests passed** (`LearningProfilePanel.test.tsx`: `5/5` in `1.49s`; other `38/38` files / `510/510` passed in the same run).

## Milestone 8.4.1 — Assessment Evidence Integration

- `backend/app/ai/improvement.py`: Extended `compute_topic_improvement()` & `compute_improvement_summary()` to consume persisted item-level results from `AssessmentAttempt.answers` alongside `PracticeAnswer` (zero new migrations, zero duplicate tables):
  - Strictly filters to approved `Question` IDs belonging to `topic_id`.
  - Rejects aggregate-only `AssessmentAttempt` rows (empty `answers` or missing boolean `is_correct` are never inferred from `score`/`total`).
  - Deduplicates distinct `question_id`s across both sources and enforces strictly non-overlapping baseline vs follow-up.
  - Added machine-readable `reason_code` (`insufficient_baseline` | `insufficient_followup` | `mixed_evidence_sources` | `comparable_items`), `difficulty_comparability="not_tracked"` (honest: `Question` has no difficulty column), and per-phase `sources` (`["practice"]` / `["assessment"]`).
  - Keeps `confidence="low"` when sources differ (`mixed_evidence_sources`) or hints were used, and always keeps `independent_mastery_proven=False`.
- `frontend/src/components/LearningProfilePanel.tsx`: Displays per-phase evidence sources (`practice` / `assessment`) alongside sample size and accuracy.
- `backend/tests/test_learning_improvement.py`: Added `test_assessment_item_evidence_and_aggregate_only_rejection` verifying aggregate-only rejection, unapproved/overlap exclusion, `mixed_evidence_sources`, `confidence="low"`, and `difficulty_comparability="not_tracked"`.
- **Verification:**
  - Backend regression (13 suites, SQLite in-memory): **`58/58` passed (`2.169s`)**.
  - Frontend production build (`tsc -b && vite build`): Exit **`0`** (`84` modules, `407 ms`).
  - Frontend Vitest (`LearningProfilePanel.test.tsx`): **`5/5` passed (`1.54s`)**.
  - **Live PostgreSQL 18 + FastAPI proof (Topic 1):**
    - Baseline: `3` approved `practice` questions (`0/3 = 0.0%`, `sources: ["practice"]`).
    - Intervention: `1` idempotent Socratic hint (`hints_used: 1`, `hint_events: 1`).
    - Follow-up: `5` approved `assessment` questions via `POST /api/topics/1/assessment` (`2/5 = 40.0%`, `sources: ["assessment"]`).
    - API payload: `status="improvement_observed"`, `delta_percent=40.0`, `reason_code="mixed_evidence_sources"`, `confidence="low"`, `difficulty_comparability="not_tracked"`, `independent_mastery_proven=False`; `CLEANED_M841: 1`.

## Milestone 8.4.2 — Strict Learning Comparison Integrity

- **Correction applied:** In `backend/app/ai/improvement.py`, whenever `baseline.sources != followup.sources` (`mixed_evidence_sources`), the API **no longer computes a directional `delta_percent`**. It returns `status="insufficient_evidence"`, `confidence="none"`, `reason_code="mixed_evidence_sources"`, `delta_percent=None`, `difficulty_comparability="not_tracked"`, and `independent_mastery_proven=False`, while **preserving both phases' raw sample sizes, counts, accuracy, and sources** for transparency. Same-source comparisons remain capped at `confidence="low"` while question difficulty metadata is not tracked.
- `frontend/src/components/LearningProfilePanel.tsx`: Shows raw baseline/follow-up sample sizes, accuracy, and sources whenever `sample_size > 0`, displaying **`— (not comparable)`** when `delta_percent === null`.
- `backend/tests/test_learning_improvement.py`: Updated `test_assessment_item_evidence_and_aggregate_only_rejection` to assert `status="insufficient_evidence"`, `confidence="none"`, `delta_percent=None`, and preserved raw accuracies (`0.0%` vs `100.0%`).
- **Verification:**
  - Backend regression (13 suites, SQLite in-memory): **`58/58` passed (`5.714s`)**.
  - Frontend production build (`tsc -b && vite build`): Exit **`0`** (`84` modules, `468 ms`).
  - Full frontend Vitest: **`39/39` files, `515/515` tests passed (`18.33s`)**.
  - **Live PostgreSQL 18 + FastAPI proof (Topic 1):** `status="insufficient_evidence"`, `confidence="none"`, `reason_code="mixed_evidence_sources"`, `difficulty_comparability="not_tracked"`, `baseline=0.0% (0/3 practice)`, `followup=40.0% (2/5 assessment)`, **`delta_percent=null`**, `independent_mastery_proven=False`; `CLEANED_M842: 1`.

## Milestone 8.4.3 — Difficulty-aware Learning Comparison

- `backend/app/models.py` + `backend/alembic/versions/f2a3b4c5d6e7_question_difficulty.py`: Added nullable `Question.difficulty` (`"easy" | "medium" | "hard" | NULL`, revising `e1f2a3b4c5d6 → f2a3b4c5d6e7 (head)`). **Zero existing questions were auto-classified** — PostgreSQL 18 confirms `PG_APPROVED_Q_TOTAL: 88 CLASSIFIED: 0`.
- `backend/app/ai/improvement.py`: Enforced strict 4-gate comparison eligibility for **both** mixed-source and same-source comparisons:
  1. `>= 3` distinct approved questions in baseline and `>= 3` fresh non-overlapping approved questions in follow-up (`insufficient_baseline` / `insufficient_followup`).
  2. Matching evidence sources (`mixed_evidence_sources`).
  3. Reviewed `difficulty` present on every item in both phases (`difficulty_unclassified`, `difficulty_comparability="not_tracked"`).
  4. Comparable mean difficulty distribution (`abs(mean_b - mean_f) <= 0.5`; otherwise `difficulty_mismatch`, `difficulty_comparability="not_comparable"`).
  - Returns `status="insufficient_evidence"`, `confidence="none"`, `delta_percent=None` when any gate fails, while preserving raw `baseline`/`followup` sample sizes, accuracy, sources, and `difficulty_counts`. Always keeps `independent_mastery_proven=False`.
- `backend/tests/test_learning_improvement.py`: Added `test_unclassified_and_mismatched_difficulty_block_delta` verifying unclassified same-source (`difficulty_unclassified`), easy-vs-hard (`difficulty_mismatch`), and comparable medium-vs-medium (`comparable_items`, `difficulty_comparability="comparable"`).
- **Verification:**
  - Alembic PostgreSQL 18 migration: upgraded `e1f2a3b4c5d6 → f2a3b4c5d6e7 (head)` (single linear head).
  - Backend regression (13 suites, SQLite in-memory): **`59/59` passed (`2.841s`)**.
  - Frontend production build (`tsc -b && vite build`): Exit **`0`** (`84` modules, `537 ms`).
  - Live PostgreSQL 18 audit: `PG_APPROVED_Q_TOTAL: 88 CLASSIFIED: 0`.
- **Content-review requirements (all 11 approved topics):**
  - Each approved topic currently has `3` approved `practice` + `5` approved `assessment` questions (`88` total, all `difficulty=NULL`).
  - For valid same-source directional comparisons, reviewers must: (a) classify `difficulty` (`easy`/`medium`/`hard`) on existing questions, and (b) author/approve **`+3` practice questions per topic** (for `practice` vs `practice`) and/or **`+1` assessment question per topic** (for `assessment` vs `assessment`).

## Milestone 8.4.4 — Difficulty Distribution Integrity

- `backend/app/ai/improvement.py`: Replaced mean-only difficulty gap check with normalized **Total Variation Distance (TVD)**: `0.5 * sum(|p_b(d) - p_f(d)|) <= 0.20` across `("easy", "medium", "hard")`.
  - Rejects same-mean, different-shape distributions (e.g., `3M` vs `1E+1M+1H`, mean `2.0` vs `2.0`, **`TVD = 0.667`** → `insufficient_evidence`, `reason_code="difficulty_mismatch"`, `difficulty_comparability="not_comparable"`, `delta_percent=None`).
  - Rejects easy-heavy vs medium-heavy (`2E+1M` vs `1E+2M`, `TVD = 0.333`) and medium-heavy vs hard-heavy (`2M+1H` vs `1M+2H`, `TVD = 0.333`).
  - Accepts identical normalized proportions across different sample sizes (`1E+1M+1H` vs `2E+2M+2H`, **`TVD = 0.0`** → `comparable`).
  - Always preserves raw `baseline`/`followup` counts, accuracy, sources, and `difficulty_counts`, and always keeps `independent_mastery_proven=False`.
- `backend/tests/test_learning_improvement.py`: Extended `test_unclassified_and_mismatched_difficulty_block_delta` with same-mean (`TVD=0.667`), easy-vs-medium (`TVD=0.333`), medium-vs-hard (`TVD=0.333`), and proportional different-sample-size (`3` vs `6`, `TVD=0.0`) assertions.
- **Verification:**
  - Alembic PostgreSQL 18 head: `f2a3b4c5d6e7 (head)` (single linear head).
  - Existing approved questions audit: `PG_APPROVED_Q_TOTAL: 88 CLASSIFIED: 0` (preserved unchanged).
  - Backend regression (13 suites, SQLite in-memory): **`59/59` passed (`6.384s`)**.
  - Frontend production build (`tsc -b && vite build`): Exit **`0`** (`84` modules, `448 ms`).
  - Full frontend Vitest: **`39/39` files, `515/515` tests passed (`19.04s`)**.

## Milestone 9.0 — Curriculum Readiness & Content Quality Foundation

- **Zero new migrations / zero fabricated approvals:** Reuses `Subject`, `Chapter`, `Topic`, `TopicContent`, `Question`, and `ContentReview` (Alembic head remains `f2a3b4c5d6e7`).
- `backend/app/curriculum_readiness.py` (new): Evidence-based `build_curriculum_readiness()` and `evaluate_chapter()` evaluator deriving all 6 chapter statuses strictly from persisted DB records: `not_started`, `draft`, `review_required`, `content_partially_complete`, `approved`, and `showcase_ready`.
  - Evaluates learning objectives, summary, definitions/key terms, worked examples, sources, approved/review question counts, reviewed `difficulty` counts, independent teacher approvals, and `comparable_improvement_ready` (`>=6` same-source approved questions with reviewed difficulty per topic).
  - Never promotes `review_required` chapters to `approved` or `showcase_ready`.
- `backend/app/routers/curriculum.py`: Added authenticated read-only `GET /api/curriculum/readiness` and `GET /api/curriculum/readiness/{chapter_id}` (`404` on missing chapter).
- `backend/tests/test_curriculum_readiness.py` (new): Verified all 6 derived statuses, review-only non-promotion, difficulty gating for `showcase_ready`, duplicate detection, and `404` handling.
- **Live PostgreSQL 18 curriculum audit:**
  - `TOTAL_CHAPTERS: 105` · `TOTAL_TOPICS: 19` · `DUPLICATES: []` · `STATUS_COUNTS: {'not_started': 97, 'approved': 4, 'review_required': 4}`.
  - 8-cell Subject × Class showcase matrix (actual persisted chapters):
    - Physics XI: `2: Motion in a Straight Line` (`approved`)
    - Physics XII: `17: Current Electricity` (`review_required`)
    - Chemistry XI: `32: Chemical Bonding and Molecular Structure` (`review_required`)
    - Chemistry XII: `40: Chemical Kinetics` (`approved`)
    - Mathematics XI: `56: Straight Lines` (`review_required`)
    - Mathematics XII: `66: Applications of Derivatives` (`approved`)
    - Biology XI: `81: Cell: The Unit of Life` (`review_required`)
    - Biology XII: `103: Organisms and Populations` (`approved`)
- **Verification:**
  - Backend regression (14 suites, SQLite in-memory): **`60/60` passed (`2.293s`)**.

## Milestone 9.0.1 — Curriculum Readiness Dashboard & Reviewer Workflow

- `backend/app/routers/review.py`: Added reviewer-only `PATCH /api/review/questions/{question_id}/difficulty` (`require_reviewer` — students receive HTTP `403`). Updates `Question.difficulty` (`easy`/`medium`/`hard`), preserves original content & approval status, and writes an auditable `ContentReview` row (`checks=["difficulty"]`, server-assigned `reviewer_type`, `reviewer_id`, `reviewer_name`). None of the existing 88 approved questions were auto-classified.
- `backend/app/ai/tools.py`: Added controlled read-only `curriculum_readiness` tool to `TOOL_REGISTRY` reusing `build_curriculum_readiness()` (never exposes review-only lesson text as approved).
- `frontend/src/pages/ReadinessPage.tsx` (new) + `frontend/src/App.tsx` (`/readiness`): Accessible Curriculum Readiness Dashboard displaying summary counts (`105` total, `4` approved, `4` review required, `97` not started), the **8-cell Class × Subject showcase tracker** with explicit blockers, filterable 105-chapter table (Class, Subject, Status), keyboard-accessible links only for approved chapters, and zero fabricated readiness percentages.
- `backend/tests/test_reviewer_difficulty.py` (new): Verified student `403`, reviewer classification + `ContentReview` audit row + preserved `Question.status`, `404`/`422` guards, and `curriculum_readiness` agent tool.
- **Verification:**
  - Backend regression (15 suites, SQLite in-memory): **`62/62` passed (`9.031s`)**.
  - Full frontend Vitest: **`39/39` files, `515/515` tests passed (`14.65s`)**.
  - Frontend production build (`tsc -b && vite build`): Exit **`0`** (`85` modules).

## Milestone 9.0.2 — Live Curriculum & Reviewer Verification

- `frontend/e2e/readiness.spec.ts` (new): Live Chromium E2E verifying `/readiness` renders all `105` chapters, 8-cell showcase tracker, approved link gating (`Motion in a Straight Line` → `/chapters/2`; `Current Electricity` is plain text, zero link), Class XII + Physics filter (`14` chapters), and reload recovery.
- **Live FastAPI + PostgreSQL 18 evidence:**
  - `GET /api/curriculum/readiness`: `200`, `total=105`, `topics=19`, `dups=[]`, `counts={'not_started': 97, 'approved': 4, 'review_required': 4}`, `cells=8`.
  - `ch=17` (`Current Electricity`): `status='review_required'`, `approved_topics=0` (never exposed as approved).
  - Central agent tool `curriculum_readiness`: `201/200`, `status='completed'`, `total=105`, `route='/readiness'`.
  - Reviewer difficulty auth matrix (`PATCH /api/review/questions/1/difficulty`): unauth **`401`**, student **`403`**, invalid **`422`**, missing **`404`**, reviewer **`200`**.
  - PostgreSQL audit proof: `q.difficulty='medium'`, `PROMPT_SAME: True`, `ANS_SAME: True`, `STATUS_SAME: True`, `ContentReview(reviewer='M902 Reviewer', checks=['difficulty'], notes='M902 live verification')`.
  - Restored cleanly: `RESTORED_Q1_DIFF: None`, `TOTAL_CLASSIFIED_NOW: 0`, all `m902.*` temp users removed.
- **Live Chromium E2E:** `e2e/readiness.spec.ts`: **`1/1` passed (`1.7s`, total `2.5s`)**.

## Milestone 9.1 — Eight Showcase Chapters Content Signal Fix & Honest Audit

- **Defect fixed in `backend/app/curriculum_readiness.py`:** `_inspect_body_signals()` previously inspected only nested `section["blocks"]`, missing SAARTHI's actual flat typed block format (`body["sections"]` items containing `type: "definition" | "worked_example" | "equation" | "graph" | "note" | "key_points"`). Now detects both flat and nested blocks.
- **Re-verified live PostgreSQL 18 quality signals across all 8 showcase chapters:**
  - **4 approved chapters** (`ch=2` Motion in a Straight Line, `ch=40` Chemical Kinetics, `ch=66` Applications of Derivatives, `ch=103` Organisms and Populations): ALL 4 have `obj=True, sum=True, def=True, ex=True, src=True`! Their **sole remaining blocker** for `showcase_ready` is `diff=0` and needing `>=6` same-source approved questions with reviewed `difficulty` per topic.
  - **4 `review_required` chapters** (preserved, NOT auto-promoted):
    - `ch=17` Current Electricity (Physics XII): `obj=True, sum=True, def=True, ex=True, src=True`.
    - `ch=32` Chemical Bonding and Molecular Structure (Chemistry XI): `obj=True, sum=True, def=True, ex=True, src=True`.
    - `ch=56` Straight Lines (Math XI): `obj=True, sum=True, def=False, ex=True, src=True` (**real content gap: missing `definition` block**).
    - `ch=81` Cell: The Unit of Life (Biology XI): `obj=True, sum=True, def=True, ex=False, src=True` (**real content gap: missing `worked_example` block**).
- **Verification:** `test_curriculum_readiness`, `test_reviewer_difficulty`, `test_learning_improvement`: **`7/7` passed (`0.498s`)**.
- **Phase 1 draft content authored (`backend/app/content/draft_showcase_blocks.py`, new, idempotent):**
  - `ch=56` Straight Lines (`topic=12`, `slope-and-inclination`): inserted **`v=2` (`draft`)** with accessible `definition` blocks (*Inclination of a line*, *Slope (gradient) of a line*), preserving `v=1` (`review`).
  - `ch=81` Cell: The Unit of Life (`topic=16`, `cell-theory-and-cell-types`): inserted **`v=2` (`draft`)** with an accessible `worked_example` block (*Classifying an unknown cell from observed features*), preserving `v=1` (`review`).
  - Live PostgreSQL 18 proof: `TOPIC_12_VERSIONS: [(1, 'review'), (2, 'draft')]`, `TOPIC_16_VERSIONS: [(1, 'review'), (2, 'draft')]`; second run returned `already_present` for both; both chapters remain `review_required` (`approved_topics=0`).

## Milestone 9.1.1 — Assessment Question Bank Expansion

- `backend/app/content/draft_assessment_expansion.py` (new, idempotent): Authored **`+1` draft `assessment` question per approved topic** (`11` total across all `11` approved topics; `order=6`, unique `slug`, accessible plain-language wording, deterministic MCQ/numeric grading config, thorough explanation, honest `source_note`).
  - Every new question starts as **`ContentStatus.draft`** (never auto-approved) with **`difficulty=None`** (never auto-classified).
  - Existing `88` approved questions (`3` practice + `5` assessment per topic) remain completely untouched.
- `backend/tests/test_assessment_expansion.py` (new): Verified idempotent insertion (`11` inserted / `11` skipped on rerun), `status=draft`, `difficulty=None`, strict exclusion from student-facing `approved_questions()`, and deterministic `grade()` accuracy for all `11` questions.
- **Live PostgreSQL 18 verification:**
  - Run 1: `{'inserted': 11, 'skipped': 0, 'missing': 0}` · Run 2: `{'inserted': 0, 'skipped': 11, 'missing': 0}`.
  - `APPROVED_ASSESSMENT_PER_TOPIC: [5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5]`
  - `DRAFT_ASSESSMENT_PER_TOPIC: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]`
  - `TOTAL_DIFFICULTY_CLASSIFIED: 0`

## Milestone 9.2 — Eight-Chapter Real Learning Product Development

- `backend/app/content/draft_practice_expansion.py` (new, idempotent): Authored **`+3` draft `practice` questions per approved topic** (`33` total across all `11` approved topics; `order=4,5,6`, `status=ContentStatus.draft`, `difficulty=None`, accessible plain-language wording, deterministic MCQ/numeric grading config, honest `source_note`).
  - Brings all `11` approved topics to **`3 approved + 3 draft = 6 practice`** AND **`5 approved + 1 draft = 6 assessment`** items ready for independent teacher approval and difficulty classification (zero auto-approval, zero auto-classification).
- `backend/tests/test_practice_expansion.py` (new): Verified idempotent insertion (`33` inserted / `33` skipped on rerun), `status=draft`, `difficulty=None`, strict exclusion from student-facing `approved_questions()`, and deterministic `grade()` accuracy for all `33` questions.
- `frontend/e2e/eight-chapters.spec.ts` (new): Live Chromium E2E verifying all `4` approved showcase chapters (`ch=2, 40, 66, 103`) open end-to-end with zero draft leakage (`3` approved practice, `5` approved assessment), all `4` `review_required` chapters (`t=6, 8, 12, 16`) return `404` for student practice/assessment APIs, and `/readiness` accurately reports `105` chapters & 8-cell showcase tracker.
- **Verification:**
  - Live PostgreSQL 18 proof: Run 1 `{'inserted': 33, 'skipped': 0, 'missing': 0}` · Run 2 `{'inserted': 0, 'skipped': 33, 'missing': 0}` · `P_APPROVED: [3]*11, P_DRAFT: [3]*11` · `A_APPROVED: [5]*11, A_DRAFT: [1]*11` · `TOTAL_CLASSIFIED_DIFFICULTY: 0`.
  - Backend regression (17 suites, SQLite in-memory): **`64/64` passed (`2.851s`)**.
  - Frontend production build (`tsc -b && vite build`): Exit **`0`** (`85` modules, `441 ms`).
  - Full frontend Vitest: **`39/39` files, `515/515` tests passed (`15.58s`)**.
  - Live Chromium E2E (live FastAPI + PostgreSQL 18): **`2/2` passed (`9.1s`)** — `e2e/eight-chapters.spec.ts` (`4.3s`), `e2e/readiness.spec.ts` (`2.2s`); `CLEANED_M92: 2`.

## Milestone 9.3 — Academic Review Workbench Enhancement

- **Live PostgreSQL 18 baseline verified:**
  - `TOPIC_CONTENTS`: `draft=2, review=9, approved=11`.
  - `QUESTIONS`: `draft=44, review=32, approved=88` (`QUESTIONS_CLASSIFIED_DIFF=0`, `CONTENT_REVIEWS_TOTAL=0`).
- `backend/app/routers/review.py`: Added `difficulty: str | None = None` to `ReviewQuestionOut` so reviewers immediately see current difficulty classification (`Unclassified` / `easy` / `medium` / `hard`).
- `frontend/src/pages/ReviewPage.tsx`: Added inline accessible **Difficulty classification** control (`<select>` + **`Save difficulty`** button + live status announcement) on every question card in `ReviewTopicPage`, wired to `PATCH /api/review/questions/{id}/difficulty` and instantly refreshing both question state and `ContentReview` audit history.
- **Verification:**
  - Backend regression (17 suites, SQLite in-memory): **`64/64` passed (`2.922s`)**.
  - Frontend production build (`tsc -b && vite build`): Exit **`0`** (`85` modules, `504 ms`).
  - Full frontend Vitest: **`39/39` files, `515/515` tests passed (`12.96s`)**.
  - **`git diff --check`:** Clean.

## Milestone 9.3 (Part 2) — Integrated Review Queue Filters & Live Workbench E2E

- `frontend/src/pages/ReviewPage.tsx`: Added live filter controls:
  - `ReviewListPage`: `Lesson status` filter (`All` / `Draft` / `Review` / `Approved`) with live counts.
  - `ReviewTopicPage`: `Question status` (`All` / `Draft` / `Review` / `Approved`), `Question type` (`All` / `Practice` / `Assessment`), and `Difficulty filter` (`All` / `Unclassified` / `Easy` / `Medium` / `Hard`).
- `frontend/e2e/review-workbench.spec.ts` (new): Live Chromium E2E covering reviewer login → `/review` status filter → `/review/1` filters → inline `Medium` difficulty classification → reload verifies persisted difficulty & `ContentReview` audit record → `Draft` filter visibility → zero draft leakage on student `/api/topics/1/practice` (`3` approved).
- **Verification:**
  - Frontend production build (`tsc -b && vite build`): Exit **`0`** (`85` modules, `449 ms`).
  - Full frontend Vitest: **`39/39` files, `515/515` tests passed (`13.01s`)**.
  - Live Chromium E2E (`e2e/review-workbench.spec.ts`, live FastAPI + PostgreSQL 18): **`1/1` passed (`2.4s`, total `3.4s`)**.
  - PostgreSQL audit & clean restore: `PG_BEFORE_RESTORE_Q1_DIFF: medium PG_REVIEWS_COUNT: 1` → `RESTORED_Q1_DIFF: None REVIEWS_LEFT: 0 CLEANED_USERS: 1`.

## Pre-Review Release Hardening (Current Uncommitted)

- **Reviewer authorization hardening** (`backend/app/config.py`, `backend/app/routers/review.py`, `frontend/src/pages/ReviewPage.tsx`):
  - Added operator-controlled `SAARTHI_INDEPENDENT_REVIEWER_SUBJECTS` (`email:subject1|subject2`). Independent teacher approvals, status withdrawals, and difficulty classifications now require explicit subject-scope authorization (HTTP `403` for build-team, missing-scope, or cross-subject reviewers).
  - Enforced backend required academic checklists (`REQUIRED_LESSON_APPROVAL_CHECKS` / `REQUIRED_QUESTION_APPROVAL_CHECKS`) on independent approvals (HTTP `422` if incomplete).
  - Added `expected_version` optimistic-locking checks rejecting stale lesson/question versions with HTTP `409` for both `/api/review/records` and `/api/review/questions/{id}/difficulty`.
  - `ReviewPage.tsx` no longer defaults verdict to `Approved`; explicit verdict selection is required, and subject authorization scope is displayed.
- **GitHub Actions CI** (`.github/workflows/verification.yml`):
  - Added push verification on `integration/**` (keeping PR checks against `main`).
  - Aligned CI runtime to `postgres:18` and Python `3.13` to match the verified target environment.
  - Remote CI run verification pending commit/push approval.
- **Deterministic matrix multiplication solver** (`backend/app/stem/solvers.py`, `backend/app/routers/stem.py`, `backend/app/routers/agent.py`, `frontend/src/pages/StemLabPage.tsx`):
  - Added `solve_matrix_multiply()` with rectangular/finite/dimension validation (max `10×10`), zero-`eval` arithmetic, dot-product step-by-step derivation, and screen-reader `spoken_summary`.
  - Integrated into `/api/stem/solve` (`problem_type="matrix_multiply"`), `/api/stem/capabilities`, agent `_sanitize_stem_params()`, and STEM Lab UI.

## Next Concrete Task

1. Review, commit, and push the Pre-Review Release Hardening changes on `integration/dec30-recovery` so GitHub Actions CI runs against PostgreSQL 18 + Python 3.13.
2. Complete independent human subject-teacher review using `/review` (with operator-assigned `SAARTHI_INDEPENDENT_REVIEWER_EMAILS` and `SAARTHI_INDEPENDENT_REVIEWER_SUBJECTS`) for the `4` `review_required` chapters (`ch=17, 32, 56 incl. v2 draft, 81 incl. v2 draft`), `44` draft questions (`33` practice + `11` assessment), and `difficulty` classification (`easy`/`medium`/`hard`) for approved questions.
3. Execute the manual NVDA / JAWS / Windows speech / Braille display / embosser / blind-student usability checklist above.
4. Complete independent subject-teacher review for `Electrochemistry` (Daniell cell).
