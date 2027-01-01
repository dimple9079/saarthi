from datetime import UTC, datetime
from typing import Literal

from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import ratelimit
from app.adaptive import compute_adaptive_summary
from app.ai.llm import get_provider
from app.ai.personalize import (
    DiagnosticCategory,
    MisconceptionDiagnosis,
    UnderstandingProfile,
    build_understanding_profile,
    diagnose_misconceptions,
    evaluate_diagnostic_outcome,
    format_profile_for_prompt,
)
from app.ai.socratic import (
    SocraticDecision,
    SocraticHintResult,
    build_socratic_hint,
    select_socratic_response,
)
from app.ai.teacher import ask
from app.content_access import approved_questions, topic_has_approved_content
from app.db import get_db
from app.deps import require_student
from app.grading import correct_answer_text, grade, response_text
from app.models import AIQueryLog, Chapter, ContentStatus, DiagnosticEvent, PracticeAnswer, Question, QuestionKind, Subject, Topic, TopicProgress, User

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
    strategy_reason: str | None = None
    evidence_state: str | None = None
    topic_shift_detected: bool = False
    math_checks: int = 0


class StatusOut(BaseModel):
    configured: bool


@router.get("/profile/{topic_id}", response_model=UnderstandingProfile)
def teacher_understanding_profile(
    topic_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_student),
) -> UnderstandingProfile:
    topic = db.get(Topic, topic_id)
    if topic is None or not topic_has_approved_content(db, topic.id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Topic not found.")
    return build_understanding_profile(db, user, topic.id)


@router.get("/diagnose/{topic_id}", response_model=list[MisconceptionDiagnosis])
def teacher_diagnose_misconceptions(
    topic_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_student),
) -> list[MisconceptionDiagnosis]:
    topic = db.get(Topic, topic_id)
    if topic is None or not topic_has_approved_content(db, topic.id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Topic not found.")
    return diagnose_misconceptions(db, user, topic.id)


class DiagnosticEvaluateIn(BaseModel):
    topic_id: int
    category: DiagnosticCategory
    question_id: int
    response: str = Field(min_length=1, max_length=400)
    request_key: str | None = Field(default=None, max_length=64)


class DiagnosticChallengeIn(BaseModel):
    topic_id: int
    category: DiagnosticCategory
    reason: str = Field(default="", max_length=400)
    request_key: str | None = Field(default=None, max_length=64)


class DiagnosticEventOut(BaseModel):
    id: int
    topic_id: int
    category: str
    question_id: int | None = None
    event_kind: str
    response: str
    is_correct: bool | None = None
    previous_status: str
    new_status: str
    duplicate: bool = False


def _diag_event_out(ev: DiagnosticEvent, duplicate: bool = False) -> DiagnosticEventOut:
    return DiagnosticEventOut(
        id=ev.id,
        topic_id=ev.topic_id,
        category=ev.category,
        question_id=ev.question_id,
        event_kind=ev.event_kind,
        response=ev.response,
        is_correct=ev.is_correct,
        previous_status=ev.previous_status,
        new_status=ev.new_status,
        duplicate=duplicate,
    )


@router.get("/diagnose/{topic_id}/history", response_model=list[DiagnosticEventOut])
def teacher_diagnostic_history(
    topic_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_student),
) -> list[DiagnosticEventOut]:
    topic = db.get(Topic, topic_id)
    if topic is None or not topic_has_approved_content(db, topic.id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Topic not found.")
    events = list(
        db.scalars(
            select(DiagnosticEvent)
            .where(DiagnosticEvent.user_id == user.id, DiagnosticEvent.topic_id == topic.id)
            .order_by(DiagnosticEvent.id.desc())
        ).all()
    )
    return [_diag_event_out(ev) for ev in events]


@router.post("/diagnose/evaluate", response_model=DiagnosticEventOut)
def evaluate_diagnostic_attempt(
    data: DiagnosticEvaluateIn,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    db: Session = Depends(get_db),
    user: User = Depends(require_student),
) -> DiagnosticEventOut:
    topic = db.get(Topic, data.topic_id)
    if topic is None or not topic_has_approved_content(db, topic.id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Topic not found.")
    q = db.get(Question, data.question_id)
    if q is None or q.topic_id != topic.id or q.status != ContentStatus.approved:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Approved diagnostic question not found.")

    key = (idempotency_key or data.request_key or "").strip()[:64]
    if not key:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "A request_key or Idempotency-Key header is required.")
    existing = db.scalar(
        select(DiagnosticEvent).where(DiagnosticEvent.user_id == user.id, DiagnosticEvent.request_key == key)
    )
    if existing is not None:
        return _diag_event_out(existing, duplicate=True)

    prior = db.scalar(
        select(DiagnosticEvent)
        .where(
            DiagnosticEvent.user_id == user.id,
            DiagnosticEvent.topic_id == topic.id,
            DiagnosticEvent.category == data.category,
        )
        .order_by(DiagnosticEvent.id.desc())
        .limit(1)
    )
    prev_status = prior.new_status if prior is not None else "suspected"
    is_correct = grade(q, data.response)
    new_status = evaluate_diagnostic_outcome(prev_status, is_correct)  # type: ignore[arg-type]

    ev = DiagnosticEvent(
        user_id=user.id,
        topic_id=topic.id,
        category=data.category,
        question_id=q.id,
        request_key=key,
        event_kind="attempt",
        response=data.response.strip()[:400],
        is_correct=is_correct,
        previous_status=prev_status,
        new_status=new_status,
    )
    db.add(ev)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = db.scalar(
            select(DiagnosticEvent).where(DiagnosticEvent.user_id == user.id, DiagnosticEvent.request_key == key)
        )
        if existing is not None:
            return _diag_event_out(existing, duplicate=True)
        raise
    db.refresh(ev)
    return _diag_event_out(ev)


@router.post("/diagnose/challenge", response_model=DiagnosticEventOut)
def challenge_diagnostic(
    data: DiagnosticChallengeIn,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    db: Session = Depends(get_db),
    user: User = Depends(require_student),
) -> DiagnosticEventOut:
    topic = db.get(Topic, data.topic_id)
    if topic is None or not topic_has_approved_content(db, topic.id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Topic not found.")
    key = (idempotency_key or data.request_key or "").strip()[:64]
    if not key:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "A request_key or Idempotency-Key header is required.")
    existing = db.scalar(
        select(DiagnosticEvent).where(DiagnosticEvent.user_id == user.id, DiagnosticEvent.request_key == key)
    )
    if existing is not None:
        return _diag_event_out(existing, duplicate=True)

    prior = db.scalar(
        select(DiagnosticEvent)
        .where(
            DiagnosticEvent.user_id == user.id,
            DiagnosticEvent.topic_id == topic.id,
            DiagnosticEvent.category == data.category,
        )
        .order_by(DiagnosticEvent.id.desc())
        .limit(1)
    )
    prev_status = prior.new_status if prior is not None else "suspected"
    ev = DiagnosticEvent(
        user_id=user.id,
        topic_id=topic.id,
        category=data.category,
        question_id=None,
        request_key=key,
        event_kind="challenge",
        response=(data.reason.strip() or "Student disagreed with diagnosis.")[:400],
        is_correct=None,
        previous_status=prev_status,
        new_status="inconclusive",
    )
    db.add(ev)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = db.scalar(
            select(DiagnosticEvent).where(DiagnosticEvent.user_id == user.id, DiagnosticEvent.request_key == key)
        )
        if existing is not None:
            return _diag_event_out(existing, duplicate=True)
        raise
    db.refresh(ev)
    return _diag_event_out(ev)


class SocraticHintIn(BaseModel):
    topic_id: int = Field(gt=0)
    question_id: int = Field(gt=0)
    hint_level: int = Field(default=1, ge=1, le=4)
    previous_hint_level: int | None = Field(default=None, ge=1, le=4)
    reveal_full: bool = False


class SocraticNextIn(BaseModel):
    topic_id: int = Field(gt=0)
    is_correct: bool | None = None
    hints_used_this_question: int = Field(default=0, ge=0, le=20)
    student_requested_simpler: bool = False
    student_requested_answer: bool = False
    paused: bool = False


def _topic_subject_name(db: Session, topic: Topic) -> str | None:
    ch = db.get(Chapter, topic.chapter_id)
    if ch is None:
        return None
    subj = db.get(Subject, ch.subject_id)
    return subj.name if subj is not None else None


@router.post("/socratic/hint", response_model=SocraticHintResult)
def socratic_progressive_hint(
    data: SocraticHintIn,
    db: Session = Depends(get_db),
    user: User = Depends(require_student),
) -> SocraticHintResult:
    """Return a grounded progressive hint (levels 1..4) or explicit full explanation (5).

    Tracks actual hint usage on TopicProgress.hints_used without duplicating storage.
    """
    topic = db.get(Topic, data.topic_id)
    if topic is None or not topic_has_approved_content(db, topic.id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Topic not found.")
    q = db.get(Question, data.question_id)
    if q is None or q.topic_id != topic.id or q.status != ContentStatus.approved:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Approved question not found.")

    now = datetime.now(UTC)
    if not data.reveal_full:
        updated = db.execute(
            update(TopicProgress)
            .where(TopicProgress.user_id == user.id, TopicProgress.topic_id == topic.id)
            .values(hints_used=TopicProgress.hints_used + 1, last_opened_at=now)
        ).rowcount
        if not updated:
            db.add(TopicProgress(user_id=user.id, topic_id=topic.id, hints_used=1, last_opened_at=now))
        db.commit()

    tp = db.scalar(
        select(TopicProgress).where(TopicProgress.user_id == user.id, TopicProgress.topic_id == topic.id)
    )
    hints_total = tp.hints_used if tp is not None else 0
    return build_socratic_hint(
        topic_id=topic.id,
        topic_title=topic.title,
        subject_name=_topic_subject_name(db, topic),
        question_id=q.id,
        question_prompt=q.prompt,
        hint_level=data.hint_level,
        previous_hint_level=data.previous_hint_level,
        explanation_text=q.explanation or "",
        hints_used_total=hints_total,
        reveal_full=data.reveal_full,
    )


@router.post("/socratic/next", response_model=SocraticDecision)
def socratic_next_step(
    data: SocraticNextIn,
    db: Session = Depends(get_db),
    user: User = Depends(require_student),
) -> SocraticDecision:
    """Select the next adaptive Socratic teaching stage, bounded difficulty, and strategy."""
    topic = db.get(Topic, data.topic_id)
    if topic is None or not topic_has_approved_content(db, topic.id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Topic not found.")
    profile = build_understanding_profile(db, user, topic.id)
    diagnoses = diagnose_misconceptions(db, user, topic.id)
    return select_socratic_response(
        profile,
        diagnoses,
        subject_name=_topic_subject_name(db, topic),
        is_correct=data.is_correct,
        hints_used_this_question=data.hints_used_this_question,
        student_requested_simpler=data.student_requested_simpler,
        student_requested_answer=data.student_requested_answer,
        paused=data.paused,
    )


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
    profile: UnderstandingProfile | None = None
    chosen_mode = data.explanation_mode
    if topic is not None:
        profile = build_understanding_profile(db, user, topic.id)
        student_context = format_profile_for_prompt(profile)
        if chosen_mode == "auto" and not data.quick_explain and profile.evidence_state != "insufficient_evidence":
            chosen_mode = profile.recommended_strategy

    result = ask(
        db, data.question.strip(), data.explanation_language,
        topic.id if topic else None, topic.title if topic else None,
        quick_explain=data.quick_explain,
        history=[{"role": t.role, "content": t.content.strip()} for t in data.history if t.content.strip()],
        explanation_mode=chosen_mode,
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
        strategy_reason=profile.strategy_reason if profile else None,
        evidence_state=profile.evidence_state if profile else None,
        topic_shift_detected=result.topic_shift_detected,
        math_checks=result.math_checks,
    )


class TeachQuestionIn(BaseModel):
    topic_id: int
    exclude_question_ids: list[int] = Field(default_factory=list, max_length=50)


class TeachQuestionOut(BaseModel):
    question_id: int
    topic_id: int
    qtype: str
    prompt: str
    options: list[dict] | None = None
    unit: str | None = None
    source: str = "approved_question_bank"


class TeachEvaluateIn(BaseModel):
    question_id: int
    response: str = Field(min_length=1, max_length=500)
    request_key: str | None = Field(default=None, min_length=1, max_length=64)


class TeachEvaluateOut(BaseModel):
    question_id: int
    topic_id: int
    is_correct: bool
    your_answer: str
    correct_answer: str | None = None
    feedback: str
    next_action: Literal["increase_challenge", "diagnose_and_hint", "alternative_explanation"]
    recommended_mode: Literal["exam", "guided", "alternative"]
    reveal_answer: bool
    duplicate: bool = False


@router.post("/teach/question", response_model=TeachQuestionOut)
def next_diagnostic_question(data: TeachQuestionIn, db: Session = Depends(get_db), user: User = Depends(require_student)):
    """Select one focused diagnostic question strictly from approved content for the interactive teaching cycle."""
    topic = db.get(Topic, data.topic_id)
    if topic is None or not topic_has_approved_content(db, topic.id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Topic not found.")
    qs = approved_questions(db, topic.id, QuestionKind.practice)
    if not qs:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No approved diagnostic questions available for this topic.")
    excluded = set(data.exclude_question_ids)
    # Prefer previously missed or unanswered approved questions.
    last_results: dict[int, bool] = {}
    for pa in db.scalars(
        select(PracticeAnswer)
        .where(PracticeAnswer.user_id == user.id, PracticeAnswer.topic_id == topic.id)
        .order_by(PracticeAnswer.answered_at)
    ):
        last_results[pa.question_id] = pa.is_correct
    candidates = [q for q in qs if q.id not in excluded] or qs
    missed = [q for q in candidates if last_results.get(q.id) is False]
    unseen = [q for q in candidates if q.id not in last_results]
    chosen = (missed or unseen or candidates)[0]
    return TeachQuestionOut(
        question_id=chosen.id,
        topic_id=chosen.topic_id,
        qtype=chosen.qtype.value,
        prompt=chosen.prompt,
        options=chosen.options,
        unit=chosen.unit,
    )


@router.post("/teach/evaluate", response_model=TeachEvaluateOut)
def evaluate_diagnostic_answer(
    data: TeachEvaluateIn,
    db: Session = Depends(get_db),
    user: User = Depends(require_student),
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
):
    """Deterministically evaluate a student's interactive answer with DB-backed request idempotency."""
    q = db.get(Question, data.question_id)
    if q is None or q.status != ContentStatus.approved or q.kind != QuestionKind.practice:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Question not found.")
    if not topic_has_approved_content(db, q.topic_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Topic not found.")

    cleaned = data.response.strip()
    if not cleaned:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Please provide an answer before evaluating.")
    stored_resp = cleaned[:100]
    req_key = (idempotency_key or data.request_key or "").strip()[:64] or None

    def _build_eval(is_ok: bool, is_dup: bool) -> TeachEvaluateOut:
        if is_ok:
            return TeachEvaluateOut(
                question_id=q.id,
                topic_id=q.topic_id,
                is_correct=True,
                your_answer=response_text(q, cleaned),
                correct_answer=correct_answer_text(q),
                feedback=f"Correct! {q.explanation}",
                next_action="increase_challenge",
                recommended_mode="exam",
                reveal_answer=True,
                duplicate=is_dup,
            )
        summary = compute_adaptive_summary(db, user)
        diag = next((d for d in summary.diagnoses if d.topic_id == q.topic_id), None)
        repeated = (diag.repeated_mistake_count if diag else 0) >= 1
        if repeated:
            return TeachEvaluateOut(
                question_id=q.id,
                topic_id=q.topic_id,
                is_correct=False,
                your_answer=response_text(q, cleaned),
                correct_answer=None,
                feedback="Not quite yet. Repeated confusion detected — let us try an alternative explanation before revealing the final answer.",
                next_action="alternative_explanation",
                recommended_mode="alternative",
                reveal_answer=False,
                duplicate=is_dup,
            )
        return TeachEvaluateOut(
            question_id=q.id,
            topic_id=q.topic_id,
            is_correct=False,
            your_answer=response_text(q, cleaned),
            correct_answer=None,
            feedback="Not quite yet. Try a guided hint first without revealing the final answer.",
            next_action="diagnose_and_hint",
            recommended_mode="guided",
            reveal_answer=False,
            duplicate=is_dup,
        )

    if req_key:
        existing = db.scalars(
            select(PracticeAnswer).where(
                PracticeAnswer.user_id == user.id,
                PracticeAnswer.request_key == req_key,
            )
        ).first()
        if existing is not None:
            if existing.question_id != q.id or existing.response != stored_resp:
                raise HTTPException(
                    status.HTTP_409_CONFLICT,
                    "This submission key was already used for a different question or answer.",
                )
            return _build_eval(existing.is_correct, is_dup=True)

    ok = grade(q, cleaned)
    db.add(PracticeAnswer(
        user_id=user.id,
        question_id=q.id,
        topic_id=q.topic_id,
        response=stored_resp,
        is_correct=ok,
        request_key=req_key,
    ))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        if req_key:
            existing = db.scalars(
                select(PracticeAnswer).where(
                    PracticeAnswer.user_id == user.id,
                    PracticeAnswer.request_key == req_key,
                )
            ).first()
            if existing is not None:
                if existing.question_id != q.id or existing.response != stored_resp:
                    raise HTTPException(
                        status.HTTP_409_CONFLICT,
                        "This submission key was already used for a different question or answer.",
                    )
                return _build_eval(existing.is_correct, is_dup=True)
        raise

    return _build_eval(ok, is_dup=False)
