"""The single gate through which academic content is read for students and AI retrieval.

Every student-facing or retrieval query MUST go through these helpers so that only
APPROVED content can ever be returned. Do not query TopicContent directly elsewhere.
"""
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import ContentStatus, TopicContent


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


def approved_languages(db: Session, topic_id: int) -> list[str]:
    stmt = (
        select(TopicContent.language)
        .where(TopicContent.topic_id == topic_id, TopicContent.status == ContentStatus.approved)
        .distinct()
    )
    return sorted(db.scalars(stmt).all())


def topic_ids_with_approved_content(db: Session) -> set[int]:
    stmt = select(TopicContent.topic_id).where(TopicContent.status == ContentStatus.approved).distinct()
    return set(db.scalars(stmt).all())


def count_approved_topics(db: Session) -> int:
    stmt = select(func.count(func.distinct(TopicContent.topic_id))).where(
        TopicContent.status == ContentStatus.approved
    )
    return db.scalar(stmt) or 0
