"""Exam Intelligence: multi-chapter timed mock exams, autosave, deterministic grading, and readiness."""
from datetime import UTC, datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.content_access import topic_ids_with_approved_content
from app.db import get_db
from app.deps import require_student
from app.grading import correct_answer_text, grade, response_text
from app.models import (
    AssessmentAttempt,
    Chapter,
    ContentStatus,
    MockExam,
    PracticeAnswer,
    Question,
    Topic,
    User,
)

router = APIRouter(prefix="/api/exams", tags=["exams"])

PASS_MARK_PERCENT = 60


def _as_utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt.astimezone(UTC)


class CreateExamIn(BaseModel):
    title: str | None = Field(default=None, max_length=200)
    class_level: int | None = Field(default=None, ge=11, le=12)
    subject_slug: str | None = Field(default=None, max_length=40)
    chapter_ids: list[int] = Field(default_factory=list, max_length=20)
    question_count: int = Field(default=10, ge=1, le=30)
    duration_minutes: int = Field(default=20, ge=1, le=180)


class AutosaveIn(BaseModel):
    answers: dict[str, str] = Field(default_factory=dict)


class SubmitExamIn(BaseModel):
    answers: dict[str, str] = Field(default_factory=dict)
    submission_key: str | None = Field(default=None, min_length=1, max_length=64)


class ReadinessOut(BaseModel):
    status: Literal["insufficient_evidence", "building", "ready"]
    readiness_percent: int | None
    confidence: Literal["low", "medium", "high"]
    assessment_attempts: int
    mock_exams_submitted: int
    practice_attempts: int
    weak_topic_count: int = 0
    revision_due_count: int = 0
    next_best_action: str | None = None
    limitations: list[str]
    disclaimer: str


def _serialize_exam(exam: MockExam, db: Session, include_questions: bool = True) -> dict:
    now = datetime.now(UTC)
    expires = _as_utc(exam.expires_at)
    if exam.status == "in_progress" and now >= expires:
        exam.status = "expired"
        db.commit()
    remaining = max(0, int((expires - now).total_seconds())) if exam.status == "in_progress" else 0
    out = {
        "id": exam.id,
        "title": exam.title,
        "subject_slug": exam.subject_slug,
        "class_level": exam.class_level,
        "chapter_ids": exam.chapter_ids,
        "duration_minutes": exam.duration_minutes,
        "total_marks": exam.total_marks,
        "status": exam.status,
        "answers": exam.answers or {},
        "score": exam.score,
        "passed": exam.passed,
        "results": exam.results,
        "remaining_seconds": remaining,
        "started_at": exam.started_at.isoformat() if exam.started_at else None,
        "expires_at": exam.expires_at.isoformat() if exam.expires_at else None,
        "submitted_at": exam.submitted_at.isoformat() if exam.submitted_at else None,
    }
    if include_questions:
        q_ids = [int(i) for i in (exam.question_ids or [])]
        q_map = {
            q.id: q
            for q in db.scalars(select(Question).where(Question.id.in_(q_ids))).all()
        } if q_ids else {}
        out["questions"] = [
            {
                "id": q_map[qid].id,
                "order": idx,
                "qtype": q_map[qid].qtype.value,
                "prompt": q_map[qid].prompt,
                "options": q_map[qid].options,
                "unit": q_map[qid].unit,
            }
            for idx, qid in enumerate(q_ids, start=1)
            if qid in q_map
        ]
    return out


