# SAARTHI — Build State & Verification Evidence

**Branch:** `integration/dec30-recovery`  
**Database:** PostgreSQL 18 (`127.0.0.1:5432`, schema at Alembic head `d4e5f6a7b8c9`, seeded idempotently: 105 chapters, 19 showcase topics, 11 approved, 9 in review, 120 questions)  
**LLM Provider:** `openai_compatible:gemini-3.5-flash-lite` (configured via untracked, gitignored `backend/.env`)  
**Braille Runtime:** `lou_translate (Liblouis) 3.40.0` at `C:\Users\sirvi\AppData\Local\Programs\liblouis` (User `PATH` + `LOUIS_TABLEPATH`)

> **Status tags used below:**
> `NOT IMPLEMENTED` · `IMPLEMENTED` · `AUTOMATED TESTED` · `REAL-WORLD VERIFIED`

---

## Six Intelligence Systems — Verified Status

| System | Status | Evidence | Remaining Gaps |
| --- | --- | --- | --- |
| **1. Central AI Intelligence** | `AUTOMATED TESTED` (live Chromium + Gemini) | 7/7 live Chromium voice-agent flows passed (`open_topic`, `ask_teacher` follow-up, explicit resume, ambiguous clarification, negated correction → `/assessment`, unknown refusal, duplicate guard) + live Gemini exam-status routing (`200`, `2521 ms`, `action=exam_status`). `test_agent.py` 8/8, `intents.test.ts` 212/212, `mockExamIntents.test.ts` 6/6, `naturalConversation.test.ts` 6/6, `workflow.test.ts` 4/4, `agentOrchestration.test.tsx` 5/5. | Physical microphone & live speech recognition (`REAL-WORLD VERIFIED` pending). |
| **2. Personal AI Teacher** | `AUTOMATED TESTED` (live Gemini) | `GET /api/ai-teacher/status` → `200 {"configured":true}`. Approved Topic 1 question answered with 4 sources (`1615 ms`); off-syllabus refused (`no_content`); missing topic `404`; unverified Hindi honestly gated (`SAARTHI_LLM_NON_ENGLISH_VERIFIED=false`). `test_ai_teacher_history.py` + `test_ai_teacher_upgrade.py` passed. | Independent quality review before enabling `SAARTHI_LLM_NON_ENGLISH_VERIFIED=true`. |
| **3. Advanced STEM Intelligence** | `AUTOMATED TESTED` | Safe spoken-math AST parser (`POST /api/agent/parse-math`, `test_math_speech.py` 10/10, `questionAnswer.test.ts` 3/3), `math_check.py` arithmetic verifier, `audio-graph.spec.ts` 1/1 live E2E, Ohm's Law Lab (`ohmsLawLab.test.ts` 5/5), Daniell cell Diagram Explorer + lifecycle-safe voice dispatch (`diagramExplorer.test.ts` 4/4, `DiagramExplorerPanel.test.tsx` 2/2, `diagramDispatch.test.tsx` 4/4). | Daniell cell (`electrochemical-cells`) is not yet in active approved `SHOWCASE`. |
| **4. Student Learning Intelligence** | `AUTOMATED TESTED` (live PostgreSQL + Gemini) | Additive migrations `c2d4e6f8a0b2` (`topic_progress.hints_used`) and `d4e5f6a7b8c9` (`hint_events` unique constraint `(user_id, topic_id, request_key)`) applied to PostgreSQL 18. Request-level idempotency verified both sequentially and **concurrently** (5 parallel HTTP requests sharing one `Idempotency-Key` → `counts={1}, fresh=1, dups=4`). Live `POST /api/practice/questions/{id}/check` verified (`200` with `{"response": ...}`). Live assessment submission (`201`) → adaptive diagnosis (`needs_review`, `alt_exp=True`, `recs=['alternative_explanation']`) → Gemini voice-agent recommendation (`200`, `1365 ms`, `adaptive_recommendations`). | None for the core adaptive loop; physical student testing pending. |
| **5. Accessibility Intelligence** | `AUTOMATED TESTED` | Playwright E2E `14/14` passed across `journey.spec.ts` (9/9, incl. keyboard-only + axe zero-violation checks on all 11 approved topics), `voice-only.spec.ts` (3/3), `audio-graph.spec.ts` (1/1), and `mock-exams.spec.ts` (1/1, live `role="status"` timer & autosave notifications). Real Braille conversion verified via `liblouis 3.40.0` (`ueb-g1`, `ueb-g2`, `hi`, BRF `4517` bytes). | Physical NVDA, Braille embosser/display, live microphone, browser TTS, and blind-student usability testing (`REAL-WORLD VERIFIED` pending). |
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

## Next Concrete Task

1. Review and commit `integration/dec30-recovery` once explicitly approved by the repository owner.
2. Perform **real-world accessibility testing** (physical NVDA + live microphone + browser TTS + blind-student walkthrough including `/exams`).
3. Complete independent subject-teacher review for the 4 review-gated showcase chapters (`Current Electricity`, `Straight Lines`, `Chemical Bonding and Molecular Structure`, `Cell: The Unit of Life`) and `Electrochemistry` (Daniell cell).
4. Optional next engineering enhancement: per-question time tracking and rubric-grounded subjective grading beyond `app.grading.grade()`.
