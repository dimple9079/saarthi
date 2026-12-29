"""Shared academic-content queries and student publication gates.

approved_content() selects an approved lesson version; by itself it is NOT a student
publication check. Student-facing topic endpoints must also require
topic_has_approved_content() or membership in topic_ids_with_approved_content(), which
enforce that the parent chapter is published. Reviewer workflows may use approved_content()
directly to evaluate review-gated material. Do not query TopicContent directly elsewhere.
"""
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Availability, Chapter, ContentStatus, Topic, TopicContent


def approved_content(db: Session, topic_id: int, language: str) -> TopicContent | None:
    """Latest approved version of a topic lesson in a language, or None."""
    stmt = (
        select(TopicContent)
        .where(
            TopicContent.topic_id == topic_id,
            TopicContent.language == language,
            TopicContent.status == ContentStatus.approved,
        )
        .order_by(TopicContent.version.desc())
        .limit(1)
    )
    return db.scalars(stmt).first()


def latest_content(db: Session, topic_id: int, language: str) -> TopicContent | None:
    """Latest authored lesson version, including draft/review states, for reviewer workflows only."""
    stmt = (
        select(TopicContent)
        .where(TopicContent.topic_id == topic_id, TopicContent.language == language)
        .order_by(TopicContent.version.desc())
        .limit(1)
    )
    return db.scalars(stmt).first()


def approved_languages(db: Session, topic_id: int) -> list[str]:
    stmt = (
        select(TopicContent.language)
        .where(TopicContent.topic_id == topic_id, TopicContent.status == ContentStatus.approved)
        .distinct()
    )
    return sorted(db.scalars(stmt).all())


def topic_ids_with_approved_content(db: Session) -> set[int]:
    """Approved topics belonging to chapters currently published in the student curriculum."""
    stmt = (
        select(TopicContent.topic_id)
        .join(Topic, Topic.id == TopicContent.topic_id)
        .join(Chapter, Chapter.id == Topic.chapter_id)
        .where(TopicContent.status == ContentStatus.approved, Chapter.availability == Availability.available)
        .distinct()
    )
    return set(db.scalars(stmt).all())


def count_approved_topics(db: Session) -> int:
    stmt = (
        select(func.count(func.distinct(TopicContent.topic_id)))
        .join(Topic, Topic.id == TopicContent.topic_id)
        .join(Chapter, Chapter.id == Topic.chapter_id)
        .where(TopicContent.status == ContentStatus.approved, Chapter.availability == Availability.available)
    )
    return db.scalar(stmt) or 0


def topic_has_approved_content(db: Session, topic_id: int) -> bool:
    """Student access gate: approved lesson content AND a chapter published to students."""
    stmt = (
        select(TopicContent.id)
        .join(Topic, Topic.id == TopicContent.topic_id)
        .join(Chapter, Chapter.id == Topic.chapter_id)
        .where(
            TopicContent.topic_id == topic_id,
            TopicContent.status == ContentStatus.approved,
            Chapter.availability == Availability.available,
        )
        .limit(1)
    )
    return db.scalar(stmt) is not None


def latest_questions(db: Session, topic_id: int, kind, language: str = "en") -> list:
    """Latest authored question version per slug/language, regardless of publication status; reviewer-only."""
    from app.models import Question

    stmt = (
        select(Question)
        .where(
            Question.topic_id == topic_id,
            Question.kind == kind,
            Question.language == language,
        )
        .order_by(Question.order, Question.version.desc(), Question.id.desc())
    )
    latest: dict[str, Question] = {}
    for question in db.scalars(stmt).all():
        latest.setdefault(question.slug, question)
    return sorted(latest.values(), key=lambda q: (q.order, q.id))


def approved_questions(db: Session, topic_id: int, kind) -> list:
    """Return only the latest approved version of each logical question."""
    from app.models import Question

    stmt = (
        select(Question)
        .where(Question.topic_id == topic_id, Question.kind == kind, Question.status == ContentStatus.approved)
        .order_by(Question.order, Question.version.desc(), Question.id.desc())
    )
    latest: dict[tuple[str, str], Question] = {}
    for question in db.scalars(stmt).all():
        latest.setdefault((question.slug, question.language), question)
    return sorted(latest.values(), key=lambda q: (q.order, q.id))


def approved_corpus(db: Session, language: str = "en") -> list[TopicContent]:
    """All latest approved lesson versions in a language: the ONLY material AI retrieval may use."""
    rows = db.scalars(
        select(TopicContent)
        .join(Topic, Topic.id == TopicContent.topic_id)
        .join(Chapter, Chapter.id == Topic.chapter_id)
        .where(
            TopicContent.language == language,
            TopicContent.status == ContentStatus.approved,
            Chapter.availability == Availability.available,
        )
        .order_by(TopicContent.topic_id, TopicContent.version.desc())
    ).all()
    latest: dict[int, TopicContent] = {}
    for r in rows:
        latest.setdefault(r.topic_id, r)
    return list(latest.values())
