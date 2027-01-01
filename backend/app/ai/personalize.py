"""Evidence-based student understanding profile and teaching-strategy selector.

Reuses compute_adaptive_summary() directly — zero duplicate learning-memory storage.

Invariants:
- Never invents mastery scores, weaknesses, or confirmed misconceptions without evidence.
- Distinguishes a single ambiguous error from repeated/probable misconceptions.
- Viewing a solution or completing an explanation alone NEVER grants mastery.
- Strictly student-isolated via authenticated User object.
"""
from typing import Literal

from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.adaptive import TopicDiagnosis, compute_adaptive_summary
from app.models import DiagnosticEvent, User

EvidenceState = Literal[
    "insufficient_evidence",
    "unconfirmed_error",
    "probable_misconception",
    "demonstrated_difficulty",
    "developing",
    "demonstrated_mastery",
]
ConfidenceLevel = Literal["none", "low", "medium", "high"]
MisconceptionCategory = Literal[
    "none",
    "unconfirmed_single_error",
    "repeated_conceptual_error",
    "calculation_or_stem_error",
    "hint_dependency",
]
StrategyName = Literal["simple", "detailed", "example", "exam", "analogy", "guided", "alternative"]
DiagnosticCategory = Literal[
    "conceptual_misunderstanding",
    "formula_selection_error",
    "calculation_error",
    "prerequisite_gap",
    "procedural_error",
    "isolated_error",
    "unknown",
]
DiagnosticStatus = Literal["suspected", "diagnostic_pending", "confirmed", "rejected", "inconclusive"]


class MisconceptionDiagnosis(BaseModel):
    topic_id: int
    concept: str
    category: DiagnosticCategory
    status: DiagnosticStatus
    confidence: ConfidenceLevel
    evidence_refs: list[str]
    reasoning_summary: str
    diagnostic_question: str | None = None
    corrective_strategy: StrategyName


class UnderstandingProfile(BaseModel):
    topic_id: int
    evidence_state: EvidenceState
    confidence: ConfidenceLevel
    misconception_category: MisconceptionCategory
    recommended_strategy: StrategyName
    strategy_reason: str
    hints_used: int = 0
    repeated_mistakes: int = 0
    practice_attempts: int = 0
    practice_correct: int = 0
    stem_attempts: int = 0
    stem_incorrect: int = 0
    stem_solutions_viewed: int = 0
    baseline_percent: float | None = None
    latest_percent: float | None = None
    improvement_delta: float | None = None
    diagnoses: list[MisconceptionDiagnosis] = []


