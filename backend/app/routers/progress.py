from datetime import UTC, datetime

from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.adaptive import AdaptiveSummary, compute_adaptive_summary
from app.ai.remediation import RemediationPlan, build_remediation_plan
from app.content_access import approved_content, count_approved_topics, topic_has_approved_content, topic_ids_with_approved_content
from app.db import get_db
from app.deps import require_student
from app.models import AssessmentAttempt, Chapter, HintEvent, Topic, TopicProgress, User
from app.schemas import AssessmentProgress, LessonPositionIn, LessonPositionOut, ProgressSummary, RecentTopic

router = APIRouter(prefix="/api/progress", tags=["progress"])


@router.get("", response_model=ProgressSummary)
def summary(db: Session = Depends(get_db), user: User = Depends(require_student)):
    available_ids = topic_ids_with_approved_content(db)
    rows = db.scalars(
        select(TopicProgress)
        .where(TopicProgress.user_id == user.id, TopicProgress.topic_id.in_(available_ids))
        .order_by(TopicProgress.last_opened_at.desc())
    ).all() if available_ids else []
    topics = {
        t.id: t
        for t in db.scalars(
            select(Topic)
            .where(Topic.id.in_([r.topic_id for r in rows]))
            .options(joinedload(Topic.chapter).joinedload(Chapter.subject))
        ).unique()
    }
    recent = [
        RecentTopic(
            topic_id=r.topic_id,
            topic_title=topics[r.topic_id].title,
            chapter_id=topics[r.topic_id].chapter_id,
            chapter_title=topics[r.topic_id].chapter.title,
            subject_name=topics[r.topic_id].chapter.subject.name,
            class_level=topics[r.topic_id].chapter.class_level,
            lesson_status=r.lesson_status,
            last_opened_at=r.last_opened_at,
        )
        for r in rows[:5]
        if r.topic_id in topics
    ]
    attempts = db.scalars(
        select(AssessmentAttempt)
        .where(AssessmentAttempt.user_id == user.id, AssessmentAttempt.topic_id.in_(available_ids))
        .order_by(AssessmentAttempt.submitted_at)
    ).all() if available_ids else []
    by_topic: dict[int, list[AssessmentAttempt]] = {}
    for a in attempts:
        by_topic.setdefault(a.topic_id, []).append(a)
    a_topics = {
        t.id: t
        for t in db.scalars(
            select(Topic).where(Topic.id.in_(list(by_topic))).options(joinedload(Topic.chapter))
        ).unique()
    }
    assessments = []
    for tid, items in by_topic.items():
        best = max(items, key=lambda a: (a.score, a.submitted_at))
        assessments.append(
            AssessmentProgress(
                topic_id=tid,
                topic_title=a_topics[tid].title,
                chapter_title=a_topics[tid].chapter.title,
                best_score=best.score,
                total=best.total,
                passed=any(a.passed for a in items),
                attempts=len(items),
                last_submitted_at=items[-1].submitted_at,
            )
        )
    assessments.sort(key=lambda a: a.last_submitted_at, reverse=True)
    return ProgressSummary(
        assessments=assessments,
        topics_started=len(rows),
        topics_completed=sum(1 for r in rows if r.lesson_status == "completed"),
        available_topics=count_approved_topics(db),
        recent=recent,
    )


@router.get("/adaptive", response_model=AdaptiveSummary)
def adaptive_summary(db: Session = Depends(get_db), user: User = Depends(require_student)):
    """Compute live adaptive learning diagnosis and explainable revision recommendations from persisted evidence."""
    return compute_adaptive_summary(db, user)


