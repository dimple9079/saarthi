import pytest
from fastapi.testclient import TestClient

from app.config import INSECURE_DEMO_PASSWORD, INSECURE_SECRET, Settings, get_settings, production_problems
from app.main import app
from app.routers import ai_teacher
from app.routers.auth import LOGIN_MAX_FAILS_PER_EMAIL
from tests.conftest import DEMO, HDR, REVIEWER


def test_login_locked_after_repeated_failures_even_with_correct_password(client):
    for _ in range(LOGIN_MAX_FAILS_PER_EMAIL):
        assert client.post("/api/auth/login", json={**DEMO, "password": "wrong"}, headers=HDR).status_code == 401
    r = client.post("/api/auth/login", json=DEMO, headers=HDR)
    assert r.status_code == 429
    assert "Retry-After" in r.headers
    # Another account from the same address is not locked by this account's failures.
    assert client.post("/api/auth/login", json=REVIEWER, headers=HDR).status_code == 200


def test_login_limit_is_stored_in_database_not_process_memory(client):
    for _ in range(LOGIN_MAX_FAILS_PER_EMAIL):
        client.post("/api/auth/login", json={**DEMO, "password": "wrong"}, headers=HDR)
    # A brand-new client (as after a restart or on another worker) still sees the lockout.
    assert TestClient(app).post("/api/auth/login", json=DEMO, headers=HDR).status_code == 429


def test_successful_login_resets_failure_count(client):
    for _ in range(LOGIN_MAX_FAILS_PER_EMAIL - 1):
        client.post("/api/auth/login", json={**DEMO, "password": "wrong"}, headers=HDR)
    assert client.post("/api/auth/login", json=DEMO, headers=HDR).status_code == 200
    for _ in range(LOGIN_MAX_FAILS_PER_EMAIL - 1):
        client.post("/api/auth/login", json={**DEMO, "password": "wrong"}, headers=HDR)
    assert client.post("/api/auth/login", json=DEMO, headers=HDR).status_code == 200


def test_ai_rate_limit_database_backed(student, monkeypatch):
    monkeypatch.setattr(ai_teacher, "RATE_LIMIT", 2)
    body = {"question": "what is the weather in paris today", "explanation_language": "en"}
    assert student.post("/api/ai-teacher/ask", json=body, headers=HDR).status_code == 200
    assert student.post("/api/ai-teacher/ask", json=body, headers=HDR).status_code == 200
    r = student.post("/api/ai-teacher/ask", json=body, headers=HDR)
    assert r.status_code == 429 and r.headers["Retry-After"] == "60"


def test_security_headers(client):
    r = client.get("/api/health")
    assert r.headers["X-Content-Type-Options"] == "nosniff"
    assert r.headers["X-Frame-Options"] == "DENY"
    assert "frame-ancestors 'none'" in r.headers["Content-Security-Policy"]
    assert "microphone=(self)" in r.headers["Permissions-Policy"]
    assert r.headers["Cache-Control"] == "no-store"
    assert r.headers["X-Request-ID"]
    # CSRF rejections also carry the headers.
    assert client.post("/api/auth/login", json=DEMO).headers["X-Content-Type-Options"] == "nosniff"


def test_production_refuses_insecure_settings():
    bad = Settings(
        environment="production",
        secret_key=INSECURE_SECRET,
        demo_password=INSECURE_DEMO_PASSWORD,
        cookie_secure=False,
        database_url="postgresql+psycopg://saarthi:saarthi_dev@localhost:5432/saarthi",
    )
    problems = production_problems(bad)
    assert len(problems) >= 3
    good = Settings(
        environment="production", secret_key="x" * 40, demo_password="unique-demo-password-for-prod", cookie_secure=True,
        database_url="postgresql+psycopg://u:strong@db/saarthi",
    )
    assert production_problems(good) == []
    assert any("BEARER" in p for p in production_problems(good.model_copy(update={"allow_bearer_tokens": True})))



def test_production_seed_never_creates_demo_accounts(monkeypatch):
    from app.seed.run import seed_users

    class NoDatabaseWrites:
        def scalars(self, *_args, **_kwargs):
            raise AssertionError("Production seed must not query or create demo accounts.")

    monkeypatch.setenv("SAARTHI_ENVIRONMENT", "production")
    get_settings.cache_clear()
    try:
        seed_users(NoDatabaseWrites())
    finally:
        get_settings.cache_clear()