def _profile_from_diagnosis(topic_id: int, td: TopicDiagnosis | None) -> UnderstandingProfile:
    if td is None or (
        td.practice_attempts == 0
        and td.assessment_attempts == 0
        and td.stem_attempts == 0
        and td.hints_used == 0
    ):
        return UnderstandingProfile(
            topic_id=topic_id,
            evidence_state="insufficient_evidence",
            confidence="none",
            misconception_category="none",
            recommended_strategy="simple",
            strategy_reason="Not enough learning evidence on this topic yet — starting with a clear simple explanation.",
            stem_solutions_viewed=td.stem_solutions_viewed if td else 0,
        )

    base = dict(
        topic_id=topic_id,
        hints_used=td.hints_used,
        repeated_mistakes=td.repeated_mistake_count,
        practice_attempts=td.practice_attempts,
        practice_correct=td.practice_correct,
        stem_attempts=td.stem_attempts,
        stem_incorrect=td.stem_incorrect,
        stem_solutions_viewed=td.stem_solutions_viewed,
        baseline_percent=td.previous_assessment_percent,
        latest_percent=td.latest_assessment_percent,
        improvement_delta=td.improvement_delta_percent,
    )

    # 1. Strong independent mastery
    if td.assessment_passed and (td.latest_assessment_percent or 0) >= 80 and td.repeated_mistake_count == 0:
        delta_note = (
            f" (improved by {td.improvement_delta_percent:+.0f}% over previous attempt)"
            if td.improvement_delta_percent is not None and td.improvement_delta_percent > 0
            else ""
        )
        return UnderstandingProfile(
            **base,
            evidence_state="demonstrated_mastery",
            confidence="high" if td.assessment_attempts >= 2 or td.practice_attempts >= 2 else "medium",
            misconception_category="none",
            recommended_strategy="exam",
            strategy_reason=f"Demonstrated mastery on assessment{delta_note} — choosing exam-oriented depth.",
        )

    # 2. Repeated conceptual errors (practice +/or STEM)
    if td.repeated_mistake_count >= 2 or (td.repeated_mistake_count >= 1 and td.stem_incorrect >= 2):
        return UnderstandingProfile(
            **base,
            evidence_state="probable_misconception",
            confidence="medium",
            misconception_category="repeated_conceptual_error",
            recommended_strategy="alternative",
            strategy_reason=(
                f"Repeated mistakes ({td.repeated_mistake_count}) detected across attempts — "
                "switching to an alternative mental model. Confirm with a diagnostic question."
            ),
        )

    # 3. Repeated independent STEM/calculation errors
    if td.stem_incorrect >= 2:
        return UnderstandingProfile(
            **base,
            evidence_state="demonstrated_difficulty",
            confidence="medium",
            misconception_category="calculation_or_stem_error",
            recommended_strategy="example",
            strategy_reason=(
                f"{td.stem_incorrect} incorrect independent STEM attempts — "
                "choosing a worked step-by-step example."
            ),
        )

    # 4. Elevated hint dependency without confirmed mastery
    if td.hints_used >= 2 and not td.assessment_passed:
        return UnderstandingProfile(
            **base,
            evidence_state="demonstrated_difficulty",
            confidence="low",
            misconception_category="hint_dependency",
            recommended_strategy="guided",
            strategy_reason=f"{td.hints_used} hints used without passing assessment — choosing guided Socratic hints.",
        )

    # 5. Single ambiguous error — NEVER treat as confirmed misconception
    total_wrong = (td.practice_attempts - td.practice_correct) + td.stem_incorrect
    if total_wrong == 1 and td.assessment_attempts == 0:
        return UnderstandingProfile(
            **base,
            evidence_state="unconfirmed_error",
            confidence="low",
            misconception_category="unconfirmed_single_error",
            recommended_strategy="guided",
            strategy_reason="One incorrect attempt is insufficient to confirm a misconception — using a guided check question.",
        )

    return UnderstandingProfile(
        **base,
        evidence_state="developing",
        confidence="low" if (td.practice_attempts + td.assessment_attempts) < 2 else "medium",
        misconception_category="none",
        recommended_strategy="detailed",
        strategy_reason="Developing understanding based on recorded attempts — choosing a detailed step-by-step explanation.",
    )


def _diagnoses_from_diagnosis(topic_id: int, td: TopicDiagnosis | None) -> list[MisconceptionDiagnosis]:
    if td is None or (
        td.practice_attempts == 0
        and td.assessment_attempts == 0
        and td.stem_attempts == 0
        and td.hints_used == 0
    ):
        return []

    concept = td.weak_concepts[0].prompt_preview[:80] if td.weak_concepts else td.topic_title
    out: list[MisconceptionDiagnosis] = []

    total_practice_wrong = max(0, td.practice_attempts - td.practice_correct)
    evidence: list[str] = []
    if td.practice_attempts > 0:
        evidence.append(f"practice_attempts={td.practice_attempts},correct={td.practice_correct}")
    if td.repeated_mistake_count > 0:
        evidence.append(f"repeated_mistakes={td.repeated_mistake_count}")
    if td.stem_attempts > 0:
        evidence.append(f"stem_attempts={td.stem_attempts},incorrect={td.stem_incorrect}")
    if td.hints_used > 0:
        evidence.append(f"hints_used={td.hints_used}")
    if td.assessment_attempts > 0:
        evidence.append(f"assessment_attempts={td.assessment_attempts},passed={td.assessment_passed}")

    if td.stem_incorrect >= 2 and total_practice_wrong == 0:
        cat: DiagnosticCategory = "formula_selection_error" if td.hints_used >= 2 else "calculation_error"
        strat: StrategyName = "guided" if cat == "formula_selection_error" else "example"
        out.append(MisconceptionDiagnosis(
            topic_id=topic_id,
            concept=concept,
            category=cat,
            status="suspected",
            confidence="medium",
            evidence_refs=evidence,
            reasoning_summary=(
                f"{td.stem_incorrect} incorrect independent STEM attempts suggest a {cat.replace('_', ' ')}."
            ),
            diagnostic_question="Which formula applies first here, and what values are given with SI units?",
            corrective_strategy=strat,
        ))
    elif td.repeated_mistake_count >= 2 or (td.repeated_mistake_count >= 1 and td.stem_incorrect >= 2):
        out.append(MisconceptionDiagnosis(
            topic_id=topic_id,
            concept=concept,
            category="conceptual_misunderstanding",
            status="suspected",
            confidence="medium",
            evidence_refs=evidence,
            reasoning_summary=(
                "Repeated incorrect attempts suggest a possible conceptual misunderstanding. "
                "Confirm with one targeted diagnostic question before treating it as established."
            ),
            diagnostic_question=f"In your own words, what physical or mathematical meaning does '{td.topic_title}' represent?",
            corrective_strategy="alternative",
        ))
    elif td.hints_used >= 2 and not td.assessment_passed:
        out.append(MisconceptionDiagnosis(
            topic_id=topic_id,
            concept=concept,
            category="prerequisite_gap",
            status="suspected",
            confidence="low",
            evidence_refs=evidence,
            reasoning_summary="Elevated hint dependency without a passing assessment suggests a possible prerequisite gap.",
            diagnostic_question=f"Which basic concept do we need before solving problems in '{td.topic_title}'?",
            corrective_strategy="simple",
        ))
    elif (total_practice_wrong + td.stem_incorrect) == 1 and td.assessment_attempts == 0:
        out.append(MisconceptionDiagnosis(
            topic_id=topic_id,
            concept=concept,
            category="isolated_error",
            status="inconclusive",
            confidence="low",
            evidence_refs=evidence,
            reasoning_summary="One incorrect attempt is insufficient to diagnose a misconception.",
            diagnostic_question=f"Let's check once more: how would you approach the previous question on '{td.topic_title}'?",
            corrective_strategy="guided",
        ))
    return out


