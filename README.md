# SAARTHI

Accessible STEM learning prototype for fully blind CBSE Class XI–XII Science students (GHCI Hackathon).

## GHCI 27 Hackathon — PS2: Accessible Learning

- **Live HTTPS Prototype:** https://saarthi-39tb.onrender.com  
  *(Hosted on Render Free tier — first load may take ~30 seconds to wake up; best experienced on Chrome/Edge for hands-free voice.)*
- **Before-and-After Benchmarks:** See [docs/PS2_EVIDENCE.md](docs/PS2_EVIDENCE.md) for factual, reproducible evidence (zero fabricated user-study metrics).

### Flagship Blind-First Features
- **Hands-Free Voice Snap-to-STEM:** Open camera (`"open camera"`), live frame-quality guidance (`too_dark` / `blurry` / `clear`), voice capture (`"take photo"` / `Space`), `Ctrl+V` clipboard image paste, equations, graphs, diagrams, printed NCERT paragraphs/word problems (`textbook_text`), polite non-study object orientation fallback (`non_study_object`), Web Audio sonification, and Liblouis `.brf` Braille export.
- **Voice Stepwise Math Scribe Checker:** Pure Python AST step verifier (zero `eval()`) with zero-spoiler Socratic nudges.
- **Voice-Driven Physics Labs:** Ohm's Law, Kinematics, and Free-Body Diagram explorers with voice parameter control and Web Audio cause-effect pitch cues.
- **Zero-Spoiler Socratic Tutor:** EN / HI / MR / Hinglish hints validated against answer leakage (`hint_leaks_answer()`), with Hindi round-parentheses terminology formatting and zero raw markdown/LaTeX/square brackets.
- **Zero-Auto-Publish Teacher Governance:** `4` curated PCMB chapters published to students; `4` showcase chapters held in review behind operator-allowlisted independent subject-teacher approval.

### Verified Test & Evaluation Counts
- **Backend PostgreSQL 18 (`pytest`):** **`277` passed** (latest suite green)
- **Frontend unit tests (`Vitest`):** **`595` passed** (`51/51` files)
- **Playwright + axe-core E2E:** **`66` tests** (**`0` WCAG violations** across verified runs)
- **Live Gemini NCERT evals (`ai_eval.py`):** **`20/20` primary cases passed (`100%`)**

### Current Scope & Post-Prototype Validation Plan
- Automated and live-AI engineering benchmarks are **pre-pilot**; a real blind-student pre/post comprehension pilot (`5–10` Class XI–XII students) and physical refreshable Braille display / NVDA / TalkBack testing are scheduled before the **Jan 20 Grand Finale**.
- **Offline vs. Online boundary:** PWA shell, cached lessons, provisional practice drafts/sync, local TTS, and Web Audio sonification work offline; Gemini Vision (`Snap-to-STEM`), live AI Teacher, and Socratic GenAI hints require network access.

Status: **Milestones 1–9.3 complete on `main` and synced with `integration/dec30-recovery`.** Only `4` of the `8` showcase chapters are published to students; `4` remain review-only until independent subject-teacher approval. See [SAARTHI_BUILD_STATE.md](SAARTHI_BUILD_STATE.md) and [PROGRESS.md](PROGRESS.md) for verified evidence and remaining limits.

## Stack

- Frontend: React 19, TypeScript, Vite 8, Tailwind CSS 4, React Router 7
- Backend: Python 3.13, FastAPI, SQLAlchemy 2, Alembic (single linear head: `f2a3b4c5d6e7`)
- Database: PostgreSQL 18 (local & CI target)
- Tests: Pytest (API and database), Vitest (components), Playwright and axe-core (browser, keyboard, accessibility)

One service: FastAPI serves the API under `/api` and the built frontend. In development, Vite proxies `/api` to FastAPI.

## Run locally

Requires PostgreSQL, Python 3.12 and Node 20+.

```bash
# Database (example)
# Only for a brand-new local database. Do not run these setup commands against an existing database.
createuser -P saarthi            # password: saarthi_dev (dev only)
createdb -O saarthi saarthi
createdb -O saarthi saarthi_test

# Backend
cd backend
python -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/alembic upgrade head
.venv/bin/python -m app.seed.run            # idempotent; add --reset-demo-progress to clear demo progress
.venv/bin/uvicorn app.main:app --port 8000

# Frontend (development, http://localhost:5173)
cd frontend && npm install && npm run dev
# or build once and open http://localhost:8000 (served by FastAPI)
npm run build
```

