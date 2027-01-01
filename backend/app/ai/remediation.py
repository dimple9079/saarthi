"""Closed-loop Adaptive Learning & Remediation Engine.

Connects SAARTHI's existing engines without duplicating storage or grading:
- UnderstandingProfile (mastery/evidence estimation) from app.ai.personalize
- diagnose_misconceptions() (repeated misconception detection + DiagnosticEvent overlay)
- compute_topic_improvement() (difficulty-aware baseline vs follow-up measurement)
- Approved Question bank selection (fresh, non-overlapping, zero answer-key leak)
"""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.ai.improvement import compute_topic_improvement
from app.ai.personalize import (
    DiagnosticCategory,
    StrategyName,
    build_understanding_profile,
    diagnose_misconceptions,
)
from app.models import (
    ContentStatus,
    DiagnosticEvent,
    PracticeAnswer,
    Question,
    QuestionKind,
    Topic,
    User,
)

RemediationAction = Literal[
    "gather_baseline",
    "remediate_misconception",
    "guided_practice",
    "independent_retest",
    "step_up_challenge",
]
TargetDifficulty = Literal["easy", "medium", "hard"]


class RemedialQuestionRef(BaseModel):
    question_id: int
    qtype: str
    kind: str
    difficulty: str | None = None
    prompt: str
    options: list[dict] | None = None
    unit: str | None = None
    is_fresh_non_overlapping: bool
    route: str


class RemediationPlan(BaseModel):
    topic_id: int
    topic_title: str
    action: RemediationAction
    target_difficulty: TargetDifficulty
    recommended_strategy: StrategyName
    evidence_state: str
    confidence: str
    hints_used: int = Field(ge=0)
    repeated_mistakes: int = Field(ge=0)
    active_misconception_category: DiagnosticCategory | None = None
    active_misconception_status: str | None = None
    active_misconception_summary: str | None = None
    improvement_status: str
    delta_percent: float | None = None
    independent_mastery_proven: bool
    reason: str
    next_question: RemedialQuestionRef | None = None
    available_fresh_count: int = Field(ge=0)
    route: str


def _select_remedial_question(
    db: Session,
    user: User,
    topic_id: int,
    target_difficulty: TargetDifficulty,
) -> tuple[RemedialQuestionRef | None, int]:
    """Select an approved, non-overlapping remedial question without leaking answer keys.

    Prefers unseen practice questions matching target_difficulty (explicit reviewer metadata only).
    Never invents or fabricates questions when the approved bank is exhausted.
    """
    approved_qs = list(
        db.scalars(
            select(Question)
            .where(
                Question.topic_id == topic_id,
                Question.status == ContentStatus.approved,
                Question.kind == QuestionKind.practice,
            )
            .order_by(Question.order, Question.id)
        ).all()
    )
    if not approved_qs:
        return None, 0

    seen_ids = set(
        db.scalars(
            select(PracticeAnswer.question_id).where(PracticeAnswer.user_id == user.id)
        ).all()
    )
    fresh = [q for q in approved_qs if q.id not in seen_ids]
    pool = fresh if fresh else approved_qs
    is_fresh = bool(fresh)

    # Prefer exact explicit difficulty match, then unclassified, then any remaining approved question.
    exact_diff = [q for q in pool if q.difficulty == target_difficulty]
    unclassified = [q for q in pool if q.difficulty is None]
    picked = (exact_diff or unclassified or pool)[0]

    qtype_val = picked.qtype.value if hasattr(picked.qtype, "value") else str(picked.qtype)
    kind_val = picked.kind.value if hasattr(picked.kind, "value") else str(picked.kind)
    return (
        RemedialQuestionRef(
            question_id=picked.id,
            qtype=qtype_val,
            kind=kind_val,
            difficulty=picked.difficulty,
            prompt=picked.prompt,
            options=picked.options,
            unit=picked.unit,
            is_fresh_non_overlapping=is_fresh,
            route=f"/topics/{topic_id}/practice",
        ),
        len(fresh),
    )