def evaluate_diagnostic_outcome(previous_status: DiagnosticStatus, is_correct: bool | None) -> DiagnosticStatus:
    """Update a diagnostic hypothesis conservatively using a student's verified response."""
    if is_correct is True:
        return "rejected"
    if is_correct is None:
        return "inconclusive"
    if previous_status == "diagnostic_pending":
        return "confirmed"
    return "diagnostic_pending"


def _overlay_persisted_events(
    db: Session,
    user: User,
    topic_id: int,
    diagnoses: list[MisconceptionDiagnosis],
) -> list[MisconceptionDiagnosis]:
    events = list(
        db.scalars(
            select(DiagnosticEvent)
            .where(DiagnosticEvent.user_id == user.id, DiagnosticEvent.topic_id == topic_id)
            .order_by(DiagnosticEvent.id.asc())
        ).all()
    )
    if not events:
        return diagnoses
    latest_by_cat: dict[str, DiagnosticEvent] = {}
    count_by_cat: dict[str, int] = {}
    for ev in events:
        latest_by_cat[ev.category] = ev
        count_by_cat[ev.category] = count_by_cat.get(ev.category, 0) + 1
    out: list[MisconceptionDiagnosis] = []
    for d in diagnoses:
        ev = latest_by_cat.get(d.category)
        if ev is not None:
            refs = [*d.evidence_refs, f"diagnostic_events={count_by_cat[d.category]}"]
            out.append(d.model_copy(update={"status": ev.new_status, "evidence_refs": refs}))
        else:
            out.append(d)
    return out


def diagnose_misconceptions(db: Session, user: User, topic_id: int) -> list[MisconceptionDiagnosis]:
    summary = compute_adaptive_summary(db, user)
    td = next((d for d in summary.diagnoses if d.topic_id == topic_id), None)
    return _overlay_persisted_events(db, user, topic_id, _diagnoses_from_diagnosis(topic_id, td))


def build_understanding_profile(db: Session, user: User, topic_id: int) -> UnderstandingProfile:
    summary = compute_adaptive_summary(db, user)
    td = next((d for d in summary.diagnoses if d.topic_id == topic_id), None)
    profile = _profile_from_diagnosis(topic_id, td)
    profile.diagnoses = _overlay_persisted_events(db, user, topic_id, _diagnoses_from_diagnosis(topic_id, td))
    return profile


def format_profile_for_prompt(profile: UnderstandingProfile) -> str | None:
    if profile.evidence_state == "insufficient_evidence":
        return None
    parts = [
        f"evidence_state={profile.evidence_state}",
        f"confidence={profile.confidence}",
        f"misconception={profile.misconception_category}",
        f"hints_used={profile.hints_used}",
        f"repeated_mistakes={profile.repeated_mistakes}",
        f"stem_incorrect={profile.stem_incorrect}",
    ]
    if profile.improvement_delta is not None:
        parts.append(f"improvement_delta_pct={profile.improvement_delta:+.0f}")
    return "; ".join(parts)
