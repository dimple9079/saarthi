from sqlalchemy import delete, select

from app.config import get_settings
from app.content_access import approved_content, approved_questions
from app.db import SessionLocal
from app.models import ContentReview, ContentStatus, Question, TopicContent
from conftest import HDR, REVIEWER

LESSON_CHECKS = ["ncert_alignment", "terminology", "equations", "spoken_maths", "braille_maths"]
QUESTION_CHECKS = ["ncert_alignment", "terminology", "calculations", "units", "equations", "answer_key", "difficulty"]


def test_reviewer_cannot_self_claim_independent_teacher(client):
    assert client.post("/api/auth/login", json=REVIEWER, headers=HDR).status_code == 200
    topic = next(t for t in client.get("/api/review/topics").json() if t["content_language"] == "en")
    response = client.post(
        "/api/review/records",
        json={
            "topic_id": topic["topic_id"],
            "reviewer_type": "independent_teacher",
            "verdict": "approved",
            "checks": ["ncert_alignment"],
        },
        headers=HDR,
    )
    assert response.status_code == 201
    assert response.json()["reviewer_type"] == "build_team"
    summary = next(
        item for item in client.get("/api/review/topics").json()
        if item["topic_id"] == topic["topic_id"]
    )
    assert summary["independently_approved"] is False


def test_allowlisted_reviewer_identity_is_assigned_server_side(client, monkeypatch):
    assert client.post("/api/auth/login", json=REVIEWER, headers=HDR).status_code == 200
    monkeypatch.setenv("SAARTHI_INDEPENDENT_REVIEWER_EMAILS", " demo.reviewer@saarthi.app ")
    monkeypatch.setenv("SAARTHI_INDEPENDENT_REVIEWER_SUBJECTS", "demo.reviewer@saarthi.app:physics|mathematics|chemistry|biology")
    get_settings.cache_clear()
    try:
        english_topics = [t for t in client.get("/api/review/topics").json() if t["content_language"] == "en"]
        topic = english_topics[1]
        response = client.post(
            "/api/review/records",
            json={
                "topic_id": topic["topic_id"],
                "reviewer_type": "independent_teacher",
                "verdict": "approved",
                "checks": LESSON_CHECKS,
            },
            headers=HDR,
        )
        assert response.status_code == 201, response.text
        assert response.json()["reviewer_type"] == "independent_teacher"
        assert response.json()["content_language"] == "en"
        assert response.json()["content_version"] == 1
        assert response.json()["content_id"] is not None
    finally:
        get_settings.cache_clear()

def test_question_review_records_exact_question_version(client):
    assert client.post("/api/auth/login", json=REVIEWER, headers=HDR).status_code == 200
    topic = next(t for t in client.get("/api/review/topics").json() if t["content_language"] == "en")
    questions = client.get(f"/api/review/topics/{topic['topic_id']}/questions").json()
    question = questions[0]
    response = client.post(
        "/api/review/records",
        json={
            "topic_id": topic["topic_id"],
            "question_id": question["id"],
            "verdict": "approved",
            "checks": ["answer_key"],
        },
        headers=HDR,
    )
    assert response.status_code == 201, response.text
    assert response.json()["question_version"] == 1
    assert response.json()["content_id"] is None