def test_review_api_requires_reviewer_role(student):
    assert student.get("/api/review/topics").status_code == 403
    assert student.post("/api/review/records", json={"topic_id": 1, "reviewer_type": "build_team", "verdict": "approved"}, headers=HDR).status_code == 403


@pytest.fixture
def reviewer(client):
    assert client.post("/api/auth/login", json=REVIEWER, headers=HDR).status_code == 200
    return client


def test_review_workflow_distinguishes_independent_approval(reviewer):
    topics = reviewer.get("/api/review/topics").json()
    assert len(topics) == 20 and sum(t["questions"] for t in topics) == 120
    tid = next(t["topic_id"] for t in topics if t["content_language"] == "en")
    r = reviewer.post("/api/review/records", json={"topic_id": tid, "reviewer_type": "build_team", "verdict": "approved", "checks": ["units"]}, headers=HDR)
    assert r.status_code == 201
    t = next(t for t in reviewer.get("/api/review/topics").json() if t["topic_id"] == tid)
    assert t["build_team_reviews"] >= 1 and t["independently_approved"] is False
    # Requesting changes needs a reason; client-supplied reviewer identity is ignored.
    r = reviewer.post("/api/review/records", json={"topic_id": tid, "reviewer_type": "independent_teacher", "verdict": "changes_requested"}, headers=HDR)
    assert r.status_code == 422
    r = reviewer.post("/api/review/records", json={"topic_id": tid, "reviewer_type": "independent_teacher", "verdict": "approved", "checks": ["ncert_alignment"]}, headers=HDR)
    assert r.status_code == 201
    assert r.json()["reviewer_type"] == "build_team"
    t = next(t for t in reviewer.get("/api/review/topics").json() if t["topic_id"] == tid)
    assert t["independently_approved"] is False
    recs = reviewer.get(f"/api/review/topics/{tid}/records").json()
    assert {x["reviewer_type"] for x in recs} == {"build_team"}


def test_review_rejects_question_from_other_topic(reviewer):
    topics = reviewer.get("/api/review/topics").json()
    r = reviewer.post("/api/review/records", json={"topic_id": topics[0]["topic_id"], "question_id": 999999, "reviewer_type": "build_team", "verdict": "approved"}, headers=HDR)
    assert r.status_code == 422


def test_reviewer_sees_answer_keys_students_do_not(reviewer):
    tid = reviewer.get("/api/review/topics").json()[0]["topic_id"]
    qs = reviewer.get(f"/api/review/topics/{tid}/questions").json()
    assert qs and all(
        q["correct_option"] or q["numeric_answer"] is not None or q["accepted_answers"]
        for q in qs
    )


def test_student_cannot_read_review_questions(student):
    assert student.get("/api/review/topics/1/questions").status_code == 403


def test_bearer_tokens_off_by_default(client):
    r = client.post("/api/auth/login", json=DEMO, headers=HDR)
    assert "X-Session-Token" not in r.headers
    assert r.json().get("session_token") is None
    fresh = TestClient(app)
    assert fresh.get("/api/auth/me", headers={"Authorization": "Bearer anything"}).status_code == 401
    tok = r.json().get("session_token") or "x"
    assert fresh.get("/api/auth/me", headers={"X-Saarthi-Session": tok}).status_code == 401


def test_bearer_tokens_when_enabled_for_preview(monkeypatch):
    from app.config import get_settings
    monkeypatch.setattr(get_settings(), "allow_bearer_tokens", True)
    c = TestClient(app)
    r = c.post("/api/auth/login", json=DEMO, headers=HDR)
    tok = r.headers["X-Session-Token"]
    assert r.json()["session_token"] == tok
    fresh = TestClient(app)
    assert fresh.get("/api/auth/me", headers={"Authorization": f"Bearer {tok}"}).status_code == 200
    assert fresh.get("/api/auth/me", headers={"Authorization": "Bearer forged"}).status_code == 401
    assert fresh.get("/api/auth/me", headers={"X-Saarthi-Session": tok}).status_code == 200
    assert fresh.get("/api/auth/me", headers={"X-Saarthi-Session": "forged"}).status_code == 401


# --- Preview-token downloads (BRF / SVG) ---------------------------------------------------------------

