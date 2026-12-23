# SAARTHI progress record

## Current phase
Phase 1 complete (local). Next: Phase 2, the complete Physics learning journey.

## Completed deliverables (Phase 1)
- Repository, FastAPI backend, React frontend, PostgreSQL with Alembic migration (upgrade and downgrade).
- Cookie session auth (httpOnly JWT, SameSite=Lax, bcrypt) plus a custom-header CSRF guard. Login, register (always the student role), logout, preferences.
- Server-side checks: every curriculum, content and progress endpoint requires sign-in, and progress is scoped to the signed-in user.
- Database-driven curriculum: 4 subjects, Classes XI and XII, 105 chapters following the rationalised NCERT chapter lists. Maths XII Chapters 3 and 4 are merged into the showcase chapter "Matrices and Determinants". Non-showcase chapters are labelled "Coming soon".
- 11 showcase topics with structured English lessons (definitions, equations with spoken forms and variable glossaries, graphs described in words with data tables, worked examples, matrices and Punnett squares as real tables). Each has a version, source references, a reviewer and review notes.
- Approval gate in the backend (`content_access.py`): topic availability is worked out from approved content. A Hindi draft of Physics topic 1 is seeded in `review` status to show it is never served (English is shown instead, with an announcement).
- Accessible UI: skip link, focus moves to the page heading on navigation, page titles, live regions, focusable error alerts, breadcrumbs, labelled landmarks and lists, visible focus outline, reduced-motion support.
- Dashboard with progress summary and "continue learning"; lessons can be marked completed and stay saved after signing in again.

## Key decisions
- Single service (FastAPI serves the built SPA), so there is no CORS setup and deployment is simple.
- Equations are shown as Unicode notation plus a written "Read as" form, without MathJax for now; MathML will be considered after screen-reader checks.
- Syllabus session recorded as 2026-27. Chapter lists follow the rationalised NCERT textbooks.
- Determinant properties are labelled as enrichment: they are outside the rationalised NCERT text and the current CBSE syllabus.

## Tests actually executed (23 Dec 2026, local sandbox, Ubuntu 26.04, PostgreSQL 18, Chromium headless shell 161)
- Pytest: 18 passed (health and database, login failure paths, CSRF, auth required on all endpoints, tampered token, httpOnly cookie, no reviewer self-registration, curriculum from the database, navigation, all 11 topics load, provenance on every approved record, Hindi draft never served, draft topic hidden (404, shown as under development), progress kept after re-login, progress per user, input validation, 404s).
- Vitest: 3 passed (equation, graph and matrix nonvisual rendering).
- Playwright + axe-core (WCAG 2.0/2.1 A and AA plus best-practice tags): 8 passed. Covers the skip link, unauthenticated redirect, the login error being focused and announced, a keyboard-only journey (sign in, class, subject, chapter, topic, next topic), a no-keyboard-trap check, zero axe violations on the login, dashboard, subject and chapter pages and all 11 lesson pages, the Hindi fallback, and progress kept after signing out and in.
- Not executed: real screen readers (NVDA, JAWS, VoiceOver, TalkBack are not available in the sandbox), manual responsive testing beyond one 390px screenshot, testing with blind students.

## Known bugs / limitations
- Seed content has been checked by the build team only; independent subject-teacher review is pending.
- Hindi lessons: only one draft, not approved. Hindi UI not started.
- No rate limiting on login yet.
- Not deployed yet.

## Next tasks (Phase 2)
- Practice questions and assessments (database models, scoring, explanations, accessible forms) for the 5 Physics topics.
- AI Teacher: provider-independent adapter, retrieval over approved content only, the three fallback cases.
- Assessment results and progress on the dashboard.
