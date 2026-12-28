from sqlalchemy import select

from app.content_access import approved_content
from app.db import SessionLocal
from app.models import ContentStatus, Topic, TopicContent
from tests.conftest import DEMO, HDR


def test_health_reads_database(client):
    assert client.get("/api/health").json() == {"status": "ok", "database": "ok", "schema": "ok"}


def test_health_reports_not_ready_when_schema_is_behind_or_database_is_down(client, monkeypatch):
    import app.main as main

    monkeypatch.setattr(main, "_SCHEMA_HEADS", {"a_newer_revision"})
    r = client.get("/api/health")
    assert r.status_code == 503
    assert r.json() == {"status": "unavailable", "database": "ok", "schema": "outdated"}
    monkeypatch.undo()

    class Down:
        def connect(self):
            raise OSError("connection refused")

    monkeypatch.setattr(main, "engine", Down())
    r = client.get("/api/health")
    assert r.status_code == 503
    assert r.json()["database"] == "error"


def test_login_rejects_bad_password(client):
    r = client.post("/api/auth/login", json={**DEMO, "password": "wrong"}, headers=HDR)
    assert r.status_code == 401


def test_unknown_email_same_error(client):
    r = client.post("/api/auth/login", json={"email": "nobody@x.org", "password": "x"}, headers=HDR)
    assert r.status_code == 401 and r.json()["detail"] == "Email or password is incorrect."


def test_csrf_header_required(client):
    r = client.post("/api/auth/login", json=DEMO)
    assert r.status_code == 403


def test_protected_endpoints_require_login(client):
    for path in ["/api/auth/me", "/api/curriculum", "/api/curriculum/11/physics", "/api/chapters/1", "/api/topics/1", "/api/progress"]:
        assert client.get(path).status_code == 401, path


def test_tampered_token_rejected(client):
    client.cookies.set("saarthi_session", "abc.def.ghi")
    assert client.get("/api/auth/me").status_code == 401


def test_session_cookie_is_httponly(client):
    r = client.post("/api/auth/login", json=DEMO, headers=HDR)
    assert "httponly" in r.headers["set-cookie"].lower()


def test_register_cannot_become_reviewer(client):
    r = client.post(
        "/api/auth/register",
        json={"email": "new.student@example.com", "password": "longenough1", "display_name": "New", "role": "reviewer"},
        headers=HDR,
    )
    assert r.status_code == 201 and r.json()["role"] == "student"
    assert client.post("/api/auth/register", json={"email": "NEW.student@example.com", "password": "longenough1", "display_name": "x"}, headers=HDR).status_code == 409


def test_curriculum_overview_from_db(student):
    data = student.get("/api/curriculum").json()
    levels = {c["class_level"]: {s["slug"]: s for s in c["subjects"]} for c in data}
    assert levels[11]["physics"]["total_chapters"] == 14
    assert levels[11]["physics"]["available_chapters"] == 1
    for subj in ["physics", "chemistry", "mathematics", "biology"]:
        assert levels[12][subj]["available_chapters"] == (1 if subj != "physics" else 0)


def _chapter(student, level, subject, title):
    chapters = student.get(f"/api/curriculum/{level}/{subject}").json()["chapters"]
    return next(c for c in chapters if c["title"] == title)


def test_navigation_class_subject_chapter_topic(student):
    ch = _chapter(student, 11, "physics", "Motion in a Straight Line")
    assert ch["availability"] == "available" and ch["available_topic_count"] == 5
    detail = student.get(f"/api/chapters/{ch['id']}").json()
    assert [t["title"] for t in detail["topics"]] == [
        "Position and displacement", "Speed and velocity", "Acceleration", "Equations of motion", "Motion graphs",
    ]
    other = _chapter(student, 11, "physics", "Laws of Motion")
    assert other["availability"] == "coming_soon" and other["topic_count"] == 0


def test_all_eleven_topics_load_content(student):
    showcase = [
        (11, "physics", "Motion in a Straight Line", 5),
        (12, "biology", "Principles of Inheritance and Variation", 2),
        (12, "mathematics", "Matrices and Determinants", 2),
        (12, "chemistry", "Electrochemistry", 2),
    ]
    total = 0
    for level, subj, title, n in showcase:
        ch = _chapter(student, level, subj, title)
        topics = student.get(f"/api/chapters/{ch['id']}").json()["topics"]
        assert len(topics) == n
        for t in topics:
            d = student.get(f"/api/topics/{t['id']}").json()
            assert d["lesson"]["status"] == "approved"
            assert len(d["lesson"]["body"]["sections"]) >= 5
            assert d["lesson"]["sources"] and all(s["url"] for s in d["lesson"]["sources"])
            total += 1
    assert total == 11


