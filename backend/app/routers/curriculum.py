from datetime import UTC, datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.content_access import (
    approved_questions,
    approved_content,
    approved_languages,
    topic_ids_with_approved_content,
)
from app.curriculum_readiness import (
    ChapterReadiness,
    CurriculumIntegrityReport,
    build_curriculum_readiness,
)
from app.db import get_db
from app.deps import require_student
from app.models import Availability, Chapter, QuestionKind, Subject, Topic, TopicProgress, User
from app.schemas import (
    ChapterBrief,
    ChapterDetail,
    ClassSummary,
    LessonOut,
    SubjectChapters,
    SubjectSummary,
    TopicBrief,
    TopicDetail,
    TopicNav,
)

router = APIRouter(prefix="/api", tags=["curriculum"])

CLASS_LEVELS = (11, 12)


def _topic_availability(topic: Topic, approved_ids: set[int], chapter_availability: Availability) -> str:
    # A partially approved topic remains hidden while its review-gated chapter is unpublished.
    if chapter_availability != Availability.available:
        return chapter_availability.value
    # Availability is derived from approved content, never from a stored flag alone.
    if topic.id in approved_ids:
        return Availability.available.value
    if topic.availability == Availability.available:
        return Availability.under_development.value
    return topic.availability.value


def _chapter_availability(ch: Chapter, approved_ids: set[int]) -> str:
    # An explicitly archived/coming-soon chapter stays out of the active showcase even if
    # an older approved lesson remains in the database. Content is retained, not deleted.
    if ch.availability != Availability.available:
        return ch.availability.value
    if any(t.id in approved_ids for t in ch.topics):
        return Availability.available.value
    return Availability.under_development.value


def _progress_map(db: Session, user: User) -> dict[int, str]:
    rows = db.scalars(select(TopicProgress).where(TopicProgress.user_id == user.id)).all()
    return {r.topic_id: r.lesson_status for r in rows}


def _chapter_brief(ch: Chapter, approved_ids: set[int], progress: dict[int, str]) -> dict:
    return dict(
        id=ch.id,
        number=ch.number,
        title=ch.title,
        title_hi=ch.title_hi,
        unit_label=ch.unit_label,
        textbook_reference=ch.textbook_reference,
        availability=_chapter_availability(ch, approved_ids),
        topic_count=len(ch.topics),
        available_topic_count=sum(1 for t in ch.topics if ch.availability == Availability.available and t.id in approved_ids),
        completed_topic_count=sum(1 for t in ch.topics if progress.get(t.id) == "completed"),
    )


def _subject_summary(subject: Subject, chapters: list[Chapter], approved_ids: set[int]) -> SubjectSummary:
    return SubjectSummary(
        slug=subject.slug,
        name=subject.name,
        name_hi=subject.name_hi,
        total_chapters=len(chapters),
        available_chapters=sum(
            1 for c in chapters if _chapter_availability(c, approved_ids) == Availability.available.value
        ),
    )


@router.get("/curriculum/readiness", response_model=CurriculumIntegrityReport)
def curriculum_readiness(db: Session = Depends(get_db), _: User = Depends(require_student)):
    """Evidence-based readiness and content-quality report across all CBSE Class XI-XII chapters."""
    return build_curriculum_readiness(db)


@router.get("/curriculum/readiness/{chapter_id}", response_model=ChapterReadiness)
def chapter_readiness(chapter_id: int, db: Session = Depends(get_db), _: User = Depends(require_student)):
    report = build_curriculum_readiness(db)
    found = next((c for c in report.chapters if c.chapter_id == chapter_id), None)
    if found is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Chapter not found.")
    return found


@router.get("/curriculum", response_model=list[ClassSummary])
def curriculum_overview(db: Session = Depends(get_db), _: User = Depends(require_student)):
    approved_ids = topic_ids_with_approved_content(db)
    subjects = db.scalars(
        select(Subject).options(selectinload(Subject.chapters).selectinload(Chapter.topics)).order_by(Subject.sort_order)
    ).all()
    out = []
    for level in CLASS_LEVELS:
        out.append(
            ClassSummary(
                class_level=level,
                subjects=[
                    _subject_summary(s, [c for c in s.chapters if c.class_level == level], approved_ids)
                    for s in subjects
                ],
            )
        )
    return out


@router.get("/curriculum/{class_level}/{subject_slug}", response_model=SubjectChapters)
def subject_chapters(
    class_level: int, subject_slug: str, db: Session = Depends(get_db), user: User = Depends(require_student)
):
    if class_level not in CLASS_LEVELS:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Class not found.")
    subject = db.scalars(select(Subject).where(Subject.slug == subject_slug)).first()
    if subject is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Subject not found.")
    chapters = db.scalars(
        select(Chapter)
        .where(Chapter.subject_id == subject.id, Chapter.class_level == class_level)
        .options(selectinload(Chapter.topics))
        .order_by(Chapter.number)
    ).all()
    approved_ids = topic_ids_with_approved_content(db)
    progress = _progress_map(db, user)
    return SubjectChapters(
        class_level=class_level,
        subject=_subject_summary(subject, list(chapters), approved_ids),
        chapters=[ChapterBrief(**_chapter_brief(c, approved_ids, progress)) for c in chapters],
    )


