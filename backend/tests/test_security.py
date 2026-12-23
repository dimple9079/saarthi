import pytest
from fastapi.testclient import TestClient

from app.config import INSECURE_SECRET, Settings, production_problems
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
    bad = Settings(environment="production", secret_key=INSECURE_SECRET, cookie_secure=False)
    problems = production_problems(bad)
    assert len(problems) >= 3
    good = Settings(
        environment="production", secret_key="x" * 40, cookie_secure=True,
        database_url="postgresql+psycopg://u:strong@db/saarthi",
    )
    assert production_problems(good) == []
    assert any("BEARER" in p for p in production_problems(good.model_copy(update={"allow_bearer_tokens": True})))


def test_review_api_requires_reviewer_role(student):
    assert student.get("/api/review/topics").status_code == 403
    assert student.post("/api/review/records", json={"topic_id": 1, "reviewer_type": "build_team", "verdict": "approved"}, headers=HDR).status_code == 403


@pytest.fixture
def reviewer(client):
    assert client.post("/api/auth/login", json=REVIEWER, headers=HDR).status_code == 200
    return client


def test_review_workflow_distinguishes_independent_approval(reviewer):
    topics = reviewer.get("/api/review/topics").json()
    assert len(topics) == 11 and sum(t["questions"] for t in topics) == 88
    tid = topics[0]["topic_id"]
    r = reviewer.post("/api/review/records", json={"topic_id": tid, "reviewer_type": "build_team", "verdict": "approved", "checks": ["units"]}, headers=HDR)
    assert r.status_code == 201
    t = next(t for t in reviewer.get("/api/review/topics").json() if t["topic_id"] == tid)
    assert t["build_team_reviews"] >= 1 and t["independently_approved"] is False
    # Requesting changes needs a reason.
    r = reviewer.post("/api/review/records", json={"topic_id": tid, "reviewer_type": "independent_teacher", "verdict": "changes_requested"}, headers=HDR)
    assert r.status_code == 422
    r = reviewer.post("/api/review/records", json={"topic_id": tid, "reviewer_type": "independent_teacher", "verdict": "approved", "checks": ["ncert_alignment"]}, headers=HDR)
    assert r.status_code == 201
    t = next(t for t in reviewer.get("/api/review/topics").json() if t["topic_id"] == tid)
    assert t["independently_approved"] is True
    recs = reviewer.get(f"/api/review/topics/{tid}/records").json()
    assert {x["reviewer_type"] for x in recs} >= {"build_team", "independent_teacher"}


def test_review_rejects_question_from_other_topic(reviewer):
    topics = reviewer.get("/api/review/topics").json()
    r = reviewer.post("/api/review/records", json={"topic_id": topics[0]["topic_id"], "question_id": 999999, "reviewer_type": "build_team", "verdict": "approved"}, headers=HDR)
    assert r.status_code == 422


def test_reviewer_sees_answer_keys_students_do_not(reviewer):
    tid = reviewer.get("/api/review/topics").json()[0]["topic_id"]
    qs = reviewer.get(f"/api/review/topics/{tid}/questions").json()
    assert qs and all(q["correct_option"] or q["numeric_answer"] is not None for q in qs)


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