def test_assessment_draft_is_private_and_restorable(student):
    assessment = student.get("/api/topics/1/assessment")
    assert assessment.status_code == 200
    question_id = assessment.json()["questions"][0]["id"]
    saved = student.put("/api/topics/1/assessment/draft", json={"answers": {question_id: "A"}}, headers=HDR)
    assert saved.status_code == 200 and saved.json()["version"] == 1
    restored = student.get("/api/topics/1/assessment/draft")
    assert restored.status_code == 200
    assert str(question_id) in restored.json()["answers"] or restored.json()["answers"].get(str(question_id)) == "A"
    conflict = student.put("/api/topics/1/assessment/draft", json={"answers": {}, "expected_version": 0}, headers=HDR)
    assert conflict.status_code == 409
    updated = student.put(
        "/api/topics/1/assessment/draft",
        json={"answers": {question_id: "B"}, "expected_version": restored.json()["version"]},
        headers=HDR,
    )
    assert updated.status_code == 200 and updated.json()["version"] == 2
    stale = student.put(
        "/api/topics/1/assessment/draft",
        json={"answers": {question_id: "A"}, "expected_version": restored.json()["version"]},
        headers=HDR,
    )
    assert stale.status_code == 409


def test_assessment_submission_key_prevents_duplicate_attempts(student):
    submission_key = "550e8400-e29b-41d4-a716-446655440000"
    payload = {"answers": {}, "submission_key": submission_key}
    first = student.post("/api/topics/1/assessment", json=payload, headers=HDR)
    retry = student.post("/api/topics/1/assessment", json=payload, headers=HDR)
    assert first.status_code == 201
    assert retry.status_code == 201 and retry.json()["id"] == first.json()["id"]
    attempts = student.get("/api/topics/1/assessment").json()["attempts"]
    assert len([a for a in attempts if a["id"] == first.json()["id"]]) == 1


def test_every_approved_record_has_provenance():
    with SessionLocal() as db:
        rows = db.scalars(select(TopicContent).where(TopicContent.status == ContentStatus.approved)).all()
        assert len(rows) == 11
        for r in rows:
            assert r.sources and all(s.get("title") and s.get("publisher") and s.get("url") for s in r.sources)
            assert r.reviewed_by and r.reviewed_at and r.version >= 1


def test_unapproved_hindi_draft_never_served(student):
    ch = _chapter(student, 11, "physics", "Motion in a Straight Line")
    topic_id = student.get(f"/api/chapters/{ch['id']}").json()["topics"][0]["id"]
    d = student.get(f"/api/topics/{topic_id}?lang=hi").json()
    assert d["lesson"]["language"] == "en" and d["language_fallback"] is True
    assert d["available_languages"] == ["en"]
    with SessionLocal() as db:
        assert approved_content(db, topic_id, "hi") is None
        assert db.scalars(select(TopicContent).where(TopicContent.topic_id == topic_id, TopicContent.language == "hi")).first().status == ContentStatus.review


def test_topic_without_approved_content_is_hidden(student):
    with SessionLocal() as db:
        topic = db.scalars(select(Topic).where(Topic.slug == "acceleration")).first()
        row = db.scalars(select(TopicContent).where(TopicContent.topic_id == topic.id)).first()
        row.status = ContentStatus.draft
        db.commit()
        try:
            assert student.get(f"/api/topics/{topic.id}").status_code == 404
            ch = student.get(f"/api/chapters/{topic.chapter_id}").json()
            t = next(x for x in ch["topics"] if x["id"] == topic.id)
            assert t["availability"] == "under_development"
        finally:
            row.status = ContentStatus.approved
            db.commit()


def test_progress_persists_across_sessions(client):
    client.post("/api/auth/login", json=DEMO, headers=HDR)
    ch = _chapter(client, 11, "physics", "Motion in a Straight Line")
    tid = client.get(f"/api/chapters/{ch['id']}").json()["topics"][1]["id"]
    client.get(f"/api/topics/{tid}")
    assert client.post(f"/api/progress/topics/{tid}/complete", headers=HDR).status_code == 200
    client.post("/api/auth/logout", headers=HDR)
    client.cookies.clear()
    assert client.get("/api/progress").status_code == 401
    client.post("/api/auth/login", json=DEMO, headers=HDR)
    p = client.get("/api/progress").json()
    assert p["topics_completed"] >= 1 and p["available_topics"] == 11
    assert any(r["topic_id"] == tid and r["lesson_status"] == "completed" for r in p["recent"])


def test_progress_is_per_user(client):
    client.post("/api/auth/register", json={"email": "iso@example.com", "password": "longenough1", "display_name": "Iso"}, headers=HDR)
    assert client.get("/api/progress").json()["topics_started"] == 0


def test_preferences_validation(student):
    assert student.patch("/api/auth/me", json={"content_language": "fr"}, headers=HDR).status_code == 422
    r = student.patch("/api/auth/me", json={"explanation_language": "hinglish"}, headers=HDR)
    assert r.json()["explanation_language"] == "hinglish"
    student.patch("/api/auth/me", json={"explanation_language": "en"}, headers=HDR)


def test_invalid_ids_404(student):
    assert student.get("/api/topics/999999").status_code == 404
    assert student.get("/api/curriculum/10/physics").status_code == 404
    assert student.get("/api/curriculum/11/astrology").status_code == 404
    assert student.post("/api/progress/topics/999999/complete", headers=HDR).status_code == 404


def test_build_team_academic_check_passes():
    import subprocess, sys, os
    r = subprocess.run([sys.executable, "scripts/academic_check.py"], capture_output=True, text=True,
                       env={**os.environ, "PYTHONPATH": "."}, cwd=os.path.join(os.path.dirname(__file__), ".."))
    assert r.returncode == 0, r.stdout + r.stderr
    assert "questions checked: 88; topics: 11; problems: 0" in r.stdout
