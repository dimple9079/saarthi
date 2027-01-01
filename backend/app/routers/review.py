"""Academic review evidence with server-assigned reviewer provenance.

The client cannot grant itself independent-teacher status. Independent status is
assigned only to accounts explicitly allowlisted by the deployment operator.
"""
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.content_access import approved_content, approved_questions, latest_content, latest_questions
from app.db import get_db
from app.deps import get_current_user
from app.models import Availability, Chapter, ContentReview, ContentStatus, Question, QuestionKind, ReviewerType, ReviewVerdict, Role, Topic, TopicContent, User

router = APIRouter(prefix="/api/review", tags=["review"])

REVIEW_GATED_CHAPTERS = {"current-electricity", "straight-lines", "chemical-bonding-and-molecular-structure", "cell-the-unit-of-life"}

CHECKS = (
    "ncert_alignment", "terminology", "calculations", "units", "equations",
    "answer_key", "difficulty", "spoken_maths", "braille_maths",
)


def require_reviewer(user: User = Depends(get_current_user)) -> User:
    if user.role != Role.reviewer:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Reviewer access only.")
    return user


def _refresh_under_development_chapter(db: Session, topic_id: int) -> None:
    """Publish a new showcase chapter only after every lesson and both question sets are approved."""
    topic = db.get(Topic, topic_id)
    if topic is None:
        return
    chapter = db.get(Chapter, topic.chapter_id)
    if chapter is None or chapter.slug not in REVIEW_GATED_CHAPTERS:
        return
    topics = db.scalars(select(Topic).where(Topic.chapter_id == chapter.id)).all()
    complete = bool(topics)
    for item in topics:
        has_lesson = approved_content(db, item.id, "en") is not None
        has_practice = bool(approved_questions(db, item.id, QuestionKind.practice))
        has_assessment = bool(approved_questions(db, item.id, QuestionKind.assessment))
        if not (has_lesson and has_practice and has_assessment):
            complete = False
            break
    chapter.availability = Availability.available if complete else Availability.under_development
    for item in topics:
        item.availability = Availability.available if complete else Availability.under_development


def assigned_reviewer_type(user: User) -> ReviewerType:
    """Resolve reviewer provenance from server configuration, never from a client claim."""
    allowed = {
        email.strip().casefold()
        for email in get_settings().independent_reviewer_emails.split(",")
        if email.strip()
    }
    return ReviewerType.independent_teacher if user.email.casefold() in allowed else ReviewerType.build_team


class ReviewIn(BaseModel):
    topic_id: int
    question_id: int | None = None
    content_language: Literal["en", "hi", "mr"] = "en"
    verdict: Literal["approved", "changes_requested", "rejected"]
    checks: list[Literal[CHECKS]] = Field(default_factory=list, max_length=len(CHECKS))  # type: ignore[valid-type]
    notes: str = Field(default="", max_length=4000)


class ReviewOut(BaseModel):
    id: int
    topic_id: int
    question_id: int | None
    content_id: int | None
    content_language: str | None
    content_version: int | None
    question_version: int | None
    reviewer_name: str
    reviewer_type: str
    verdict: str
    checks: list[str]
    notes: str
    created_at: datetime


class TopicReviewSummary(BaseModel):
    topic_id: int
    title: str
    content_language: str
    content_version: int
    lesson_status: str
    questions: int
    build_team_reviews: int
    independent_reviews: int
    independently_approved: bool


@router.get("/topics", response_model=list[TopicReviewSummary])
def review_topics(db: Session = Depends(get_db), _: User = Depends(require_reviewer)):
    rows = db.scalars(
        select(TopicContent).order_by(
            TopicContent.topic_id, TopicContent.language, TopicContent.version.desc(), TopicContent.id.desc()
        )
    ).all()
    latest: dict[tuple[int, str], TopicContent] = {}
    for row in rows:
        latest.setdefault((row.topic_id, row.language), row)

    out = []
    for lesson in latest.values():
        topic = db.get(Topic, lesson.topic_id)
        if topic is None:
            continue
        nq = sum(
            len(latest_questions(db, lesson.topic_id, kind, lesson.language))
            for kind in (QuestionKind.practice, QuestionKind.assessment)
        )
        recs = db.scalars(
            select(ContentReview).where(
                ContentReview.topic_id == lesson.topic_id,
                ContentReview.content_id == lesson.id,
                ContentReview.question_id.is_(None),
            )
        ).all()
        build_reviews = [r for r in recs if r.reviewer_type == ReviewerType.build_team]
        independent_reviews = [r for r in recs if r.reviewer_type == ReviewerType.independent_teacher]
        latest_independent = max(independent_reviews, key=lambda r: r.created_at, default=None)
        out.append(TopicReviewSummary(
            topic_id=lesson.topic_id,
            title=topic.title,
            content_language=lesson.language,
            content_version=lesson.version,
            lesson_status=lesson.status.value,
            questions=nq,
            build_team_reviews=len(build_reviews),
            independent_reviews=len(independent_reviews),
            independently_approved=bool(
                lesson.status == ContentStatus.approved
                and latest_independent
                and latest_independent.verdict == ReviewVerdict.approved
            ),
        ))
    return sorted(out, key=lambda item: (item.topic_id, item.content_language))


