"""Adaptive Socratic teaching and progressive hint engine.

Reuses UnderstandingProfile, DiagnosticEvent overlays, approved Topic/Question
records, and TopicProgress.hints_used without introducing any duplicate chatbot,
quiz engine, or learning-history storage table.
"""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

from app.ai.personalize import MisconceptionDiagnosis, StrategyName, UnderstandingProfile

SocraticStage = Literal[
    "assessing",
    "questioning",
    "hinting",
    "guided_practice",
    "corrective_explanation",
    "independent_check",
    "completed",
    "paused",
]

DifficultyLevel = Literal[1, 2, 3]
SubjectFocus = Literal["physics", "mathematics", "chemistry", "biology", "science"]

HINT_LABELS: dict[int, str] = {
    1: "Conceptual nudge",
    2: "Relevant principle or formula",
    3: "Guided first step",
    4: "Partial worked reasoning",
    5: "Full grounded explanation",
}

SUBJECT_CUES: dict[SubjectFocus, dict[str, str]] = {
    "physics": {
        "nudge": "List the known quantities, the unknown quantity, and their SI units before choosing an approach.",
        "principle": "Check which physical law or relation connects those exact quantities before calculating.",
        "first_step": "Write down the given values in SI units and identify the direction or sign convention.",
        "partial": "Substitute the known symbols into the relation first, keeping units attached, and pause before the final number.",
        "check": "Does the sign and unit of your reasoning match the physical situation?",
    },
    "mathematics": {
        "nudge": "Identify what the question asks you to find and which mathematical rule or operation applies first.",
        "principle": "Recall the exact definition, identity, or theorem from the approved lesson that governs this expression.",
        "first_step": "Break the problem into the smallest first transformation without jumping to the final value.",
        "partial": "Complete the first algebraic step carefully and check whether each term is simplified consistently.",
        "check": "Try checking whether your reasoning satisfies the original equation or condition.",
    },
    "chemistry": {
        "nudge": "Identify the reactants, products, or species involved and note what must be conserved.",
        "principle": "Check conservation of atoms/charge or the reaction law from the approved lesson before adjusting values.",
        "first_step": "Count or list each key species on both sides (or identify the given rate/concentration terms).",
        "partial": "Apply the conservation constraint step by step, verifying one element or condition at a time.",
        "check": "Confirm that nothing is created, lost, or left unbalanced in your reasoning.",
    },
    "biology": {
        "nudge": "Start by clarifying the exact biological term or prerequisite process named in the question.",
        "principle": "Connect that term to its structure, function, or inheritance rule from the approved lesson.",
        "first_step": "Separate what is a recall fact from what follows by cause-and-effect or genetic cross logic.",
        "partial": "Trace the first biological step in sequence and see which outcome options remain consistent.",
        "check": "Can you explain why the alternative explanation or option does not fit the biological process?",
    },
    "science": {
        "nudge": "Break the question into what you already know and what concept from the lesson it is testing.",
        "principle": "Recall the core principle from the approved lesson that directly links those ideas.",
        "first_step": "Focus on the very first step of the reasoning before attempting the final answer.",
        "partial": "Work through the first part logically and check whether each assumption matches the question.",
        "check": "Check whether your reasoning directly answers what the question asked.",
    },
}


class SocraticHintResult(BaseModel):
    topic_id: int
    question_id: int
    subject_focus: SubjectFocus
    level: int = Field(ge=1, le=5)
    hint_label: str
    hint: str
    stage: SocraticStage
    next_stage: SocraticStage
    reveals_answer: bool
    hints_used: int = Field(ge=0)
    next_hint_level: int | None = None
    recommended_strategy: StrategyName


class SocraticDecision(BaseModel):
    stage: SocraticStage
    difficulty: DifficultyLevel
    recommended_strategy: StrategyName
    subject_focus: SubjectFocus
    reason: str
    next_hint_level: int | None = None
    ask_clarification: bool = False
    reveal_full: bool = False


def resolve_subject_focus(subject_name: str | None) -> SubjectFocus:
    low = (subject_name or "").strip().lower()
    if "phys" in low:
        return "physics"
    if "math" in low:
        return "mathematics"
    if "chem" in low:
        return "chemistry"
    if "bio" in low:
        return "biology"
    return "science"


def select_adaptive_difficulty(profile: UnderstandingProfile, diagnoses: list[MisconceptionDiagnosis]) -> DifficultyLevel:
    """Bound difficulty to 1..3 strictly from verified evidence.

    Heavy hint dependency never auto-promotes a student to level 3 mastery.
    """
    has_conceptual = any(
        d.category in {"conceptual_misunderstanding", "prerequisite_gap"}
        and d.status in {"suspected", "diagnostic_pending", "confirmed"}
        for d in diagnoses
    )
    if profile.evidence_state == "insufficient_evidence" or has_conceptual:
        return 1
    if (
        profile.evidence_state == "demonstrated_mastery"
        and profile.hints_used == 0
        and profile.repeated_mistakes == 0
    ):
        return 3
    return 2