@router.get("/readiness", response_model=ReadinessOut)
def exam_readiness(db: Session = Depends(get_db), user: User = Depends(require_student)):
    """Evidence-based exam readiness estimate; never portrayed as a guaranteed CBSE result."""
    attempts = db.scalars(select(AssessmentAttempt).where(AssessmentAttempt.user_id == user.id)).all()
    exams = db.scalars(
        select(MockExam).where(MockExam.user_id == user.id, MockExam.status == "submitted")
    ).all()
    practice = db.scalars(select(PracticeAnswer).where(PracticeAnswer.user_id == user.id)).all()

    n_assess = len(attempts)
    n_exams = len(exams)
    n_practice = len(practice)
    limitations: list[str] = []

    if n_assess + n_exams < 2:
        limitations.append("Complete at least 2 topic assessments or mock exams before an estimate can be calculated.")
        return ReadinessOut(
            status="insufficient_evidence",
            readiness_percent=None,
            confidence="low",
            assessment_attempts=n_assess,
            mock_exams_submitted=n_exams,
            practice_attempts=n_practice,
            limitations=limitations,
            disclaimer="SAARTHI readiness is an internal study estimate only and is not a guaranteed CBSE board result.",
        )

    ratios: list[float] = []
    for a in attempts:
        if a.total > 0:
            ratios.append(a.score / a.total)
    for e in exams:
        if e.total_marks > 0 and e.score is not None:
            ratios.append(e.score / e.total_marks)
    avg_pct = round((sum(ratios) / len(ratios)) * 100) if ratios else 0

    if n_exams == 0:
        limitations.append("No multi-chapter timed mock exam submitted yet.")
    if n_practice < 5:
        limitations.append("Limited practice evidence (fewer than 5 practice attempts).")

    confidence: Literal["low", "medium", "high"] = (
        "high" if (n_assess >= 3 and n_exams >= 1 and n_practice >= 5)
        else "medium" if (n_assess + n_exams >= 3)
        else "low"
    )
    readiness_status: Literal["insufficient_evidence", "building", "ready"] = (
        "ready" if avg_pct >= 75 and n_assess + n_exams >= 3 else "building"
    )
    from app.adaptive import compute_adaptive_summary

    adaptive = compute_adaptive_summary(db, user)
    weak_count = len(adaptive.weak_topics)
    due_count = sum(1 for r in adaptive.revision_schedule if r.due_status == "due_now")
    next_action = adaptive.recommendations[0].next_step if adaptive.recommendations else None
    if weak_count > 0 and readiness_status == "ready":
        # Do not claim ready while verified weak topics remain unresolved.
        readiness_status = "building"
        limitations.append(f"{weak_count} topic(s) still need review before strong readiness.")
    return ReadinessOut(
        status=readiness_status,
        readiness_percent=avg_pct,
        confidence=confidence,
        assessment_attempts=n_assess,
        mock_exams_submitted=n_exams,
        practice_attempts=n_practice,
        weak_topic_count=weak_count,
        revision_due_count=due_count,
        next_best_action=next_action,
        limitations=limitations,
        disclaimer="SAARTHI readiness is an internal study estimate only and is not a guaranteed CBSE board result.",
    )


@router.get("", status_code=200)
def list_exams(db: Session = Depends(get_db), user: User = Depends(require_student)):
    rows = db.scalars(
        select(MockExam).where(MockExam.user_id == user.id).order_by(MockExam.started_at.desc())
    ).all()
    return [_serialize_exam(e, db, include_questions=False) for e in rows]


@router.post("", status_code=201)
def create_exam(data: CreateExamIn, db: Session = Depends(get_db), user: User = Depends(require_student)):
    approved_topic_ids = topic_ids_with_approved_content(db)
    if not approved_topic_ids:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No approved curriculum content is available for a mock exam.")

    t_query = (
        select(Topic)
        .where(Topic.id.in_(approved_topic_ids))
        .options(joinedload(Topic.chapter).joinedload(Chapter.subject))
    )
    topics = list(db.scalars(t_query).unique())
    if data.class_level is not None:
        topics = [t for t in topics if t.chapter.class_level == data.class_level]
    if data.subject_slug:
        slug = data.subject_slug.strip().lower()
        topics = [t for t in topics if t.chapter.subject.slug == slug]
    if data.chapter_ids:
        wanted = set(data.chapter_ids)
        topics = [t for t in topics if t.chapter_id in wanted]

    topic_ids = [t.id for t in topics]
    if not topic_ids:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No approved topics match the selected exam filters.")

    questions = db.scalars(
        select(Question)
        .where(Question.topic_id.in_(topic_ids), Question.status == ContentStatus.approved)
        .order_by(Question.topic_id, Question.kind, Question.order, Question.id)
    ).all()
    if not questions:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No approved questions match the selected exam filters.")

    selected = questions[: data.question_count]
    chapter_ids = sorted({t.chapter_id for t in topics if t.id in {q.topic_id for q in selected}})
    now = datetime.now(UTC)
    title = (data.title or "").strip() or (
        f"Mock Exam ({len(chapter_ids)} chapter{'s' if len(chapter_ids) != 1 else ''}, {len(selected)} questions)"
    )
    exam = MockExam(
        user_id=user.id,
        title=title[:200],
        subject_slug=data.subject_slug.strip().lower() if data.subject_slug else None,
        class_level=data.class_level,
        chapter_ids=chapter_ids,
        question_ids=[q.id for q in selected],
        duration_minutes=data.duration_minutes,
        total_marks=len(selected),
        status="in_progress",
        answers={},
        started_at=now,
        expires_at=now + timedelta(minutes=data.duration_minutes),
    )
    db.add(exam)
    db.commit()
    db.refresh(exam)
    return _serialize_exam(exam, db, include_questions=True)


