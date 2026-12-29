# SAARTHI

Accessible STEM learning prototype for fully blind CBSE Class XI–XII Science students (GHCI Hackathon).

Status: **Phases 1–3 complete locally; Phase 4 (deployment and demo readiness) is in progress.** See [PROGRESS.md](PROGRESS.md) for verified functionality and remaining limits.

## Stack

- Frontend: React 19, TypeScript, Vite, Tailwind CSS 4, React Router
- Backend: Python 3.12, FastAPI, SQLAlchemy 2, Alembic
- Database: PostgreSQL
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

The first start builds the frontend and backend image, starts a **new isolated PostgreSQL container**, applies migrations, seeds the demo curriculum and starts the app. Wait until the app container is healthy, then open [http://localhost:8000](http://localhost:8000).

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

**Currently published to students (4 chapters, 11 English lesson topics):**
- Class XI Physics — Motion in a Straight Line
- Class XII Mathematics — Applications of Derivatives
- Class XII Chemistry — Chemical Kinetics
- Class XII Biology — Organisms and Populations

**Added as review-only content (4 chapters, 8 lesson topics; not student-visible):**
- Class XII Physics — Current Electricity
- Class XI Mathematics — Straight Lines
- Class XI Chemistry — Chemical Bonding and Molecular Structure
- Class XI Biology — Cell: The Unit of Life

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
- Commands are predefined intents (English, Hindi, Hinglish); this is not free natural-language understanding.
- Limits: after about 10 silent listening rounds (1–2 minutes) voice control turns itself off and
  says so; press Alt+Shift+V again. Sign-in email and password are typed (screen reader or keyboard);
  passwords are never spoken or dictated, by design. Spoken replies follow the voice response language (English, Hindi, Hinglish, Marathi); lesson and question content stays in the lesson language. The Marathi and Hindi wording has not been reviewed by native-speaker teachers yet.
  Without headphone mode, "pause" during narration works only between sections; Escape always stops speech.
- If speech recognition is unavailable or the microphone is denied, SAARTHI says so and the Command box
  accepts the same commands typed.
- Tested with a simulated recogniser and speech synthesiser in Chromium. Real microphones, recognition
  accuracy, NVDA/JAWS and testing with blind students have not been done yet.