@router.get("/topics/{topic_id}/records", response_model=list[ReviewOut])
def topic_records(topic_id: int, db: Session = Depends(get_db), _: User = Depends(require_reviewer)):
    recs = db.scalars(select(ContentReview).where(ContentReview.topic_id == topic_id).order_by(ContentReview.created_at)).all()
    return [ReviewOut.model_validate(r, from_attributes=True) for r in recs]


@router.post("/records", response_model=ReviewOut, status_code=201)
def create_record(data: ReviewIn, db: Session = Depends(get_db), user: User = Depends(require_reviewer)):
    actual_type = assigned_reviewer_type(user)
    if db.get(Topic, data.topic_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Topic not found.")

    content_id = None
    content_version = None
    question_version = None
    content_language = None
    if data.question_id is not None:
        q = db.get(Question, data.question_id)
        if q is None or q.topic_id != data.topic_id or q.language != data.content_language:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Question does not belong to this topic and language.")
        if not any(current.id == q.id for current in latest_questions(db, data.topic_id, q.kind, data.content_language)):
            raise HTTPException(status.HTTP_409_CONFLICT, "This question version is no longer current for review.")
        question_version = q.version
        if actual_type == ReviewerType.independent_teacher:
            if data.verdict == "approved":
                q.status = ContentStatus.approved
            else:
                # An independent teacher can withdraw a previously published version.
                # Build-team review records remain advisory and cannot change publication state.
                q.status = ContentStatus.review if data.verdict == "changes_requested" else ContentStatus.draft
        elif data.verdict == "approved" and q.status == ContentStatus.draft:
            q.status = ContentStatus.review
    else:
        lesson = latest_content(db, data.topic_id, data.content_language)
        if lesson is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "No lesson version exists in the selected language.")
        content_id = lesson.id
        content_version = lesson.version
        content_language = lesson.language
        if actual_type == ReviewerType.independent_teacher:
            if data.verdict == "approved":
                lesson.status = ContentStatus.approved
            else:
                # Withdraw this exact version from student delivery on an independent objection.
                # Older approved versions may remain available through the version gate.
                lesson.status = ContentStatus.review if data.verdict == "changes_requested" else ContentStatus.draft
        elif data.verdict == "approved" and lesson.status == ContentStatus.draft:
            lesson.status = ContentStatus.review

    if data.verdict != "approved" and not data.notes.strip():
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Please explain what needs to change.")
    rec = ContentReview(
        topic_id=data.topic_id, question_id=data.question_id,
        content_id=content_id, content_language=content_language,
        content_version=content_version, question_version=question_version,
        reviewer_id=user.id, reviewer_name=user.display_name, reviewer_type=actual_type,
        verdict=ReviewVerdict(data.verdict), checks=list(data.checks), notes=data.notes.strip(),
    )
    db.add(rec)
    _refresh_under_development_chapter(db, data.topic_id)
    db.commit()
    return ReviewOut.model_validate(rec, from_attributes=True)


class ReviewQuestionOut(BaseModel):
    id: int
    kind: str
    order: int
    language: str
    version: int
    status: str
    prompt: str
    qtype: Literal["mcq", "numeric", "short_answer"]
    options: list[dict] | None
    accepted_answers: list[str] | None
    correct_option: str | None
    numeric_answer: float | None
    tolerance: float | None
    unit: str | None
    explanation: str
    difficulty: str | None = None


@router.get("/topics/{topic_id}/questions", response_model=list[ReviewQuestionOut])
def topic_questions(
    topic_id: int,
    language: Literal["en", "hi", "mr"] = "en",
    db: Session = Depends(get_db),
    _: User = Depends(require_reviewer),
):
    """Latest question versions, including draft/review states, with answer keys for reviewers only."""
    if db.get(Topic, topic_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Topic not found.")
    qs = [
        q
        for kind in (QuestionKind.practice, QuestionKind.assessment)
        for q in latest_questions(db, topic_id, kind, language)
    ]
    qs.sort(key=lambda q: (q.kind.value, q.order, q.id))
    return [ReviewQuestionOut.model_validate(q, from_attributes=True) for q in qs]


class DifficultyIn(BaseModel):
    difficulty: Literal["easy", "medium", "hard"]
    notes: str = Field(default="", max_length=400)


@router.patch("/questions/{question_id}/difficulty")
def classify_question_difficulty(
    question_id: int,
    data: DifficultyIn,
    db: Session = Depends(get_db),
    user: User = Depends(require_reviewer),
) -> dict:
    """Reviewer-only endpoint to classify an existing question's difficulty with audit provenance.

    Students always receive HTTP 403. Preserves question content, provenance, and approval status.
    """
    q = db.get(Question, question_id)
    if q is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Question not found.")
    q.difficulty = data.difficulty
    rev_type = assigned_reviewer_type(user)
    review = ContentReview(
        topic_id=q.topic_id,
        question_id=q.id,
        question_version=q.version,
        reviewer_id=user.id,
        reviewer_name=user.display_name,
        reviewer_type=rev_type,
        verdict=ReviewVerdict.approved,
        checks=["difficulty"],
        notes=(data.notes.strip() or f"Classified difficulty as {data.difficulty}.")[:400],
    )
    db.add(review)
    db.commit()
    db.refresh(q)
    db.refresh(review)
    return {
        "question_id": q.id,
        "topic_id": q.topic_id,
        "difficulty": q.difficulty,
        "status": q.status.value,
        "review_id": review.id,
        "reviewer_type": rev_type.value,
        "reviewer_name": user.display_name,
    }
