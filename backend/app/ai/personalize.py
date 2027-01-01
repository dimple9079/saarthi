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
from sqlalchemy.orm import Session

from app.adaptive import TopicDiagnosis, compute_adaptive_summary
from app.models import User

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


def build_understanding_profile(db: Session, user: User, topic_id: int) -> UnderstandingProfile:
    summary = compute_adaptive_summary(db, user)
    td = next((d for d in summary.diagnoses if d.topic_id == topic_id), None)
    return _profile_from_diagnosis(topic_id, td)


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