@router.get("/chapters/{chapter_id}", response_model=ChapterDetail)
def chapter_detail(chapter_id: int, db: Session = Depends(get_db), user: User = Depends(require_student)):
    ch = db.scalars(
        select(Chapter)
        .where(Chapter.id == chapter_id)
        .options(selectinload(Chapter.topics), selectinload(Chapter.subject))
    ).first()
    if ch is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Chapter not found.")
    approved_ids = topic_ids_with_approved_content(db)
    progress = _progress_map(db, user)
    return ChapterDetail(
        **_chapter_brief(ch, approved_ids, progress),
        subject_slug=ch.subject.slug,
        subject_name=ch.subject.name,
        class_level=ch.class_level,
        summary=ch.summary,
        syllabus_session=ch.syllabus_session,
        topics=[
            TopicBrief(
                id=t.id,
                order=t.order,
                title=t.title,
                title_hi=t.title_hi,
                availability=_topic_availability(t, approved_ids, ch.availability),
                lesson_status=progress.get(t.id),
            )
            for t in ch.topics
        ],
    )


class AvailableTopic(BaseModel):
    id: int
    title: str
    title_hi: str | None
    chapter_id: int
    chapter_title: str
    subject_slug: str
    class_level: int


@router.get("/available-topics", response_model=list[AvailableTopic])
def available_topics(db: Session = Depends(get_db), user: User = Depends(require_student)):
    """Topics with approved content, used to resolve spoken or typed 'open topic' commands."""
    ids = topic_ids_with_approved_content(db)
    topics = db.scalars(
        select(Topic).join(Chapter, Topic.chapter_id == Chapter.id).where(
            Topic.id.in_(ids), Chapter.availability == Availability.available
        ).options(selectinload(Topic.chapter).selectinload(Chapter.subject)).order_by(Topic.id)
    ).all()
    return [
        AvailableTopic(id=t.id, title=t.title, title_hi=t.title_hi, chapter_id=t.chapter_id, chapter_title=t.chapter.title,
                       subject_slug=t.chapter.subject.slug, class_level=t.chapter.class_level)
        for t in topics
    ]


@router.get("/topics/{topic_id}", response_model=TopicDetail)
def topic_detail(
    topic_id: int,
    lang: Literal["en", "hi"] | None = Query(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(require_student),
):
    topic = db.scalars(
        select(Topic)
        .where(Topic.id == topic_id)
        .options(selectinload(Topic.chapter).selectinload(Chapter.subject), selectinload(Topic.chapter).selectinload(Chapter.topics))
    ).first()
    if topic is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Topic not found.")

    approved_ids = topic_ids_with_approved_content(db)
    if topic.id not in approved_ids:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "This topic is not published to students yet.")

    requested = lang or user.content_language or "en"
    content = approved_content(db, topic.id, requested)
    fallback = False
    if content is None and requested != "en":
        content = approved_content(db, topic.id, "en")
        fallback = content is not None
    if content is None:
        # No approved content: the lesson is not available to students.
        raise HTTPException(status.HTTP_404_NOT_FOUND, "This topic has no approved lesson yet.")

    # Record that the student opened this lesson (persisted progress).
    now = datetime.now(UTC)
    prog = db.scalars(
        select(TopicProgress).where(TopicProgress.user_id == user.id, TopicProgress.topic_id == topic.id)
    ).first()
    if prog is None:
        prog = TopicProgress(user_id=user.id, topic_id=topic.id, lesson_status="started")
        db.add(prog)
    else:
        prog.last_opened_at = now
    db.commit()

    siblings = [t for t in topic.chapter.topics if t.id in approved_ids]
    idx = next(i for i, t in enumerate(siblings) if t.id == topic.id)
    prev_t = siblings[idx - 1] if idx > 0 else None
    next_t = siblings[idx + 1] if idx + 1 < len(siblings) else None

    return TopicDetail(
        id=topic.id,
        title=topic.title,
        title_hi=topic.title_hi,
        order=topic.order,
        chapter_id=topic.chapter_id,
        chapter_title=topic.chapter.title,
        subject_slug=topic.chapter.subject.slug,
        subject_name=topic.chapter.subject.name,
        class_level=topic.chapter.class_level,
        requested_language=requested,
        language_fallback=fallback,
        available_languages=approved_languages(db, topic.id),
        lesson=LessonOut(
            language=content.language,
            version=content.version,
            status=content.status.value,
            body=content.body,
            sources=content.sources,
            authored_by=content.authored_by,
            reviewed_by=content.reviewed_by,
            reviewed_at=content.reviewed_at,
            review_notes=content.review_notes,
        ),
        lesson_status=prog.lesson_status,
        lesson_section=prog.lesson_section,
        previous_topic=TopicNav(id=prev_t.id, title=prev_t.title) if prev_t else None,
        next_topic=TopicNav(id=next_t.id, title=next_t.title) if next_t else None,
        practice_count=len(approved_questions(db, topic.id, QuestionKind.practice)),
        assessment_count=len(approved_questions(db, topic.id, QuestionKind.assessment)),
    )