def _topic_by_slug(slug):
    from app.db import SessionLocal
    from app.models import Topic
    from sqlalchemy import select as _select
    with SessionLocal() as db:
        return db.scalars(_select(Topic).where(Topic.slug == slug)).one().id


def test_review_gated_chapter_blocks_direct_student_endpoints_even_after_partial_lesson_approval(student):
    from sqlalchemy import select

    from app.db import SessionLocal
    from app.models import Availability, Chapter, ContentStatus, Topic, TopicContent

    with SessionLocal() as db:
        topic = db.scalars(select(Topic).where(Topic.slug == "current-and-ohms-law")).one()
        chapter = db.get(Chapter, topic.chapter_id)
        lesson = db.scalars(
            select(TopicContent).where(TopicContent.topic_id == topic.id, TopicContent.language == "en")
        ).one()
        assert chapter.availability == Availability.under_development
        original_status = lesson.status
        lesson.status = ContentStatus.approved
        db.commit()
        topic_id, chapter_id = topic.id, chapter.id

    try:
        chapter_response = student.get(f"/api/chapters/{chapter_id}")
        assert chapter_response.status_code == 200
        assert chapter_response.json()["availability"] == "under_development"
        assert all(t["availability"] == "under_development" for t in chapter_response.json()["topics"])
        assert topic_id not in {t["id"] for t in student.get("/api/available-topics").json()}

        assert student.get(f"/api/topics/{topic_id}").status_code == 404
        assert student.get(f"/api/topics/{topic_id}/practice").status_code == 404
        assert student.get(f"/api/topics/{topic_id}/assessment").status_code == 404
        assert student.get(f"/api/topics/{topic_id}/braille").status_code == 404
        assert student.get(f"/api/topics/{topic_id}/tactile").status_code == 404
        assert student.post(f"/api/progress/topics/{topic_id}/complete", headers=HDR).status_code == 404
        assert student.put(
            f"/api/progress/topics/{topic_id}/lesson-position", json={"section_index": 0}, headers=HDR
        ).status_code == 404
        assert student.post(
            "/api/ai-teacher/ask",
            json={"question": "Explain Ohm's law", "topic_id": topic_id, "explanation_language": "en"},
            headers=HDR,
        ).status_code == 404
        progress = student.get("/api/progress").json()
        assert topic_id not in {item["topic_id"] for item in progress["recent"]}
        assert topic_id not in {item["topic_id"] for item in progress["assessments"]}
    finally:
        with SessionLocal() as db:
            lesson = db.scalars(
                select(TopicContent).where(TopicContent.topic_id == topic_id, TopicContent.language == "en")
            ).one()
            lesson.status = original_status
            db.commit()


def test_downloads_reject_unauthenticated_and_forged(monkeypatch):
    from app.config import get_settings
    tid = _topic_by_slug("rate-laws-and-graphs")
    brf = f"/api/topics/{tid}/braille?format=brf"
    svg = f"/api/topics/{tid}/tactile/rate-laws-and-graphs-graph-1?format=svg"
    anon = TestClient(app)
    for url in (brf, svg):
        assert anon.get(url).status_code == 401
        assert anon.get(url, headers={"X-Saarthi-Session": "forged"}).status_code == 401
    # Flag off (production default): a genuine token in the preview header is still ignored.
    tok = TestClient(app).post("/api/auth/login", json=DEMO, headers=HDR).cookies.get(get_settings().cookie_name)
    assert tok
    for url in (brf, svg):
        assert TestClient(app).get(url, headers={"X-Saarthi-Session": tok}).status_code == 401
    monkeypatch.setattr(get_settings(), "allow_bearer_tokens", True)
    for url in (brf, svg):
        assert TestClient(app).get(url).status_code == 401
        assert TestClient(app).get(url, headers={"X-Saarthi-Session": "forged"}).status_code == 401