@router.get("/topics/{topic_id}/remediation", response_model=RemediationPlan)
def topic_remediation_plan(topic_id: int, db: Session = Depends(get_db), user: User = Depends(require_student)):
    """Return a student-isolated, evidence-driven remediation plan and next non-overlapping approved question."""
    if not topic_has_approved_content(db, topic_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Topic not found.")
    return build_remediation_plan(db, user, topic_id)


@router.post("/topics/{topic_id}/complete", status_code=200)
def mark_complete(topic_id: int, db: Session = Depends(get_db), user: User = Depends(require_student)):
    topic = db.get(Topic, topic_id)
    if topic is None or not topic_has_approved_content(db, topic_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Topic not found.")
    prog = db.scalars(
        select(TopicProgress).where(TopicProgress.user_id == user.id, TopicProgress.topic_id == topic_id)
    ).first()
    now = datetime.now(UTC)
    if prog is None:
        prog = TopicProgress(user_id=user.id, topic_id=topic_id)
        db.add(prog)
    prog.lesson_status = "completed"
    prog.completed_at = now
    prog.last_opened_at = now
    db.commit()
    return {"topic_id": topic_id, "lesson_status": "completed"}


@router.put("/topics/{topic_id}/lesson-position", response_model=LessonPositionOut)
def save_lesson_position(
    topic_id: int,
    data: LessonPositionIn,
    db: Session = Depends(get_db),
    user: User = Depends(require_student),
):
    topic = db.get(Topic, topic_id)
    if topic is None or not topic_has_approved_content(db, topic_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Topic not found.")
    content = approved_content(db, topic_id, user.content_language)
    if content is None and user.content_language != "en":
        content = approved_content(db, topic_id, "en")
    if content is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Topic not found.")
    sections = content.body.get("sections", [])
    if data.section_index >= len(sections):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "That lesson section does not exist.")

    progress = db.scalars(
        select(TopicProgress).where(TopicProgress.user_id == user.id, TopicProgress.topic_id == topic_id)
    ).first()
    now = datetime.now(UTC)
    if progress is None:
        progress = TopicProgress(user_id=user.id, topic_id=topic_id, lesson_section=data.section_index)
        db.add(progress)
    else:
        progress.lesson_section = data.section_index
        progress.last_opened_at = now
    db.commit()
    return LessonPositionOut(topic_id=topic_id, section_index=progress.lesson_section)


class HintIn(BaseModel):
    request_key: str | None = Field(default=None, min_length=1, max_length=64)


@router.post("/topics/{topic_id}/hint", status_code=200)
def record_hint_used(
    topic_id: int,
    data: HintIn | None = None,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    db: Session = Depends(get_db),
    user: User = Depends(require_student),
):
    """Record a hint request for an approved topic (idempotent when Idempotency-Key/request_key is supplied)."""
    topic = db.get(Topic, topic_id)
    if topic is None or not topic_has_approved_content(db, topic_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Topic not found.")

    key = ((idempotency_key or (data.request_key if data else None)) or "").strip()[:64] or None
    if key:
        db.add(HintEvent(user_id=user.id, topic_id=topic_id, request_key=key))
        try:
            db.flush()
        except IntegrityError:
            db.rollback()
            existing = db.scalars(
                select(TopicProgress.hints_used).where(
                    TopicProgress.user_id == user.id, TopicProgress.topic_id == topic_id
                )
            ).first()
            return {"topic_id": topic_id, "hints_used": int(existing or 0), "duplicate": True}

    now = datetime.now(UTC)
    updated = db.execute(
        update(TopicProgress)
        .where(TopicProgress.user_id == user.id, TopicProgress.topic_id == topic_id)
        .values(hints_used=TopicProgress.hints_used + 1, last_opened_at=now)
        .returning(TopicProgress.hints_used)
    ).scalar_one_or_none()
    if updated is None:
        prog = TopicProgress(user_id=user.id, topic_id=topic_id, hints_used=1, last_opened_at=now)
        db.add(prog)
        db.commit()
        return {"topic_id": topic_id, "hints_used": 1, "duplicate": False}
    db.commit()
    return {"topic_id": topic_id, "hints_used": int(updated), "duplicate": False}