def select_socratic_response(
    profile: UnderstandingProfile,
    diagnoses: list[MisconceptionDiagnosis],
    subject_name: str | None = None,
    *,
    is_correct: bool | None = None,
    hints_used_this_question: int = 0,
    student_requested_simpler: bool = False,
    student_requested_answer: bool = False,
    paused: bool = False,
) -> SocraticDecision:
    subject = resolve_subject_focus(subject_name)
    difficulty = select_adaptive_difficulty(profile, diagnoses)

    if paused:
        return SocraticDecision(
            stage="paused",
            difficulty=difficulty,
            recommended_strategy=profile.recommended_strategy,
            subject_focus=subject,
            reason="Session paused at the student's request. Ready to resume from the same stage.",
        )

    if student_requested_answer:
        return SocraticDecision(
            stage="completed",
            difficulty=difficulty,
            recommended_strategy="detailed",
            subject_focus=subject,
            reason="Student explicitly requested the full grounded explanation.",
            reveal_full=True,
        )

    if student_requested_simpler:
        return SocraticDecision(
            stage="corrective_explanation",
            difficulty=1,
            recommended_strategy="simple",
            subject_focus=subject,
            reason="Student requested a simpler explanation — switching to plain everyday language.",
        )

    if is_correct is True:
        if hints_used_this_question > 0 or profile.hints_used >= 2:
            return SocraticDecision(
                stage="independent_check",
                difficulty=min(difficulty, 2),  # type: ignore[arg-type]
                recommended_strategy="guided",
                subject_focus=subject,
                reason="Correct answer followed hints — checking once more independently before increasing difficulty.",
            )
        next_diff: DifficultyLevel = 3 if difficulty >= 2 else 2
        return SocraticDecision(
            stage="independent_check" if next_diff < 3 else "completed",
            difficulty=next_diff,
            recommended_strategy="exam",
            subject_focus=subject,
            reason="Independent correct answer — ready to step up gradually.",
        )

    if is_correct is None and profile.evidence_state != "insufficient_evidence":
        return SocraticDecision(
            stage="questioning",
            difficulty=difficulty,
            recommended_strategy="guided",
            subject_focus=subject,
            reason="Answer is ambiguous — asking one focused clarifying question before judging.",
            ask_clarification=True,
        )

    has_repeated = profile.repeated_mistakes >= 1 or any(
        d.status in {"diagnostic_pending", "confirmed"} for d in diagnoses
    )
    if is_correct is False and has_repeated:
        return SocraticDecision(
            stage="corrective_explanation",
            difficulty=1,
            recommended_strategy="alternative",
            subject_focus=subject,
            reason="Repeated error detected — shifting to an alternative explanation and linked diagnostic lifecycle.",
            next_hint_level=min(hints_used_this_question + 1, 4),
        )

    if is_correct is False:
        next_hint = min(hints_used_this_question + 1, 4)
        return SocraticDecision(
            stage="hinting",
            difficulty=difficulty,
            recommended_strategy="guided",
            subject_focus=subject,
            reason="First or isolated mistake — offering the next progressive hint without revealing the answer.",
            next_hint_level=next_hint,
        )

    if profile.evidence_state == "insufficient_evidence":
        return SocraticDecision(
            stage="assessing",
            difficulty=1,
            recommended_strategy="simple",
            subject_focus=subject,
            reason="Not enough independent evidence yet — starting with a foundational diagnostic question.",
            next_hint_level=1,
        )

    return SocraticDecision(
        stage="guided_practice",
        difficulty=difficulty,
        recommended_strategy=profile.recommended_strategy,
        subject_focus=subject,
        reason=profile.strategy_reason,
        next_hint_level=1,
    )


def build_socratic_hint(
    *,
    topic_id: int,
    topic_title: str,
    subject_name: str | None,
    question_id: int,
    question_prompt: str,
    hint_level: int,
    previous_hint_level: int | None,
    explanation_text: str,
    hints_used_total: int,
    reveal_full: bool = False,
) -> SocraticHintResult:
    """Build a strictly grounded, non-spoiler progressive hint (levels 1..4) or final explanation (5).

    Never repeats the exact same hint level consecutively unless already at level 4.
    Never invents formulas, numbers, or academic facts.
    """
    subject = resolve_subject_focus(subject_name)
    cues = SUBJECT_CUES[subject]

    if reveal_full:
        return SocraticHintResult(
            topic_id=topic_id,
            question_id=question_id,
            subject_focus=subject,
            level=5,
            hint_label=HINT_LABELS[5],
            hint=explanation_text.strip() or f"Review the approved lesson section on '{topic_title}' for the complete solution.",
            stage="corrective_explanation",
            next_stage="independent_check",
            reveals_answer=True,
            hints_used=hints_used_total,
            next_hint_level=None,
            recommended_strategy="detailed",
        )

    level = max(1, min(int(hint_level), 4))
    if previous_hint_level is not None and level == previous_hint_level and level < 4:
        level += 1

    if level == 1:
        text = f"Hint 1 (Conceptual nudge for '{topic_title}'): {cues['nudge']}"
        stage: SocraticStage = "hinting"
        next_stage: SocraticStage = "hinting"
        strat: StrategyName = "guided"
    elif level == 2:
        text = f"Hint 2 (Relevant principle for '{topic_title}'): {cues['principle']}"
        stage = "hinting"
        next_stage = "guided_practice"
        strat = "guided"
    elif level == 3:
        text = f"Hint 3 (Guided first step): {cues['first_step']} Question focus: {question_prompt[:140]}"
        stage = "guided_practice"
        next_stage = "guided_practice"
        strat = "example"
    else:
        text = f"Hint 4 (Partial worked reasoning — final answer withheld): {cues['partial']} {cues['check']}"
        stage = "guided_practice"
        next_stage = "independent_check"
        strat = "alternative"

    return SocraticHintResult(
        topic_id=topic_id,
        question_id=question_id,
        subject_focus=subject,
        level=level,
        hint_label=HINT_LABELS[level],
        hint=text,
        stage=stage,
        next_stage=next_stage,
        reveals_answer=False,
        hints_used=hints_used_total,
        next_hint_level=level + 1 if level < 4 else None,
        recommended_strategy=strat,
    )