def test_downloads_with_preview_session_header(monkeypatch):
    from app.config import get_settings
    monkeypatch.setattr(get_settings(), "allow_bearer_tokens", True)
    tok = TestClient(app).post("/api/auth/login", json=DEMO, headers=HDR).json()["session_token"]
    c = TestClient(app)  # no cookies, like the preview proxy
    h = {"X-Saarthi-Session": tok, **HDR}
    tid = _topic_by_slug("rate-laws-and-graphs")
    import shutil
    if shutil.which("lou_translate"):
        r = c.get(f"/api/topics/{tid}/braille?format=brf", headers=h)
        assert r.status_code == 200, f"BRF download failed: {r.status_code} {r.text}"
        assert r.headers["content-type"] == "application/octet-stream"
        assert r.headers["content-disposition"].startswith("attachment;") and r.headers["content-disposition"].endswith('.brf"')
        assert r.content and all(32 <= b < 127 or b in (10, 12, 13) for b in r.content)  # North American ASCII braille
        listing = c.get(f"/api/topics/{tid}/tactile", headers=h)
        assert listing.status_code == 200, f"Tactile list failed: {listing.status_code} {listing.text}"
        graphic_id = listing.json()["graphics"][0]["id"]
        r = c.get(f"/api/topics/{tid}/tactile/{graphic_id}?format=svg", headers=h)
        assert r.status_code == 200, f"SVG download failed for {graphic_id}: {r.status_code} {r.text}"
        assert r.headers["content-type"].startswith("image/svg+xml")
        assert r.headers["content-disposition"] == f'attachment; filename="{graphic_id}.svg"'
        import xml.etree.ElementTree as ET
        assert ET.fromstring(r.content).tag.endswith("svg")
    else:
        assert c.get(f"/api/topics/{tid}/braille?format=brf", headers=h).status_code == 503
        assert c.get(f"/api/topics/{tid}/tactile", headers=h).status_code == 503


def test_preview_header_keeps_student_data_isolated(monkeypatch):
    from app.config import get_settings
    monkeypatch.setattr(get_settings(), "allow_bearer_tokens", True)
    other = TestClient(app).post(
        "/api/auth/register", json={"email": "iso.preview@example.com", "password": "longenough1", "display_name": "Iso P"}, headers=HDR,
    ).json()["session_token"]
    demo = TestClient(app).post("/api/auth/login", json=DEMO, headers=HDR).json()["session_token"]
    tid = _topic_by_slug("rate-laws-and-graphs")
    c = TestClient(app)
    assert c.post(f"/api/progress/topics/{tid}/complete", headers={"X-Saarthi-Session": demo, **HDR}).status_code == 200
    me = c.get("/api/auth/me", headers={"X-Saarthi-Session": other}).json()
    assert me["email"] == "iso.preview@example.com"
    p = c.get("/api/progress", headers={"X-Saarthi-Session": other}).json()
    assert p["topics_started"] == 0 and p["topics_completed"] == 0
    # Student tokens never reach reviewer-only data.
    assert c.get("/api/review/topics", headers={"X-Saarthi-Session": other}).status_code == 403


def test_concurrent_registration_with_same_email_never_returns_500():
    import threading

    from fastapi.testclient import TestClient

    from app.main import app

    body = {"email": "Race.Student@example.com", "password": "race-password-1", "display_name": "Race", "class_level": 11}
    codes: list[int] = []

    def go(email: str):
        r = TestClient(app).post("/api/auth/register", json={**body, "email": email}, headers={"X-Requested-With": "saarthi"})
        codes.append(r.status_code)

    threads = [threading.Thread(target=go, args=(e,)) for e in ["Race.Student@example.com", "race.student@example.com"] * 3]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert sorted(codes) == [201, 409, 409, 409, 409, 409]


def test_registration_is_rate_limited_per_client_address(client, monkeypatch):
    from app.config import get_settings

    monkeypatch.setattr(get_settings(), "register_max_per_ip_per_hour", 2)
    hdr = {"X-Requested-With": "saarthi"}
    for i in range(2):
        r = client.post("/api/auth/register", json={"email": f"limit{i}@example.com", "password": "limit-password-1", "display_name": "L", "class_level": 12}, headers=hdr)
        assert r.status_code == 201, r.text
    r = client.post("/api/auth/register", json={"email": "limit9@example.com", "password": "limit-password-1", "display_name": "L", "class_level": 12}, headers=hdr)
    assert r.status_code == 429
    assert r.headers["Retry-After"] == "3600"
    assert "wait an hour" in r.json()["detail"]


def test_test_suite_refuses_non_test_databases():
    import pytest

    from tests.conftest import _assert_test_database

    with pytest.raises(RuntimeError, match="must end with '_test'"):
        _assert_test_database("postgresql+psycopg://saarthi:pw@db.example.com:5432/saarthi")
    _assert_test_database("postgresql+psycopg://saarthi:pw@localhost:5432/saarthi_test")
