from sqlalchemy import select

from app.db import SessionLocal
from app.models import ContentStatus, Question, QuestionKind, Topic, TopicContent
from app.seed import run as seed_run
from app.seed.run import CONTENT_VERSION, upsert_content, upsert_questions
from app.content_access import approved_content, approved_questions, latest_content, latest_questions


def test_approved_lesson_cannot_be_overwritten_in_place():
    with SessionLocal() as db:
        row = db.scalars(select(TopicContent).where(TopicContent.status == ContentStatus.approved)).first()
        topic = db.get(Topic, row.topic_id)
        original_body = row.body
        changed_body = {**original_body, "summary": "Unauthorized replacement"}
        try:
            try:
                upsert_content(
                    db, topic, row.language, changed_body, row.sources,
                    ContentStatus.approved, row.review_notes,
                )
            except ValueError as exc:
                assert "immutable" in str(exc)
            else:
                raise AssertionError("Approved lesson was silently overwritten.")
            db.rollback()
            unchanged = db.get(TopicContent, row.id)
            assert unchanged.body == original_body
        finally:
            db.rollback()


def test_approved_question_cannot_be_overwritten_in_place():
    with SessionLocal() as db:
        row = db.scalars(select(Question).where(Question.status == ContentStatus.approved)).first()
        original_prompt = row.prompt
        payload = {
            "slug": row.slug,
            "qtype": row.qtype.value,
            "prompt": "Unauthorized replacement",
            "options": row.options,
            "accepted_answers": row.accepted_answers,
            "correct_option": row.correct_option,
            "numeric_answer": row.numeric_answer,
            "tolerance": row.tolerance,
            "unit": row.unit,
            "explanation": row.explanation,
        }
        try:
            try:
                upsert_questions(db, db.get(Topic, row.topic_id), {row.kind.value: [payload]}, "test")
            except ValueError as exc:
                assert "immutable" in str(exc)
            else:
                raise AssertionError("Approved question was silently overwritten.")
            db.rollback()
            assert db.get(Question, row.id).prompt == original_prompt
        finally:
            db.rollback()


def test_only_latest_approved_question_version_is_served():
    with SessionLocal() as db:
        original = db.scalars(select(Question).where(Question.status == ContentStatus.approved)).first()
        newer = Question(
            topic_id=original.topic_id,
            kind=original.kind,
            qtype=original.qtype,
            slug=original.slug,
            order=original.order,
            language=original.language,
            version=original.version + 1,
            status=ContentStatus.approved,
            prompt="New reviewed version",
            options=original.options,
            accepted_answers=original.accepted_answers,
            correct_option=original.correct_option,
            numeric_answer=original.numeric_answer,
            tolerance=original.tolerance,
            unit=original.unit,
            explanation=original.explanation,
            source_note=original.source_note,
        )
        db.add(newer)
        db.flush()
        try:
            served = approved_questions(db, original.topic_id, original.kind)
            matching = [q for q in served if q.slug == original.slug and q.language == original.language]
            assert len(matching) == 1
            assert matching[0].version == original.version + 1
            assert matching[0].prompt == "New reviewed version"
        finally:
            db.rollback()

def test_new_seed_version_enters_review_and_does_not_replace_live_content(monkeypatch):
    with SessionLocal() as db:
        base_question = db.scalars(
            select(Question).where(Question.status == ContentStatus.approved).order_by(Question.id)
        ).first()
        base_lesson = approved_content(db, base_question.topic_id, "en")
        topic = db.get(Topic, base_question.topic_id)
        original_prompt = base_question.prompt
        monkeypatch.setattr(seed_run, "CONTENT_VERSION", base_lesson.version + 1)
        body = {**base_lesson.body, "summary": "Version waiting for independent review"}
        lesson_status = upsert_content(
            db, topic, "en", body, base_lesson.sources,
            ContentStatus.approved, "Test-only version pending review.",
        )
        question_payload = {
            "slug": base_question.slug,
            "qtype": base_question.qtype.value,
            "prompt": f"{original_prompt} Updated version.",
            "options": base_question.options,
            "accepted_answers": base_question.accepted_answers,
            "correct_option": base_question.correct_option,
            "numeric_answer": base_question.numeric_answer,
            "tolerance": base_question.tolerance,
            "unit": base_question.unit,
            "explanation": base_question.explanation,
        }
        upsert_questions(
            db, topic, {base_question.kind.value: [question_payload]}, "test_version_module"
        )
        db.flush()
        assert lesson_status == ContentStatus.review
        latest_lesson = latest_content(db, topic.id, "en")
        assert latest_lesson.version == base_lesson.version + 1
        assert latest_lesson.status == ContentStatus.review
        assert approved_content(db, topic.id, "en").version == base_lesson.version
        latest_q = next(
            q for q in latest_questions(db, topic.id, base_question.kind, "en")
            if q.slug == base_question.slug
        )
        assert latest_q.version == base_question.version + 1
        assert latest_q.status == ContentStatus.review
        served_q = next(
            q for q in approved_questions(db, topic.id, base_question.kind)
            if q.slug == base_question.slug
        )
        assert served_q.version == base_question.version
        db.rollback()

