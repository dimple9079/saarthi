"""Evidence-based measurable learning improvement analyzer.

Strictly reuses existing PracticeAnswer, AssessmentAttempt (item-level JSON),
Question approval metadata, HintEvent, TopicProgress, AIQueryLog, and
DiagnosticEvent tables — zero duplicate evidence tables and zero fabricated
scores or causal claims.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.content_access import topic_ids_with_approved_content
from app.models import (
    AIQueryLog,
    AssessmentAttempt,
    ContentStatus,
    DiagnosticEvent,
    HintEvent,
    PracticeAnswer,
    Question,
    Topic,
    TopicProgress,
    User,
)

MIN_PHASE_QUESTIONS = 3

ImprovementStatus = Literal[
    "insufficient_evidence",
    "early_positive_signal",
    "improvement_observed",
    "no_measurable_improvement",
    "performance_declined",
]

EvidenceSource = Literal["practice", "assessment"]


DIFFICULTY_LABELS: tuple[str, ...] = ("easy", "medium", "hard")
DIFFICULTY_SCORE: dict[str, int] = {"easy": 1, "medium": 2, "hard": 3}
# Conservative Total Variation Distance threshold: 0.5 * sum(|p(d) - q(d)|) <= 0.20.
# Rejects same-mean different-shape sets (e.g. 3M vs 1E+1M+1H has TVD=0.667) while
# accepting identical proportions with different sample sizes (TVD=0.0).
MAX_DIFFICULTY_TVD = 0.20


class PhaseMetrics(BaseModel):
    sample_size: int = Field(ge=0)
    correct: int = Field(ge=0)
    incorrect: int = Field(ge=0)
    accuracy_percent: float | None = None
    sources: list[str] = Field(default_factory=list)
    difficulty_counts: dict[str, int] = Field(default_factory=dict)
    first_at: str | None = None
    last_at: str | None = None


class InterventionSummary(BaseModel):
    hints_used: int = Field(ge=0)
    hint_events: int = Field(ge=0)
    ai_explanations: int = Field(ge=0)
    diagnostic_events: int = Field(ge=0)
    has_hint_assistance: bool = False


class MisconceptionChangeSummary(BaseModel):
    suspected: int = 0
    diagnostic_pending: int = 0
    confirmed: int = 0
    rejected: int = 0
    inconclusive: int = 0


class LearningImprovementReport(BaseModel):
    topic_id: int
    topic_title: str | None = None
    status: ImprovementStatus
    confidence: Literal["none", "low", "medium"]
    reason_code: str = "insufficient_evidence"
    difficulty_comparability: str = "not_tracked"
    min_questions_per_phase: int = MIN_PHASE_QUESTIONS
    baseline: PhaseMetrics
    followup: PhaseMetrics
    delta_percent: float | None = None
    independent_mastery_proven: bool = False
    interventions: InterventionSummary
    misconceptions: MisconceptionChangeSummary
    caveat: str
    spoken_summary: str


@dataclass(frozen=True)
class _ItemEvidence:
    question_id: int
    is_correct: bool
    timestamp: datetime | None
    source: EvidenceSource
    order_key: int


def _phase_metrics(rows: list[_ItemEvidence], diff_by_qid: dict[int, str | None]) -> PhaseMetrics:
    n = len(rows)
    if n == 0:
        return PhaseMetrics(sample_size=0, correct=0, incorrect=0, sources=[], difficulty_counts={})
    ok = sum(1 for r in rows if r.is_correct)
    pct = round((ok / n) * 100.0, 1)
    sources = sorted({r.source for r in rows})
    d_counts: dict[str, int] = {}
    for r in rows:
        key = diff_by_qid.get(r.question_id) or "unclassified"
        d_counts[key] = d_counts.get(key, 0) + 1
    first_at = rows[0].timestamp.isoformat() if rows[0].timestamp else None
    last_at = rows[-1].timestamp.isoformat() if rows[-1].timestamp else None
    return PhaseMetrics(
        sample_size=n,
        correct=ok,
        incorrect=n - ok,
        accuracy_percent=pct,
        sources=sources,
        difficulty_counts=d_counts,
        first_at=first_at,
        last_at=last_at,
    )


def compute_topic_improvement(db: Session, user: User, topic_id: int) -> LearningImprovementReport:
    topic = db.get(Topic, topic_id)
    title = topic.title if topic is not None else None

    # Only include approved questions belonging to this topic.
    approved_rows = db.execute(
        select(Question.id, Question.difficulty).where(
            Question.topic_id == topic_id,
            Question.status == ContentStatus.approved,
        )
    ).all()
    diff_by_qid: dict[int, str | None] = {
        qid: (d if d in DIFFICULTY_SCORE else None) for qid, d in approved_rows
    }
    approved_qids = set(diff_by_qid.keys())

    stream: list[_ItemEvidence] = []

    practice_rows = list(
        db.scalars(
            select(PracticeAnswer)
            .where(PracticeAnswer.user_id == user.id, PracticeAnswer.topic_id == topic_id)
            .order_by(PracticeAnswer.answered_at.asc(), PracticeAnswer.id.asc())
        ).all()
    )
    for pa in practice_rows:
        if pa.question_id in approved_qids:
            stream.append(_ItemEvidence(
                question_id=pa.question_id,
                is_correct=bool(pa.is_correct),
                timestamp=pa.answered_at,
                source="practice",
                order_key=pa.id,
            ))

    # Extract strictly persisted item-level results from AssessmentAttempt.answers.
    # Aggregate-only attempts (empty answers or missing boolean is_correct) are NEVER inferred.
    attempt_rows = list(
        db.scalars(
            select(AssessmentAttempt)
            .where(AssessmentAttempt.user_id == user.id, AssessmentAttempt.topic_id == topic_id)
            .order_by(AssessmentAttempt.submitted_at.asc(), AssessmentAttempt.id.asc())
        ).all()
    )
    for att in attempt_rows:
        if not isinstance(att.answers, list) or len(att.answers) == 0:
            continue
        for idx, item in enumerate(att.answers):
            if not isinstance(item, dict):
                continue
            qid = item.get("question_id")
            is_ok = item.get("is_correct")
            if isinstance(qid, int) and isinstance(is_ok, bool) and qid in approved_qids:
                stream.append(_ItemEvidence(
                    question_id=qid,
                    is_correct=is_ok,
                    timestamp=att.submitted_at,
                    source="assessment",
                    order_key=att.id * 1000 + idx,
                ))

    stream.sort(key=lambda r: (
        r.timestamp.timestamp() if r.timestamp is not None else 0.0,
        0 if r.source == "practice" else 1,
        r.order_key,
    ))

    # Distinct question IDs only; strictly non-overlapping baseline vs follow-up.
    baseline_rows: list[_ItemEvidence] = []
    baseline_qids: set[int] = set()
    followup_rows: list[_ItemEvidence] = []
    followup_qids: set[int] = set()

    for ev in stream:
        if len(baseline_rows) < MIN_PHASE_QUESTIONS:
            if ev.question_id not in baseline_qids:
                baseline_rows.append(ev)
                baseline_qids.add(ev.question_id)
        else:
            if ev.question_id not in baseline_qids and ev.question_id not in followup_qids:
                followup_rows.append(ev)
                followup_qids.add(ev.question_id)

    tp = db.scalar(
        select(TopicProgress).where(TopicProgress.user_id == user.id, TopicProgress.topic_id == topic_id)
    )
    hints_used = tp.hints_used if tp is not None else 0
    hint_events = int(
        db.scalar(
            select(func.count(HintEvent.id)).where(
                HintEvent.user_id == user.id,
                HintEvent.topic_id == topic_id,
            )
        ) or 0
    )
    ai_explanations = int(
        db.scalar(
            select(func.count(AIQueryLog.id)).where(
                AIQueryLog.user_id == user.id,
                AIQueryLog.topic_id == topic_id,
                AIQueryLog.outcome == "answered",
            )
        ) or 0
    )
    diag_rows = list(
        db.scalars(
            select(DiagnosticEvent)
            .where(DiagnosticEvent.user_id == user.id, DiagnosticEvent.topic_id == topic_id)
            .order_by(DiagnosticEvent.id.asc())
        ).all()
    )
    latest_diag: dict[str, str] = {}
    for ev in diag_rows:
        latest_diag[ev.category] = ev.new_status
    misc = MisconceptionChangeSummary(
        suspected=sum(1 for v in latest_diag.values() if v == "suspected"),
        diagnostic_pending=sum(1 for v in latest_diag.values() if v == "diagnostic_pending"),
        confirmed=sum(1 for v in latest_diag.values() if v == "confirmed"),
        rejected=sum(1 for v in latest_diag.values() if v == "rejected"),
        inconclusive=sum(1 for v in latest_diag.values() if v == "inconclusive"),
    )
    has_hints = hints_used > 0 or hint_events > 0
    interventions = InterventionSummary(
        hints_used=hints_used,
        hint_events=hint_events,
        ai_explanations=ai_explanations,
        diagnostic_events=len(diag_rows),
        has_hint_assistance=has_hints,
    )

    b_metrics = _phase_metrics(baseline_rows, diff_by_qid)
    f_metrics = _phase_metrics(followup_rows, diff_by_qid)

    if b_metrics.sample_size < MIN_PHASE_QUESTIONS or f_metrics.sample_size < MIN_PHASE_QUESTIONS:
        need_b = max(0, MIN_PHASE_QUESTIONS - b_metrics.sample_size)
        need_f = max(0, MIN_PHASE_QUESTIONS - f_metrics.sample_size)
        reason = "insufficient_baseline" if need_b > 0 else "insufficient_followup"
        return LearningImprovementReport(
            topic_id=topic_id,
            topic_title=title,
            status="insufficient_evidence",
            confidence="none",
            reason_code=reason,
            difficulty_comparability="not_tracked",
            baseline=b_metrics,
            followup=f_metrics,
            delta_percent=None,
            independent_mastery_proven=False,
            interventions=interventions,
            misconceptions=misc,
            caveat=(
                f"At least {MIN_PHASE_QUESTIONS} distinct approved questions in baseline and "
                f"{MIN_PHASE_QUESTIONS} fresh non-overlapping approved questions in follow-up are required before comparing."
            ),
            spoken_summary=(
                f"Insufficient evidence on {title or f'topic {topic_id}'}. "
                f"Baseline has {b_metrics.sample_size} of {MIN_PHASE_QUESTIONS} distinct questions"
                f" and follow-up has {f_metrics.sample_size} of {MIN_PHASE_QUESTIONS}."
                + (f" Answer {need_b} more baseline" if need_b else f" Answer {need_f} more fresh follow-up")
                + " questions to compare performance."
            ),
        )

    assert b_metrics.accuracy_percent is not None and f_metrics.accuracy_percent is not None
    mixed_sources = b_metrics.sources != f_metrics.sources
    if mixed_sources:
        return LearningImprovementReport(
            topic_id=topic_id,
            topic_title=title,
            status="insufficient_evidence",
            confidence="none",
            reason_code="mixed_evidence_sources",
            difficulty_comparability="not_tracked",
            baseline=b_metrics,
            followup=f_metrics,
            delta_percent=None,
            independent_mastery_proven=False,
            interventions=interventions,
            misconceptions=misc,
            caveat=(
                f"Baseline ({', '.join(b_metrics.sources)}) and follow-up ({', '.join(f_metrics.sources)}) "
                "use different evidence sources. Raw accuracy is shown for transparency, but no directional "
                "improvement delta is computed."
            ),
            spoken_summary=(
                f"Insufficient comparable evidence on {title or f'topic {topic_id}'}. "
                f"Baseline ({', '.join(b_metrics.sources)}): {b_metrics.accuracy_percent:.0f}% ({b_metrics.correct}/{b_metrics.sample_size}). "
                f"Follow-up ({', '.join(f_metrics.sources)}): {f_metrics.accuracy_percent:.0f}% ({f_metrics.correct}/{f_metrics.sample_size}). "
                "No directional change is reported because the sources differ."
            ),
        )

    b_scores = [DIFFICULTY_SCORE[diff_by_qid[r.question_id]] for r in baseline_rows if diff_by_qid.get(r.question_id) in DIFFICULTY_SCORE]
    f_scores = [DIFFICULTY_SCORE[diff_by_qid[r.question_id]] for r in followup_rows if diff_by_qid.get(r.question_id) in DIFFICULTY_SCORE]
    if len(b_scores) < len(baseline_rows) or len(f_scores) < len(followup_rows):
        return LearningImprovementReport(
            topic_id=topic_id,
            topic_title=title,
            status="insufficient_evidence",
            confidence="none",
            reason_code="difficulty_unclassified",
            difficulty_comparability="not_tracked",
            baseline=b_metrics,
            followup=f_metrics,
            delta_percent=None,
            independent_mastery_proven=False,
            interventions=interventions,
            misconceptions=misc,
            caveat=(
                "Question difficulty is not yet classified for all items in both phases. "
                "Raw accuracy is shown for transparency, but no directional improvement delta is computed."
            ),
            spoken_summary=(
                f"Insufficient comparable evidence on {title or f'topic {topic_id}'}. "
                f"Baseline: {b_metrics.accuracy_percent:.0f}% ({b_metrics.correct}/{b_metrics.sample_size}). "
                f"Follow-up: {f_metrics.accuracy_percent:.0f}% ({f_metrics.correct}/{f_metrics.sample_size}). "
                "No directional change is reported because question difficulty is not yet classified."
            ),
        )

    b_props = {d: b_metrics.difficulty_counts.get(d, 0) / b_metrics.sample_size for d in DIFFICULTY_LABELS}
    f_props = {d: f_metrics.difficulty_counts.get(d, 0) / f_metrics.sample_size for d in DIFFICULTY_LABELS}
    tvd = round(0.5 * sum(abs(b_props[d] - f_props[d]) for d in DIFFICULTY_LABELS), 3)
    if tvd > MAX_DIFFICULTY_TVD:
        return LearningImprovementReport(
            topic_id=topic_id,
            topic_title=title,
            status="insufficient_evidence",
            confidence="none",
            reason_code="difficulty_mismatch",
            difficulty_comparability="not_comparable",
            baseline=b_metrics,
            followup=f_metrics,
            delta_percent=None,
            independent_mastery_proven=False,
            interventions=interventions,
            misconceptions=misc,
            caveat=(
                "Baseline and follow-up question sets have materially different difficulty distributions "
                f"(Total Variation Distance {tvd:.3f} exceeds threshold {MAX_DIFFICULTY_TVD:.2f}). "
                "Raw accuracy is shown for transparency, but no directional improvement delta is computed."
            ),
            spoken_summary=(
                f"Insufficient comparable evidence on {title or f'topic {topic_id}'}. "
                "No directional change is reported because baseline and follow-up difficulty distributions differ."
            ),
        )

    delta = round(f_metrics.accuracy_percent - b_metrics.accuracy_percent, 1)
    if delta >= 15.0:
        status: ImprovementStatus = "improvement_observed"
    elif delta > 0.0:
        status = "early_positive_signal"
    elif delta == 0.0:
        status = "no_measurable_improvement"
    else:
        status = "performance_declined"

    reason_code = "comparable_items"
    total_sample = b_metrics.sample_size + f_metrics.sample_size
    confidence: Literal["low", "medium"] = "medium" if (total_sample >= 8 and not has_hints) else "low"
    caveat = (
        "Early learning signal based on same-source, difficulty-comparable persisted item-level evidence — "
        "not proof of mastery or causal teaching effectiveness."
    )
    if has_hints:
        caveat += " Hints were used on this topic, so performance is not labeled as independent mastery."

    label = status.replace("_", " ")
    return LearningImprovementReport(
        topic_id=topic_id,
        topic_title=title,
        status=status,
        confidence=confidence,
        reason_code=reason_code,
        difficulty_comparability="comparable",
        baseline=b_metrics,
        followup=f_metrics,
        delta_percent=delta,
        independent_mastery_proven=False,
        interventions=interventions,
        misconceptions=misc,
        caveat=caveat,
        spoken_summary=(
            f"On {title or f'topic {topic_id}'}: {label}. "
            f"Baseline {b_metrics.accuracy_percent:.0f}% ({b_metrics.correct}/{b_metrics.sample_size}) "
            f"to follow-up {f_metrics.accuracy_percent:.0f}% ({f_metrics.correct}/{f_metrics.sample_size}), "
            f"change {delta:+.0f}%."
            + (" Hints were used, so this is not independent mastery." if has_hints else "")
        ),
    )


def compute_improvement_summary(db: Session, user: User) -> list[LearningImprovementReport]:
    approved = topic_ids_with_approved_content(db)
    p_ids = set(
        db.scalars(select(PracticeAnswer.topic_id).where(PracticeAnswer.user_id == user.id).distinct()).all()
    )
    a_ids = set(
        db.scalars(select(AssessmentAttempt.topic_id).where(AssessmentAttempt.user_id == user.id).distinct()).all()
    )
    topic_ids = sorted(tid for tid in (p_ids | a_ids) if tid in approved)
    return [compute_topic_improvement(db, user, tid) for tid in topic_ids]