Configuration uses `SAARTHI_*` environment variables; see `backend/.env.example`. Set `SAARTHI_SECRET_KEY` and `SAARTHI_COOKIE_SECURE=true` in any deployment.

Demo account: `demo.student@saarthi.app` / `saarthi-demo-2026`.

## Windows-friendly local prototype (Docker Desktop)

This is the quickest way to run the complete local app without installing Python, Node or PostgreSQL separately. Install Docker Desktop with Docker Compose, open PowerShell in the repository folder, then run:

```powershell
docker compose up --build
```

The first start builds the frontend and backend image, starts a **new isolated PostgreSQL 18 container**, applies Alembic migrations (`f2a3b4c5d6e7`), seeds the demo curriculum idempotently, includes Liblouis (`lou_translate`), and starts the app. Wait until the app container is healthy, then open [http://localhost:8000](http://localhost:8000).

Local demo login: `demo.student@saarthi.app` / `saarthi-demo-2026`.

Stop the app with `Ctrl+C` or `docker compose down`. The named database volume is preserved, so progress survives container restarts. **Do not use `docker compose down -v` unless you intentionally want to delete the local prototype database and all its progress.** This Compose setup is for local development/demo only; it is not a production deployment and uses development credentials. Do not expose it directly to the public internet.

The app is served from `localhost`, which is a secure browser context for microphone permission in supported browsers. Voice recognition still depends on browser support and its speech service; this local setup does not certify real microphone accuracy or blind-user accessibility.

## Tests

```bash
cd backend && .venv/bin/python -m pytest -q        # uses the saarthi_test database
cd frontend && npm test                            # Vitest
cd frontend && npm run build && npm run e2e         # Playwright + axe; needs the app running on :8000
```

The browser tests create many accounts, so start the API for them with a higher sign-up limit:
`SAARTHI_REGISTER_MAX_PER_IP_PER_HOUR=1000 .venv/bin/uvicorn app.main:app --port 8000`.
The backend fixture refuses to run unless the database name ends in `_test`.

Before running backend tests, inspect the test fixture and confirm its effective database target is a disposable, isolated test database. The backend fixture resets the schema; never point it at a development database with user data or at production. If the target cannot be confirmed, do not run the backend suite.

## Showcase chapters and publication status

**Current live database state (Alembic head `f2a3b4c5d6e7`):**
- `105` chapters across Classes XI and XII (`4` approved, `4` review_required, `97` not_started)
- `19` showcase topics, `22` `TopicContent` rows (`11` approved, `9` review, `2` draft)
- `164` questions (`88` approved, `32` review, `44` draft [`33` practice + `11` assessment])
- `0` questions with classified difficulty (`NULL` until authorized independent subject-teacher review)

**Currently published to students (4 chapters, 11 English lesson topics):**
- Class XI Physics — Motion in a Straight Line
- Class XII Mathematics — Applications of Derivatives
- Class XII Chemistry — Chemical Kinetics
- Class XII Biology — Organisms and Populations

**Added as review-only content (4 chapters, 8 lesson topics; not student-visible):**
- Class XII Physics — Current Electricity
- Class XI Mathematics — Straight Lines (includes `v2` draft definition blocks)
- Class XI Chemistry — Chemical Bonding and Molecular Structure
- Class XI Biology — Cell: The Unit of Life (includes `v2` draft worked example)

Not all eight chapters are approved. Approval requires an operator-allowlisted independent subject teacher (`SAARTHI_INDEPENDENT_REVIEWER_EMAILS` + subject scope in `SAARTHI_INDEPENDENT_REVIEWER_SUBJECTS`) completing the required academic checklist. Build-team accounts cannot approve content or classify difficulty as independent subject-expert review.

The four additional chapters contain selected showcase topics, not complete coverage of every NCERT chapter section. Current Electricity and Straight Lines include tactile graph templates. Chemical Bonding and Cell currently provide structured Braille tables and spoken spatial descriptions, but do not yet generate dedicated tactile SVG diagrams. They remain under development until an operator-verified independent subject teacher approves every topic's lesson and at least one practice and one assessment question. The approval gate keeps them out of student curriculum and AI retrieval until then. The intended coverage is one chapter per Science subject in both Class XI and Class XII; only the four listed as published are currently available to students.

## Content approval rule

Lessons are stored as versioned `topic_contents` rows per topic and language, with an approval status (draft, review, approved) and source references. All student-facing reads go through `backend/app/content_access.py`, which returns approved rows only. Seed content without complete source information cannot be marked approved. Seed lessons are original explanations aligned to NCERT and the CBSE syllabus. They have been checked by the build team; independent teacher review has not happened yet.

## AI Teacher configuration
The AI Teacher answers only from approved lesson content (BM25 retrieval over approved English lessons, in `backend/app/ai/`). The model is used only after retrieval finds relevant approved passages; otherwise the exact no-content message is returned without calling the model.

- No AI (default): `SAARTHI_LLM_PROVIDER=none`. Questions return the matching lesson passages with an "unavailable" notice.
- Free local model (tested): install [Ollama](https://ollama.com), run `ollama pull qwen2.5:1.5b-instruct`, then start the backend with
  `SAARTHI_LLM_PROVIDER=openai_compatible SAARTHI_LLM_BASE_URL=http://localhost:11434/v1 SAARTHI_LLM_MODEL=qwen2.5:1.5b-instruct`.
- Hosted provider: any OpenAI-compatible endpoint; set `SAARTHI_LLM_BASE_URL`, `SAARTHI_LLM_MODEL` and `SAARTHI_LLM_API_KEY` as server environment variables. The key is never sent to the browser. Do not commit it.

Hindi and Hinglish AI explanations are off by default; set `SAARTHI_LLM_NON_ENGLISH_VERIFIED=true` only after checking the chosen model's Hindi and Hinglish answers. Output that loops or repeats (common for small local models in Hindi) is detected and replaced by the lesson passages.

## Commands and voice

Every page has a Command box. Typed commands and speech-recognition transcripts go through the same rule-based parser (frontend/src/lib/voice/intents.ts, no AI), in English, Hindi or Hinglish, for example "open physics", "topics", "open topic 1", "agla sawal", and "जमा करो". After submission, "next question", "previous question" and "repeat" navigate individual result explanations and move focus to the matching result entry. "Speak a command" uses the browser's Web Speech API where available. Language settings for lessons, AI explanations, voice commands and voice replies are independent (Settings page).

## Using SAARTHI by voice alone
Press **Alt+Shift+V** (or the "Start voice control" button) once. SAARTHI then keeps listening between
replies, so a blind student can do the whole journey without the keyboard: open a subject and topic,
"start lesson" (continuous narration, "pause", "resume lesson", "next section", "stop"), "mark complete",
practice ("option B", "check answer", "next question"; a summary is spoken at the end), the assessment
(dictated answers are confirmed with yes/no, "submit" asks for confirmation and names unanswered
questions), results ("next question", "previous question", "repeat" read each result and explanation), progress, "continue lesson", "ask teacher" with a dictated question, and "sign out"
(confirmed). Say "help" on any page for the commands available there.

- SAARTHI does not listen while it is speaking, so it never hears its own voice as a command.
  With **headphone mode** on (Settings, or say "headphone mode on") it does listen while speaking,
  for short interrupt commands only ("stop", "pause", "next section", "repeat").
- Commands combine a fast rule-based intent parser (`frontend/src/lib/voice/intents.ts`, EN/HI/Hinglish/MR) with the persistent central AI agent (`backend/app/routers/agent.py`, `AgentContext`, `AgentExecution`, allowlisted tools), adaptive Socratic teaching, deterministic STEM solvers (including matrix multiplication), and offline-first PWA continuity (`sw.js`, `localTts.ts`).
- Repository default in `backend/app/config.py` is `SAARTHI_LLM_PROVIDER=none`. Local development may enable an OpenAI-compatible provider (e.g. Gemini) via untracked `backend/.env`.
- Limits: silence alone does not end an explicitly started voice session (`VoiceSession` defaults to `maxSilentEnds = Infinity`). Browser recognition/network failures or microphone permission/device errors can still stop it; the visible voice status reports the problem, and Alt+Shift+V restarts the session. Sign-in email and password are typed (screen reader or keyboard); passwords are never spoken or dictated, by design. Spoken replies follow the voice response language (English, Hindi, Hinglish, Marathi); lesson and question content stays in the lesson language. The Marathi and Hindi wording has not been reviewed by native-speaker teachers yet.
  Without headphone mode, "pause" during narration works only between sections; Escape always stops speech.
- If speech recognition is unavailable or the microphone is denied, SAARTHI says so and the Command box
  accepts the same commands typed.
- Tested with a simulated recogniser and speech synthesiser in Chromium (and offline narration verified in Chromium + Firefox). Real microphones,
  recognition accuracy, NVDA/JAWS, Braille hardware/embosser checks, and testing with blind students have not been done yet.
