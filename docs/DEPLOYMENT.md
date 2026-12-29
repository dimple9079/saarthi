# SAARTHI deployment guide

Single service: FastAPI serves the API under `/api` and the built React app. One PostgreSQL database.
No Redis, no vector database, and no paid service is required.

## System packages
- Python 3.12, Node 20+ (build only), PostgreSQL 14+ client tools (`pg_dump`, `pg_restore`)
- `liblouis-bin liblouis-data` (Braille translation), `librsvg2-bin` (tactile PDF export via `rsvg-convert`)

## Steps
1. `cd frontend && npm ci && npm run build` (outputs `frontend/dist`).
2. `cd backend && python -m venv .venv && .venv/bin/pip install -r requirements.txt`.
3. Set the environment (see `backend/.env.example`). With `SAARTHI_ENVIRONMENT=production` the API
   **refuses to start** if the secret key is the default or shorter than 32 characters, cookies are not
   `Secure`, the database URL uses the development password, the demo password is still the public default/shorter than 16 characters, or unreviewed Hindi/Hinglish AI is switched on.
4. `.venv/bin/alembic upgrade head` (additive migrations; review before running against real data).
5. Seed curriculum only on a new, empty database: `PYTHONPATH=. .venv/bin/python -m app.seed.run`.
   Set `SAARTHI_DEMO_PASSWORD`; do not keep the public demo password in production.
6. Run: `.venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 2` behind HTTPS.
7. Check readiness: `curl -i https://<host>/api/health` must return 200 with
   `{"status":"ok","database":"ok","schema":"ok"}`. It returns **503** with `"database":"error"` when
   PostgreSQL is unreachable, or `"schema":"outdated"` when the database is behind the Alembic head
   (run step 4). Point the load balancer's health check at this URL.
8. `SAARTHI_ENVIRONMENT=production` is required on the real server. Without it the safety checks in
   step 3 are skipped; the app logs a startup warning if a non-production environment points at a
   remote database or uses secure cookies.

## Security controls in the code
- Session: HttpOnly, SameSite=Lax JWT cookie (path `/`) plus a rotating refresh-token cookie
  (`saarthi_refresh`, path `/api/auth`, 30-day absolute / 7-day idle lifetime). `Secure` required in
  production, so HTTPS is mandatory. Custom-header CSRF guard on all writes.
- Registration: 20 new accounts per client address per hour (`SAARTHI_REGISTER_MAX_PER_IP_PER_HOUR`),
  429 with `Retry-After` when exceeded. Two simultaneous sign-ups with the same email get 409, not 500.
  Behind a proxy, make sure the client address the app sees is the real one, otherwise all users share one limit.
- Failed sign-ins: 5 per account and 30 per client address per 15 minutes, stored in PostgreSQL
  (`rate_limit_events`), so limits survive restarts and apply across workers.
- AI Teacher: 15 questions per student per minute, also in PostgreSQL.
- Headers: CSP (`'self'` only), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`,
  `Permissions-Policy` (microphone for this site only), HSTS when cookies are secure, `Cache-Control: no-store` on the API.
- Errors: unhandled exceptions return a generic message with a request id; details go to the JSON log on stdout.
- API docs (`/docs`, `/openapi.json`) are disabled in production.
- Authorization on the backend: student data queries are filtered by the signed-in user; review APIs need the reviewer role. Student topic routes require both an approved lesson and a parent chapter whose publication state is available. New review-gated chapters remain inaccessible by direct topic ID, AI Teacher, practice, assessment, progress, Braille or tactile routes until the complete chapter approval gate publishes them.
- Demo identities: seed creates demo student/reviewer accounts only in development and test environments. Production seeding skips these accounts. Existing demo accounts in a database previously seeded outside production are not auto-deleted; remove/disable them through an approved operator procedure before production use.
- Content history: approved lesson/question rows are immutable during seeding. When authoring a correction, increment `CONTENT_VERSION` so the seed creates a new row instead of rewriting an approved one. Student question queries select the latest approved version per logical question. Assessment attempts store a submission-time question snapshot so old result explanations and answer keys do not change after later edits. Existing attempts created before snapshots retain the legacy lookup behavior.
- Academic review provenance: the API never accepts a client-selected reviewer type. By default every reviewer account is recorded as build-team. Only accounts whose exact email is explicitly listed in `SAARTHI_INDEPENDENT_REVIEWER_EMAILS` (comma-separated) are attributed as independent subject teachers. Create/provision reviewer accounts through the trusted operator process; verify the teacher's identity and subject credentials outside the app before allowlisting. The allowlist is not a credential-verification service. Each lesson review stores the exact approved lesson row/language/version; each question review stores the exact question version. A newer approved lesson version does not inherit an older version's independent approval.
- Old rate-limit rows can be removed with `app.ratelimit.prune()` (e.g. from a daily job).

## Backups
`DATABASE_URL=postgresql://... scripts/ops/backup.sh /path/to/backups` creates a custom-format `pg_dump`,
verifies it with `pg_restore --list`, and deletes dumps older than `KEEP_DAYS` (default 14).
Restoring with `--clean` overwrites the target database; do it only with approval.
Tested locally on 23 Dec 2026: backup created and restored into a scratch database (88 questions, 34 users), then the scratch database was dropped.

## Recovering an existing local database connection

If PostgreSQL is running but authentication fails, do not recreate or reset the database. First confirm the intended host, port, and database name without displaying or copying the password. Check the authorized local secret store or environment configuration for the current credential; if it is unavailable, ask the database owner or administrator to restore access using the approved credential-management process. After access is restored, verify the target with a read-only query such as `SELECT current_database(), current_user` before running application commands. Do not run migrations, seeding, tests, role changes, or data-directory repair until the target is confirmed and a current backup exists. Never use destructive reset/reinitialization procedures to solve an authentication failure.

## Not done
- No production deployment has been made from this guide yet. Hosting and a managed PostgreSQL need the owner's account and approval.

## Hosted preview (not production)

A preview of the current build is hosted on Perplexity's site preview. That proxy forwards
requests to the API running inside the build sandbox and **strips cookies and the
`Authorization` header**, so the preview runs the API with `SAARTHI_ALLOW_BEARER_TOKENS=true`:
login also returns `session_token`, which the frontend keeps in memory only (never
localStorage) and sends as `X-Saarthi-Session`. This flag is **off by default** and must stay
off in production, where the HttpOnly cookie is used.

Build: `cd frontend && VITE_API_BASE=__PORT_8000__ VITE_ROUTER=hash npx vite build --base ./ --outDir ../preview-dist --emptyOutDir`

Preview limitations:
- The preview frame has no browser storage: the theme choice lasts for the visit only, and the pre-paint theme
  script is left out of the preview build (a Vite plugin active only for `VITE_ROUTER=hash`).
- The preview only works while the sandbox API is running, and it uses the dev database and demo accounts.
- Downloads (BRF, Unicode braille, SVG, PDF): when an in-memory preview token exists, the download link's click is
  handled with an authenticated `fetch` and saved from a Blob (`DownloadLink`). Without a token (production, cookie
  auth) the links stay native `<a href download>` links. Verified on the hosted preview: BRF and SVG downloaded after
  student login, byte-identical to the API output; requests with no session or a forged one return 401.
- Opening a download URL directly in a new tab (outside the app) still returns 401 in the preview, by design.
- The preview is not a production deployment: no managed Postgres, no TLS-terminated custom domain, no backups.
