from datetime import UTC, datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app import ratelimit
from app.adaptive import compute_adaptive_summary
from app.ai.llm import get_provider
from app.ai.teacher import ask
from app.content_access import topic_has_approved_content
from app.db import get_db
from app.deps import require_student
from app.models import AIQueryLog, Topic, TopicProgress, User

router = APIRouter(prefix="/api/ai-teacher", tags=["ai teacher"])

RATE_LIMIT = 15  # questions per user per minute (PostgreSQL-backed; survives restarts and multiple workers)


class HistoryTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=600)


class AskIn(BaseModel):
    question: str = Field(min_length=2, max_length=500)
    topic_id: int | None = None
    quick_explain: bool = False
    explanation_language: Literal["en", "hi", "hinglish"] = "en"
    explanation_mode: Literal["auto", "simple", "detailed", "example", "exam", "analogy", "guided", "alternative"] = "auto"
    history: list[HistoryTurn] = Field(default_factory=list, max_length=6)


class SourceOut(BaseModel):
    topic_id: int
    topic_title: str
    chapter_title: str
    subject: str
    section: str


class PassageOut(BaseModel):
    source: SourceOut
    text: str


class AskOut(BaseModel):
    outcome: Literal["answered", "no_content", "unavailable"]
    message: str
    answer: str | None
    sources: list[SourceOut]
    lesson_passages: list[PassageOut]
    explanation_language: str
    explanation_mode: str = "simple"
    topic_shift_detected: bool = False
    math_checks: int = 0


class StatusOut(BaseModel):
    configured: bool


@router.get("/status", response_model=StatusOut)
def teacher_status(_: User = Depends(require_student)):
    return StatusOut(configured=get_provider().name != "none")


@router.post("/ask", response_model=AskOut)
def ask_teacher(data: AskIn, db: Session = Depends(get_db), user: User = Depends(require_student)):
    if not ratelimit.hit(db, "ai_ask", str(user.id), RATE_LIMIT, 60):
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "You are asking very quickly. Please wait a minute and try again.",
            headers={"Retry-After": "60"},
        )

    topic = None
    if data.topic_id is not None:
        topic = db.get(Topic, data.topic_id)
        if topic is None or not topic_has_approved_content(db, topic.id):
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Topic not found.")

    if data.quick_explain and topic is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Quick explain needs an open approved topic.")
    student_context: str | None = None
    if topic is not None:
        summary = compute_adaptive_summary(db, user)
        diag = next((d for d in summary.diagnoses if d.topic_id == topic.id), None)
        if diag is not None and (
            diag.repeated_mistake_count > 0 or diag.hints_used >= 2 or diag.stem_incorrect > 0 or diag.status == "needs_review"
        ):
            bits = [f"status={diag.status}"]
            if diag.repeated_mistake_count > 0:
                bits.append(f"repeated_mistakes={diag.repeated_mistake_count}")
            if diag.hints_used > 0:
                bits.append(f"hints_used={diag.hints_used}")
            if diag.stem_incorrect > 0:
                bits.append(f"stem_incorrect={diag.stem_incorrect}")
            if diag.weak_concepts:
                bits.append("missed_concept=" + diag.weak_concepts[0].prompt_preview[:120])
            student_context = "; ".join(bits)

    result = ask(
        db, data.question.strip(), data.explanation_language,
        topic.id if topic else None, topic.title if topic else None,
        quick_explain=data.quick_explain,
        history=[{"role": t.role, "content": t.content.strip()} for t in data.history if t.content.strip()],
        explanation_mode=data.explanation_mode,
        student_context=student_context,
    )
    db.add(
        AIQueryLog(
            user_id=user.id,
            topic_id=topic.id if topic else None,
            question=data.question.strip()[:500],
            explanation_language=data.explanation_language,
            outcome=result.outcome,
            provider=result.provider,
            source_topic_ids=sorted({s.topic_id for s in result.sources}),
            latency_ms=result.latency_ms,
        )
    )
    if topic is not None and result.outcome == "answered" and "hint" in data.question.lower():
        now = datetime.now(UTC)
        updated = db.execute(
            update(TopicProgress)
            .where(TopicProgress.user_id == user.id, TopicProgress.topic_id == topic.id)
            .values(hints_used=TopicProgress.hints_used + 1, last_opened_at=now)
        ).rowcount
        if not updated:
            db.add(TopicProgress(user_id=user.id, topic_id=topic.id, hints_used=1, last_opened_at=now))
    db.commit()
    return AskOut(
        outcome=result.outcome,
        message=result.message,
        answer=result.answer,
        sources=[SourceOut(**s.__dict__) for s in result.sources],
        lesson_passages=[PassageOut(**p) for p in result.lesson_passages],
        explanation_language=data.explanation_language,
        explanation_mode=result.explanation_mode,
        topic_shift_detected=result.topic_shift_detected,
        math_checks=result.math_checks,
    )