def build_remediation_plan(db: Session, user: User, topic_id: int) -> RemediationPlan:
    """Compute a strictly evidence-driven, student-isolated remediation plan for an approved topic."""
    topic = db.get(Topic, topic_id)
    if topic is None:
        raise ValueError(f"Topic {topic_id} not found.")

    profile = build_understanding_profile(db, user, topic_id)
    diagnoses = diagnose_misconceptions(db, user, topic_id)
    improvement = compute_topic_improvement(db, user, topic_id)

    confirmed = next((d for d in diagnoses if d.status in {"confirmed", "diagnostic_pending"}), None)
    suspected = next((d for d in diagnoses if d.status == "suspected"), None)
    active = confirmed or suspected

    # Also honor latest persisted DiagnosticEvent status directly if overlay wasn't attached.
    if confirmed is None:
        ev_rows = list(
            db.scalars(
                select(DiagnosticEvent)
                .where(DiagnosticEvent.user_id == user.id, DiagnosticEvent.topic_id == topic_id)
                .order_by(DiagnosticEvent.created_at.desc(), DiagnosticEvent.id.desc())
            ).all()
        )
        seen_cats: set[str] = set()
        for ev in ev_rows:
            if ev.category in seen_cats:
                continue
            seen_cats.add(ev.category)
            if ev.new_status in {"confirmed", "diagnostic_pending"}:
                persisted_cat = ev.category
                persisted_status = ev.new_status
                break
        else:
            persisted_cat = None
            persisted_status = None
    else:
        persisted_cat = None
        persisted_status = None

    if confirmed is not None:
        action: RemediationAction = "remediate_misconception"
        target_diff: TargetDifficulty = "easy"
        strategy: StrategyName = confirmed.corrective_strategy
        reason = (
            f"Active {confirmed.status.replace('_', ' ')} misconception ({confirmed.category.replace('_', ' ')}) "
            "requires targeted remediation before advancing difficulty."
        )
        route = f"/topics/{topic_id}/ask"
    elif persisted_cat is not None and persisted_status is not None:
        action = "remediate_misconception"
        target_diff = "easy"
        strategy = "alternative"
        reason = (
            f"Active {persisted_status.replace('_', ' ')} misconception ({persisted_cat.replace('_', ' ')}) "
            "recorded in your diagnostic history requires targeted remediation before advancing difficulty."
        )
        route = f"/topics/{topic_id}/ask"
    elif suspected is not None or profile.repeated_mistakes >= 1:
        action = "guided_practice"
        target_diff = "easy"
        strategy = "guided"
        reason = (
            "Repeated or suspected difficulty detected. Offering guided practice with zero-spoiler hints "
            "and a foundational question."
        )
        route = f"/topics/{topic_id}/ask"
    elif profile.evidence_state == "insufficient_evidence":
        action = "gather_baseline"
        target_diff = "easy"
        strategy = "simple"
        reason = "Insufficient independent evidence for this topic yet. Start with an approved baseline question."
        route = f"/topics/{topic_id}/practice"
    elif (
        profile.evidence_state == "demonstrated_mastery"
        and profile.hints_used == 0
        and profile.repeated_mistakes == 0
    ):
        action = "step_up_challenge"
        target_diff = "hard"
        strategy = "exam"
        reason = (
            "Independent understanding demonstrated without hints or repeated mistakes. "
            "Ready for a fresh exam-level challenge question."
        )
        route = f"/topics/{topic_id}/assessment"
    else:
        action = "independent_retest"
        target_diff = "medium"
        strategy = "guided"
        reason = (
            "Prior attempts show partial or hint-assisted progress. Complete a fresh, non-overlapping question "
            "independently to verify learning improvement."
        )
        route = f"/topics/{topic_id}/practice"

    next_q, fresh_count = _select_remedial_question(db, user, topic_id, target_diff)

    return RemediationPlan(
        topic_id=topic_id,
        topic_title=topic.title,
        action=action,
        target_difficulty=target_diff,
        recommended_strategy=strategy,
        evidence_state=profile.evidence_state,
        confidence=profile.confidence,
        hints_used=profile.hints_used,
        repeated_mistakes=profile.repeated_mistakes,
        active_misconception_category=active.category if active else persisted_cat,  # type: ignore[arg-type]
        active_misconception_status=active.status if active else persisted_status,
        active_misconception_summary=(
            active.reasoning_summary
            if active
            else (f"Persisted diagnostic event: {persisted_cat} ({persisted_status})." if persisted_cat else None)
        ),
        improvement_status=improvement.status,
        delta_percent=improvement.delta_percent,
        independent_mastery_proven=bool(improvement.independent_mastery_proven),
        reason=reason,
        next_question=next_q,
        available_fresh_count=fresh_count,
        route=route,
    )
