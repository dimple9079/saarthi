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
from app.content_access import approved_content, approved_questions, topic_ids_with_approved_content
from app.db import get_db
from app.deps import get_current_user
from app.models import ContentReview, ContentStatus, Question, QuestionKind, ReviewerType, ReviewVerdict, Role, Topic, User

router = APIRouter(prefix="/api/review", tags=["review"])

CHECKS = (
    "ncert_alignment", "terminology", "calculations", "units", "equations",
    "answer_key", "difficulty", "spoken_maths", "braille_maths",
)


def require_reviewer(user: User = Depends(get_current_user)) -> User:
    if user.role != Role.reviewer:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Reviewer access only.")
    return user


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
    questions: int
    build_team_reviews: int
    independent_reviews: int
    independently_approved: bool


@router.get("/topics", response_model=list[TopicReviewSummary])
def review_topics(db: Session = Depends(get_db), _: User = Depends(require_reviewer)):
    out = []
    for tid in sorted(topic_ids_with_approved_content(db)):
        topic = db.get(Topic, tid)
        nq = sum(
            len(approved_questions(db, tid, kind))
            for kind in (QuestionKind.practice, QuestionKind.assessment)
        )
        recs = db.scalars(select(ContentReview).where(ContentReview.topic_id == tid)).all()
        current_lesson = approved_content(db, tid, "en")
        indep = [
            r for r in recs
            if current_lesson is not None
            and r.reviewer_type == ReviewerType.independent_teacher
            and r.content_id == current_lesson.id
        ]
        latest_lesson = next(
            (r for r in sorted(indep, key=lambda r: r.created_at, reverse=True) if r.question_id is None), None
        )
        out.append(TopicReviewSummary(
            topic_id=tid, title=topic.title, questions=nq,
            build_team_reviews=sum(r.reviewer_type == ReviewerType.build_team for r in recs),
            independent_reviews=len(indep),
            independently_approved=bool(latest_lesson and latest_lesson.verdict == ReviewVerdict.approved),
        ))
    return out


@router.get("/topics/{topic_id}/records", response_model=list[ReviewOut])
def topic_records(topic_id: int, db: Session = Depends(get_db), _: User = Depends(require_reviewer)):
    recs = db.scalars(select(ContentReview).where(ContentReview.topic_id == topic_id).order_by(ContentReview.created_at)).all()
    return [ReviewOut.model_validate(r, from_attributes=True) for r in recs]


@router.post("/records", response_model=ReviewOut, status_code=201)
def create_record(data: ReviewIn, db: Session = Depends(get_db), user: User = Depends(require_reviewer)):
    actual_type = assigned_reviewer_type(user)
    if data.topic_id not in topic_ids_with_approved_content(db):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Topic not found.")
    content_id = None
    content_version = None
    question_version = None
    content_language = None
    if data.question_id is not None:
        q = db.get(Question, data.question_id)
        if q is None or q.topic_id != data.topic_id or q.status != ContentStatus.approved:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Question does not belong to this topic's approved content.")
        if not any(current.id == q.id for current in approved_questions(db, data.topic_id, q.kind)):
            raise HTTPException(status.HTTP_409_CONFLICT, "This question version is no longer current for review.")
        question_version = q.version
    else:
        lesson = approved_content(db, data.topic_id, data.content_language)
        if lesson is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "No approved lesson exists in the selected language.")
        content_id = lesson.id
        content_version = lesson.version
        content_language = lesson.language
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
    db.commit()
    return ReviewOut.model_validate(rec, from_attributes=True)


class ReviewQuestionOut(BaseModel):
    id: int
    kind: str
    order: int
    prompt: str
    qtype: Literal["mcq", "numeric", "short_answer"]
    options: list[dict] | None
    accepted_answers: list[str] | None
    correct_option: str | None
    numeric_answer: float | None
    tolerance: float | None
    unit: str | None
    explanation: str


@router.get("/topics/{topic_id}/questions", response_model=list[ReviewQuestionOut])
def topic_questions(topic_id: int, db: Session = Depends(get_db), _: User = Depends(require_reviewer)):
    """Approved questions WITH answer keys, for reviewers only (students never receive keys before answering)."""
    if topic_id not in topic_ids_with_approved_content(db):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Topic not found.")
    qs = [
        q
        for kind in (QuestionKind.practice, QuestionKind.assessment)
        for q in approved_questions(db, topic_id, kind)
    ]
    qs.sort(key=lambda q: (q.kind.value, q.order, q.id))
    return [ReviewQuestionOut.model_validate(q, from_attributes=True) for q in qs]
