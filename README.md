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

## Tests

```bash
cd backend && .venv/bin/python -m pytest -q        # uses the saarthi_test database
cd frontend && npm test                            # Vitest
cd frontend && npm run e2e                         # Playwright + axe; needs the app running on :8000
```

Before running backend tests, inspect the test fixture and confirm its effective database target is a disposable, isolated test database. The backend fixture resets the schema; never point it at a development database with user data or at production. If the target cannot be confirmed, do not run the backend suite.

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
Every page has a Command box. Typed commands and speech-recognition transcripts go through the same rule-based parser (`frontend/src/lib/voice/intents.ts`, no AI), in English, Hindi or Hinglish, for example "open physics", "agla sawal", "जमा करो". "Speak a command" uses the browser's Web Speech API where available. Language settings for lessons, AI explanations, voice commands and voice replies are independent (Settings page).