def test_new_content_version_requires_independent_release(client, monkeypatch):
    assert client.post("/api/auth/login", json=REVIEWER, headers=HDR).status_code == 200
    content_id = question_id = None
    with SessionLocal() as db:
        base_question = db.scalars(
            select(Question).where(Question.status == ContentStatus.approved).order_by(Question.id)
        ).first()
        base_lesson = db.scalars(
            select(TopicContent).where(
                TopicContent.topic_id == base_question.topic_id,
                TopicContent.language == "en",
                TopicContent.status == ContentStatus.approved,
            ).order_by(TopicContent.version.desc())
        ).first()
        lesson_v2 = TopicContent(
            topic_id=base_lesson.topic_id,
            language=base_lesson.language,
            version=base_lesson.version + 1,
            status=ContentStatus.review,
            body={**base_lesson.body, "summary": "Review-only version two"},
            sources=base_lesson.sources,
            authored_by=base_lesson.authored_by,
            review_notes="Test-only new version.",
        )
        question_v2 = Question(
            topic_id=base_question.topic_id,
            kind=base_question.kind,
            qtype=base_question.qtype,
            slug=base_question.slug,
            order=base_question.order,
            language=base_question.language,
            version=base_question.version + 1,
            status=ContentStatus.review,
            prompt=f"{base_question.prompt} Updated version.",
            options=base_question.options,
            accepted_answers=base_question.accepted_answers,
            correct_option=base_question.correct_option,
            numeric_answer=base_question.numeric_answer,
            tolerance=base_question.tolerance,
            unit=base_question.unit,
            explanation=base_question.explanation,
            source_note=base_question.source_note,
        )
        db.add_all([lesson_v2, question_v2])
        db.flush()
        content_id, question_id = lesson_v2.id, question_v2.id
        topic_id = base_lesson.topic_id
        question_slug = base_question.slug
        question_kind = base_question.kind
        db.commit()

    try:
        # The demo reviewer is build-team by default. An "approved" verdict records its review,
        # but cannot publish either new version.
        lesson_review = client.post(
            "/api/review/records",
            json={"topic_id": topic_id, "content_language": "en", "verdict": "approved"},
            headers=HDR,
        )
        assert lesson_review.status_code == 201, lesson_review.text
        assert lesson_review.json()["reviewer_type"] == "build_team"
        question_review = client.post(
            "/api/review/records",
            json={"topic_id": topic_id, "question_id": question_id, "content_language": "en", "verdict": "approved"},
            headers=HDR,
        )
        assert question_review.status_code == 201, question_review.text
        assert question_review.json()["reviewer_type"] == "build_team"

        with SessionLocal() as db:
            assert db.get(TopicContent, content_id).status == ContentStatus.review
            assert db.get(Question, question_id).status == ContentStatus.review
            assert approved_content(db, topic_id, "en").version == 1
            served = approved_questions(db, topic_id, question_kind)
            assert next(q for q in served if q.slug == question_slug).version == 1

        # Only the operator-allowlisted independent teacher account can release v2.
        monkeypatch.setenv("SAARTHI_INDEPENDENT_REVIEWER_EMAILS", "demo.reviewer@saarthi.app")
        monkeypatch.setenv("SAARTHI_INDEPENDENT_REVIEWER_SUBJECTS", "demo.reviewer@saarthi.app:physics|mathematics|chemistry|biology")
        get_settings.cache_clear()
        released_lesson = client.post(
            "/api/review/records",
            json={"topic_id": topic_id, "content_language": "en", "verdict": "approved", "checks": LESSON_CHECKS},
            headers=HDR,
        )
        assert released_lesson.status_code == 201, released_lesson.text
        assert released_lesson.json()["reviewer_type"] == "independent_teacher"
        released_question = client.post(
            "/api/review/records",
            json={"topic_id": topic_id, "question_id": question_id, "content_language": "en", "verdict": "approved", "checks": QUESTION_CHECKS},
            headers=HDR,
        )
        assert released_question.status_code == 201, released_question.text
        assert released_question.json()["reviewer_type"] == "independent_teacher"
        with SessionLocal() as db:
            assert approved_content(db, topic_id, "en").id == content_id
            served = approved_questions(db, topic_id, base_question.kind)
            assert next(q for q in served if q.slug == base_question.slug).id == question_id

        # A later independent rejection must withdraw the exact published versions.
        rejected_lesson = client.post(
            "/api/review/records",
            json={
                "topic_id": topic_id,
                "content_language": "en",
                "verdict": "rejected",
                "notes": "Independent review found a material academic error.",
            },
            headers=HDR,
        )
        assert rejected_lesson.status_code == 201, rejected_lesson.text
        rejected_question = client.post(
            "/api/review/records",
            json={
                "topic_id": topic_id,
                "question_id": question_id,
                "content_language": "en",
                "verdict": "rejected",
                "notes": "Answer key is incorrect.",
            },
            headers=HDR,
        )
        assert rejected_question.status_code == 201, rejected_question.text
        with SessionLocal() as db:
            assert db.get(TopicContent, content_id).status == ContentStatus.draft
            assert db.get(Question, question_id).status == ContentStatus.draft
            # The withdrawn versions are no longer student-facing; the previous approved
            # version remains the fallback until a corrected version is independently released.
            assert approved_content(db, topic_id, "en").version == base_lesson.version
            served = approved_questions(db, topic_id, question_kind)
            assert next(q for q in served if q.slug == question_slug).version == base_question.version
    finally:
        get_settings.cache_clear()
        if content_id is not None or question_id is not None:
            with SessionLocal() as db:
                db.execute(
                    delete(ContentReview).where(
                        (ContentReview.content_id == content_id) | (ContentReview.question_id == question_id)
                    )
                )
                if question_id is not None:
                    row = db.get(Question, question_id)
                    if row is not None:
                        db.delete(row)
                if content_id is not None:
                    row = db.get(TopicContent, content_id)
                    if row is not None:
                        db.delete(row)
                db.commit()