def _owned_exam(exam_id: int, db: Session, user: User) -> MockExam:
    exam = db.get(MockExam, exam_id)
    if exam is None or exam.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Mock exam not found.")
    return exam


@router.get("/{exam_id}", status_code=200)
def get_exam(exam_id: int, db: Session = Depends(get_db), user: User = Depends(require_student)):
    exam = _owned_exam(exam_id, db, user)
    return _serialize_exam(exam, db, include_questions=True)


@router.put("/{exam_id}/answers", status_code=200)
def autosave_answers(
    exam_id: int, data: AutosaveIn, db: Session = Depends(get_db), user: User = Depends(require_student)
):
    exam = _owned_exam(exam_id, db, user)
    now = datetime.now(UTC)
    if exam.status == "submitted":
        raise HTTPException(status.HTTP_409_CONFLICT, "This mock exam has already been submitted.")
    if now >= _as_utc(exam.expires_at):
        exam.status = "expired"
        db.commit()
        raise HTTPException(status.HTTP_409_CONFLICT, "This mock exam timer has expired.")

    allowed_ids = {str(i) for i in (exam.question_ids or [])}
    merged = dict(exam.answers or {})
    for k, v in data.answers.items():
        if k in allowed_ids and isinstance(v, str):
            merged[k] = v[:500]
    exam.answers = merged
    db.commit()
    return _serialize_exam(exam, db, include_questions=False)


@router.post("/{exam_id}/submit", status_code=200)
def submit_exam(
    exam_id: int, data: SubmitExamIn, db: Session = Depends(get_db), user: User = Depends(require_student)
):
    exam = _owned_exam(exam_id, db, user)
    key = (data.submission_key or "").strip()[:64] or None
    if exam.status == "submitted":
        # Idempotent retry with matching key (or safe read-back without re-scoring).
        if key is None or exam.submission_key == key:
            return _serialize_exam(exam, db, include_questions=True)
        raise HTTPException(status.HTTP_409_CONFLICT, "This mock exam has already been submitted.")

    allowed_ids = {str(i) for i in (exam.question_ids or [])}
    answers = dict(exam.answers or {})
    for k, v in data.answers.items():
        if k in allowed_ids and isinstance(v, str):
            answers[k] = v[:500]

    q_ids = [int(i) for i in (exam.question_ids or [])]
    q_map = {q.id: q for q in db.scalars(select(Question).where(Question.id.in_(q_ids))).all()} if q_ids else {}

    score = 0
    review: list[dict] = []
    for idx, qid in enumerate(q_ids, start=1):
        q = q_map.get(qid)
        if q is None:
            continue
        raw = answers.get(str(qid), "")
        ok = grade(q, raw)
        if ok:
            score += 1
        review.append({
            "question_id": q.id,
            "order": idx,
            "prompt": q.prompt,
            "is_correct": ok,
            "your_answer": response_text(q, raw),
            "correct_answer": correct_answer_text(q),
            "explanation": q.explanation,
        })

    total = len(review)
    pct = round((score / total) * 100) if total > 0 else 0
    exam.answers = answers
    exam.score = score
    exam.total_marks = total
    exam.passed = pct >= PASS_MARK_PERCENT
    exam.results = review
    exam.status = "submitted"
    exam.submission_key = key
    exam.submitted_at = datetime.now(UTC)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        fresh = _owned_exam(exam_id, db, user)
        return _serialize_exam(fresh, db, include_questions=True)
    return _serialize_exam(exam, db, include_questions=True)
