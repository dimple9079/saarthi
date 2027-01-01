"""Deterministic Adaptive Learning Intelligence engine.

Computes learning diagnosis, adaptive practice difficulty, weak concepts, and explainable
curriculum-based revision recommendations strictly from persisted student evidence:
- PracticeAnswer rows (actual practice attempts & correctness)
- AssessmentAttempt rows (actual scores, pass/fail, missed questions)
- TopicProgress rows (ONLY for resume context; lesson completion NEVER counts as mastery)
- Approved CBSE curriculum ordering (Chapter -> Topic order for prerequisite & progression links)

No mastery scores are fabricated and no paid APIs or schema migrations are required.
"""
from typing import Literal

from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.content_access import topic_ids_with_approved_content
from app.models import (
    AssessmentAttempt,
    Chapter,
    ContentStatus,
    PracticeAnswer,
    Question,
    StemInteraction,
    Topic,
    TopicProgress,
    User,
)

MasteryStatus = Literal["not_assessed", "needs_review", "developing", "proficient"]
DifficultyLevel = Literal["foundational", "standard", "challenge"]
RecommendationKind = Literal[
    "revise_prerequisite",
    "alternative_explanation",
    "review_topic",
    "practice_topic",
    "take_assessment",
    "next_topic",
]


class WeakConcept(BaseModel):
    question_id: int
    source: Literal["practice", "assessment"]
    prompt_preview: str
    explanation: str


class TopicDiagnosis(BaseModel):
    topic_id: int
    topic_title: str
    chapter_id: int
    chapter_title: str
    subject_name: str
    class_level: int
    topic_order: int
    lesson_status: str | None = None
    practice_attempts: int = 0
    practice_correct: int = 0
    practice_accuracy_percent: int | None = None
    assessment_attempts: int = 0
    best_assessment_percent: int | None = None
    previous_assessment_percent: int | None = None
    latest_assessment_percent: int | None = None
    improvement_delta_percent: int | None = None
    repeated_mistake_count: int = 0
    hints_used: int = 0
    stem_solutions_viewed: int = 0
    stem_attempts: int = 0
    stem_correct: int = 0
    stem_incorrect: int = 0
    alternative_explanation_recommended: bool = False
    assessment_passed: bool = False
    status: MasteryStatus
    recommended_difficulty: DifficultyLevel
    weak_concepts: list[WeakConcept] = []
    explanation: str


class Recommendation(BaseModel):
    action_type: RecommendationKind
    topic_id: int
    topic_title: str
    chapter_title: str
    subject_name: str
    recommended_difficulty: DifficultyLevel
    reason: str
    next_step: str


class RevisionTask(BaseModel):
    topic_id: int
    topic_title: str
    subject_name: str
    interval_days: int
    due_status: Literal["due_now", "scheduled", "needs_evidence"]
    last_evidence_source: Literal["assessment", "practice", "none"]
    independent_recall: bool
    reason: str


class AdaptiveSummary(BaseModel):
    has_evidence: bool
    completed_chapters: list[str] = []
    topics_to_revise: list[str] = []
    stem_solutions_viewed_total: int = 0
    stem_attempts_total: int = 0
    stem_correct_total: int = 0
    stem_incorrect_total: int = 0
    weak_topics: list[TopicDiagnosis]
    diagnoses: list[TopicDiagnosis]
    recommendations: list[Recommendation]
    revision_schedule: list[RevisionTask] = []


def _pct(correct: int, total: int) -> int | None:
    if total <= 0:
        return None
    return round((correct / total) * 100)


def _classify_status(
    practice_attempts: int,
    practice_pct: int | None,
    assessment_attempts: int,
    best_assess_pct: int | None,
    latest_assess_pct: int | None,
    passed: bool,
) -> tuple[MasteryStatus, DifficultyLevel]:
    if practice_attempts == 0 and assessment_attempts == 0:
        return "not_assessed", "foundational"

    if assessment_attempts > 0:
        if not passed or (latest_assess_pct is not None and latest_assess_pct < 60):
            return "needs_review", "foundational"
        if best_assess_pct is not None and best_assess_pct >= 80:
            return "proficient", "challenge"
        return "developing", "standard"

    # Practice-only evidence (never marks proficient without an assessment).
    if practice_pct is not None and practice_pct < 50:
        return "needs_review", "foundational"
    return "developing", "standard"


def compute_adaptive_summary(db: Session, user: User) -> AdaptiveSummary:
    available_ids = topic_ids_with_approved_content(db)
    if not available_ids:
        return AdaptiveSummary(has_evidence=False, weak_topics=[], diagnoses=[], recommendations=[])

    topics = list(
        db.scalars(
            select(Topic)
            .where(Topic.id.in_(available_ids))
            .options(joinedload(Topic.chapter).joinedload(Chapter.subject))
            .order_by(Topic.chapter_id, Topic.order, Topic.id)
        ).unique()
    )
    topic_map = {t.id: t for t in topics}

    progress_rows = {
        p.topic_id: p
        for p in db.scalars(
            select(TopicProgress).where(TopicProgress.user_id == user.id, TopicProgress.topic_id.in_(available_ids))
        )
    }

    practice_rows = list(
        db.scalars(
            select(PracticeAnswer)
            .where(PracticeAnswer.user_id == user.id, PracticeAnswer.topic_id.in_(available_ids))
            .order_by(PracticeAnswer.answered_at)
        )
    )
    practice_by_topic: dict[int, list[PracticeAnswer]] = {}
    for pr in practice_rows:
        practice_by_topic.setdefault(pr.topic_id, []).append(pr)

    attempt_rows = list(
        db.scalars(
            select(AssessmentAttempt)
            .where(AssessmentAttempt.user_id == user.id, AssessmentAttempt.topic_id.in_(available_ids))
            .order_by(AssessmentAttempt.submitted_at)
        )
    )
    attempts_by_topic: dict[int, list[AssessmentAttempt]] = {}
    for at in attempt_rows:
        attempts_by_topic.setdefault(at.topic_id, []).append(at)

    # Load persisted STEM interactions strictly for this student (viewing never counts as mastery).
    stem_rows = list(
        db.scalars(
            select(StemInteraction).where(StemInteraction.user_id == user.id)
        )
    )
    stem_by_topic: dict[int, list[StemInteraction]] = {}
    stem_viewed_total = 0
    stem_attempts_total = 0
    stem_correct_total = 0
    stem_incorrect_total = 0
    for sr in stem_rows:
        if sr.event_type in ("attempted", "correct"):
            stem_attempts_total += 1
            if sr.is_correct is True:
                stem_correct_total += 1
            elif sr.is_correct is False:
                stem_incorrect_total += 1
        else:
            stem_viewed_total += 1
        if sr.topic_id is not None and sr.topic_id in available_ids:
            stem_by_topic.setdefault(sr.topic_id, []).append(sr)

    # Load approved questions referenced in missed answers for explainable feedback.
    missed_qids: set[int] = set()
    for pr in practice_rows:
        if not pr.is_correct:
            missed_qids.add(pr.question_id)
    for at in attempt_rows:
        for ans in at.answers or []:
            if isinstance(ans, dict) and ans.get("is_correct") is False and isinstance(ans.get("question_id"), int):
                missed_qids.add(ans["question_id"])
    q_map = {
        q.id: q
        for q in db.scalars(
            select(Question).where(Question.id.in_(missed_qids), Question.status == ContentStatus.approved)
        )
    } if missed_qids else {}

    diagnoses: list[TopicDiagnosis] = []
    diag_by_topic: dict[int, TopicDiagnosis] = {}
    has_evidence = bool(practice_rows or attempt_rows or stem_attempts_total > 0)

    for t in topics:
        prog = progress_rows.get(t.id)
        p_list = practice_by_topic.get(t.id, [])
        a_list = attempts_by_topic.get(t.id, [])

        latest_practice: dict[int, PracticeAnswer] = {}
        for pr in p_list:
            latest_practice[pr.question_id] = pr
        p_attempts = len(p_list)
        p_correct_latest = sum(1 for pr in latest_practice.values() if pr.is_correct)
        p_pct = _pct(p_correct_latest, len(latest_practice)) if latest_practice else None

        a_attempts = len(a_list)
        best_a_pct = max((_pct(a.score, a.total) or 0 for a in a_list), default=None) if a_list else None
        latest_a_pct = _pct(a_list[-1].score, a_list[-1].total) if a_list else None
        prev_a_pct = _pct(a_list[-2].score, a_list[-2].total) if len(a_list) >= 2 else None
        improvement_delta = (latest_a_pct - prev_a_pct) if (latest_a_pct is not None and prev_a_pct is not None) else None
        a_passed = any(a.passed for a in a_list)

        wrong_counts: dict[int, int] = {}
        for pr in p_list:
            if not pr.is_correct:
                wrong_counts[pr.question_id] = wrong_counts.get(pr.question_id, 0) + 1
        s_list = stem_by_topic.get(t.id, [])
        s_viewed = sum(1 for sr in s_list if sr.event_type not in ("attempted", "correct"))
        s_attempts = sum(1 for sr in s_list if sr.event_type in ("attempted", "correct"))
        s_correct = sum(1 for sr in s_list if sr.event_type in ("attempted", "correct") and sr.is_correct is True)
        s_incorrect = sum(1 for sr in s_list if sr.event_type in ("attempted", "correct") and sr.is_correct is False)
        repeated_mistakes = sum(1 for c in wrong_counts.values() if c >= 2) + (1 if s_incorrect >= 2 else 0)
        hints_used = int(prog.hints_used or 0) if prog else 0
        alt_explanation = repeated_mistakes >= 1 or hints_used >= 2

        status, difficulty = _classify_status(p_attempts, p_pct, a_attempts, best_a_pct, latest_a_pct, a_passed)
        # Topic-linked independent STEM failures (without passing assessment) flag needs_review;
        # viewed solutions alone NEVER alter status or award mastery.
        if a_attempts == 0 and p_attempts == 0 and s_attempts > 0:
            if s_incorrect >= 2 or (s_incorrect > s_correct):
                status, difficulty = "needs_review", "foundational"
            else:
                status, difficulty = "developing", "standard"

        weak_concepts: list[WeakConcept] = []
        seen_q: set[int] = set()
        if a_list:
            for ans in a_list[-1].answers or []:
                if isinstance(ans, dict) and ans.get("is_correct") is False:
                    qid = ans.get("question_id")
                    if isinstance(qid, int) and qid in q_map and qid not in seen_q:
                        seen_q.add(qid)
                        q = q_map[qid]
                        weak_concepts.append(WeakConcept(
                            question_id=qid,
                            source="assessment",
                            prompt_preview=q.prompt[:160],
                            explanation=q.explanation[:280],
                        ))
        for qid, pr in latest_practice.items():
            if not pr.is_correct and qid in q_map and qid not in seen_q:
                seen_q.add(qid)
                q = q_map[qid]
                weak_concepts.append(WeakConcept(
                    question_id=qid,
                    source="practice",
                    prompt_preview=q.prompt[:160],
                    explanation=q.explanation[:280],
                ))
        weak_concepts = weak_concepts[:4]

        if status == "not_assessed":
            if prog and prog.lesson_status == "completed":
                explanation = "Lesson opened/completed, but no practice or assessment evidence yet. Mastery is not inferred from lesson completion alone."
            else:
                explanation = "No practice or assessment attempts recorded yet."
        elif status == "needs_review":
            if a_list:
                explanation = f"Latest assessment score is {latest_a_pct}% ({a_list[-1].score}/{a_list[-1].total}), below the pass threshold."
            else:
                explanation = f"Latest practice accuracy is {p_pct}% across {len(latest_practice)} question(s)."
        elif status == "developing":
            if a_list:
                explanation = f"Passed with best assessment score {best_a_pct}%. Practice at standard difficulty to reach proficiency."
            else:
                explanation = f"Practice accuracy is {p_pct}%. Take the topic assessment to verify understanding."
        else:
            explanation = f"Proficient with best assessment score {best_a_pct}% across {a_attempts} attempt(s)."

        d = TopicDiagnosis(
            topic_id=t.id,
            topic_title=t.title,
            chapter_id=t.chapter_id,
            chapter_title=t.chapter.title,
            subject_name=t.chapter.subject.name,
            class_level=t.chapter.class_level,
            topic_order=t.order,
            lesson_status=prog.lesson_status if prog else None,
            practice_attempts=p_attempts,
            practice_correct=p_correct_latest,
            practice_accuracy_percent=p_pct,
            assessment_attempts=a_attempts,
            best_assessment_percent=best_a_pct,
            previous_assessment_percent=prev_a_pct,
            latest_assessment_percent=latest_a_pct,
            improvement_delta_percent=improvement_delta,
            repeated_mistake_count=repeated_mistakes,
            hints_used=hints_used,
            stem_solutions_viewed=s_viewed,
            stem_attempts=s_attempts,
            stem_correct=s_correct,
            stem_incorrect=s_incorrect,
            alternative_explanation_recommended=alt_explanation,
            assessment_passed=a_passed,
            status=status,
            recommended_difficulty=difficulty,
            weak_concepts=weak_concepts,
            explanation=explanation,
        )
        diagnoses.append(d)
        diag_by_topic[t.id] = d

    weak_topics = [d for d in diagnoses if d.status == "needs_review"]

    # Build prioritized, explainable recommendations using approved chapter ordering.
    chapters: dict[int, list[Topic]] = {}
    for t in topics:
        chapters.setdefault(t.chapter_id, []).append(t)

    recommendations: list[Recommendation] = []
    recommended_ids: set[int] = set()

    def add_rec(kind: RecommendationKind, topic: Topic, difficulty: DifficultyLevel, reason: str, next_step: str):
        if topic.id in recommended_ids:
            return
        recommended_ids.add(topic.id)
        recommendations.append(Recommendation(
            action_type=kind,
            topic_id=topic.id,
            topic_title=topic.title,
            chapter_title=topic.chapter.title,
            subject_name=topic.chapter.subject.name,
            recommended_difficulty=difficulty,
            reason=reason,
            next_step=next_step,
        ))

    # 1. Prerequisite revision & weak-topic remediation.
    for d in weak_topics:
        siblings = chapters.get(d.chapter_id, [])
        prev = next((s for s in reversed(siblings) if s.order < d.topic_order), None)
        if prev and diag_by_topic[prev.id].status in ("not_assessed", "needs_review"):
            add_rec(
                "revise_prerequisite",
                prev,
                "foundational",
                f"You struggled with {d.topic_title}, and {prev.title} is the prerequisite topic right before it in {d.chapter_title}.",
                f"Revise {prev.title} and try foundational practice first.",
            )
        if d.alternative_explanation_recommended:
            reasons: list[str] = []
            if d.repeated_mistake_count > 0:
                reasons.append(f"repeated mistakes on {d.repeated_mistake_count} question(s)")
            if d.hints_used >= 2:
                reasons.append(f"{d.hints_used} hints requested")
            add_rec(
                "alternative_explanation",
                topic_map[d.topic_id],
                "foundational",
                f"Persistent difficulty detected in {d.topic_title} ({', '.join(reasons)}).",
                f"Ask the AI Teacher for an alternative, step-by-step explanation of {d.topic_title} before retrying practice.",
            )
        add_rec(
            "review_topic",
            topic_map[d.topic_id],
            "foundational",
            d.explanation,
            f"Review the missed concept explanations and retry {d.topic_title} practice at foundational difficulty.",
        )

    # 1b. Non-weak topics where repeated mistakes or heavy hint use signal a conceptual gap.
    for d in diagnoses:
        if d.status != "needs_review" and d.alternative_explanation_recommended:
            reasons = []
            if d.repeated_mistake_count > 0:
                reasons.append(f"repeated mistakes on {d.repeated_mistake_count} question(s)")
            if d.hints_used >= 2:
                reasons.append(f"{d.hints_used} hints requested")
            add_rec(
                "alternative_explanation",
                topic_map[d.topic_id],
                "foundational",
                f"You may benefit from a different explanation of {d.topic_title} ({', '.join(reasons)}).",
                f"Ask the AI Teacher for a simpler analogy or step-by-step example for {d.topic_title}.",
            )

    # 2. Started/completed topics awaiting assessment evidence.
    for d in diagnoses:
        if d.lesson_status in ("started", "completed") and d.assessment_attempts == 0:
            if d.practice_attempts == 0:
                add_rec(
                    "practice_topic",
                    topic_map[d.topic_id],
                    "foundational",
                    f"You have opened {d.topic_title}, but there is no practice or assessment evidence yet.",
                    f"Open practice for {d.topic_title} to check your understanding.",
                )
            else:
                add_rec(
                    "take_assessment",
                    topic_map[d.topic_id],
                    d.recommended_difficulty,
                    f"You practised {d.topic_title} ({d.practice_accuracy_percent}% accuracy) but have not taken the assessment yet.",
                    f"Take the assessment for {d.topic_title} to record verified mastery.",
                )

    # 3. Gradual progression to the next approved topic in the chapter.
    for d in diagnoses:
        if d.status in ("proficient", "developing"):
            siblings = chapters.get(d.chapter_id, [])
            nxt = next((s for s in siblings if s.order > d.topic_order), None)
            if nxt and diag_by_topic[nxt.id].status == "not_assessed":
                add_rec(
                    "next_topic",
                    nxt,
                    "standard" if d.status == "proficient" else "foundational",
                    f"You are {d.status} in {d.topic_title}; {nxt.title} is the next approved topic in {d.chapter_title}.",
                    f"Open {nxt.title} and start the lesson.",
                )

    # 4. If the student is brand new, suggest the first approved topic without inventing mastery.
    if not recommendations and topics:
        first = topics[0]
        add_rec(
            "next_topic",
            first,
            "foundational",
            "No learning evidence recorded yet. Starting from the first approved topic gives a clear baseline.",
            f"Open {first.title} to begin.",
        )

    completed_chapters = [
        ch_topics[0].chapter.title
        for ch_topics in chapters.values()
        if ch_topics and all(diag_by_topic[ct.id].lesson_status == "completed" for ct in ch_topics)
    ]
    topics_to_revise = [d.topic_title for d in weak_topics]

    # Deterministic spaced-revision schedule derived from actual persisted evidence (no duplicate table).
    from datetime import UTC, datetime

    now = datetime.now(UTC)
    revision_schedule: list[RevisionTask] = []
    for d in diagnoses:
        p_list = practice_by_topic.get(d.topic_id, [])
        a_list = attempts_by_topic.get(d.topic_id, [])
        if not p_list and not a_list:
            continue
        last_src: Literal["assessment", "practice", "none"] = "assessment" if a_list else "practice"
        last_ts = a_list[-1].submitted_at if a_list else p_list[-1].answered_at
        if last_ts is not None and last_ts.tzinfo is None:
            last_ts = last_ts.replace(tzinfo=UTC)
        age_days = max(0, (now - last_ts).days) if last_ts else 0
        independent = bool(d.hints_used == 0 and (d.assessment_passed or (d.practice_accuracy_percent or 0) >= 80))
        if d.status == "needs_review" or d.repeated_mistake_count > 0:
            interval = 1
            reason = "Recent errors or weak performance: review within 1 day."
        elif d.status == "proficient" and independent:
            interval = 7 if d.assessment_attempts >= 2 else 4
            reason = f"Independent recall confirmed ({d.best_assessment_percent}% best); spaced interval extended to {interval} days."
        elif d.status == "proficient":
            interval = 3
            reason = f"Proficient with {d.hints_used} hint(s) used; shorter 3-day check keeps recall independent."
        else:
            interval = 2
            reason = "Developing understanding: schedule retrieval practice in 2 days."
        due_status: Literal["due_now", "scheduled", "needs_evidence"] = "due_now" if age_days >= interval else "scheduled"
        revision_schedule.append(RevisionTask(
            topic_id=d.topic_id,
            topic_title=d.topic_title,
            subject_name=d.subject_name,
            interval_days=interval,
            due_status=due_status,
            last_evidence_source=last_src,
            independent_recall=independent,
            reason=reason,
        ))
    revision_schedule.sort(key=lambda r: (0 if r.due_status == "due_now" else 1, r.interval_days, r.topic_id))

    return AdaptiveSummary(
        has_evidence=has_evidence,
        completed_chapters=completed_chapters,
        topics_to_revise=topics_to_revise,
        stem_solutions_viewed_total=stem_viewed_total,
        stem_attempts_total=stem_attempts_total,
        stem_correct_total=stem_correct_total,
        stem_incorrect_total=stem_incorrect_total,
        weak_topics=weak_topics,
        diagnoses=diagnoses,
        recommendations=recommendations[:5],
        revision_schedule=revision_schedule[:8],
    )


_DIFFICULTY_RANK: dict[DifficultyLevel, dict[DifficultyLevel, int]] = {
    "foundational": {"foundational": 0, "standard": 1, "challenge": 2},
    "standard": {"standard": 0, "challenge": 1, "foundational": 2},
    "challenge": {"challenge": 0, "standard": 1, "foundational": 2},
}

_CHALLENGE_HINTS = (
    "why", "explain", "derive", "prove", "show that", "compare",
    "difference", "distinguish", "calculate", "determine", "how does",
)


def infer_question_difficulty(q: Question) -> DifficultyLevel:
    """Deterministically infer practice difficulty from existing approved Question metadata (no DB migration)."""
    prompt = (q.prompt or "").lower()
    word_count = len(prompt.split())
    has_challenge_hint = any(h in prompt for h in _CHALLENGE_HINTS)

    if q.qtype.value == "short_answer":
        return "challenge" if (has_challenge_hint or word_count >= 18) else "standard"
    if q.qtype.value == "numeric":
        return "challenge" if (has_challenge_hint or word_count >= 20) else "standard"
    # MCQ
    if has_challenge_hint and word_count >= 16:
        return "standard"
    return "foundational"


def order_practice_questions(
    questions: list[Question],
    last_results: dict[int, bool],
    target_difficulty: DifficultyLevel,
    diagnosis_status: MasteryStatus,
) -> tuple[list[tuple[Question, DifficultyLevel]], str]:
    """Order approved practice questions using demonstrated student performance.

    Priority:
    1. Previously incorrect questions (immediate remediation of weak concepts).
    2. Difficulty match against target_difficulty (foundational -> standard -> challenge).
    3. Unanswered questions before already-correct questions.
    4. Original curriculum Question.order as stable tie-breaker.
    """
    if not questions:
        return [], "No approved practice questions are available for this topic yet."

    ranks = _DIFFICULTY_RANK[target_difficulty]
    tagged = [(q, infer_question_difficulty(q)) for q in questions]
    missed_count = sum(1 for q, _ in tagged if last_results.get(q.id) is False)

    def sort_key(item: tuple[Question, DifficultyLevel]) -> tuple[int, int, int, int]:
        q, diff = item
        lr = last_results.get(q.id)
        remediation_bucket = 0 if lr is False else 1
        correctness_bucket = 0 if lr is False else (1 if lr is None else 2)
        return (remediation_bucket, ranks[diff], correctness_bucket, q.order)

    ordered = sorted(tagged, key=sort_key)

    if missed_count > 0:
        reason = (
            f"Adaptive order ({target_difficulty} difficulty): {missed_count} previously missed question"
            f"{'' if missed_count == 1 else 's'} placed first for remediation."
        )
    elif diagnosis_status == "proficient":
        reason = "Adaptive order (challenge difficulty): higher-order questions prioritized based on your strong assessment performance."
    elif diagnosis_status == "developing":
        reason = "Adaptive order (standard difficulty): questions ordered for gradual progression."
    elif diagnosis_status == "needs_review":
        reason = "Adaptive order (foundational difficulty): simpler questions placed first to rebuild core concepts."
    else:
        reason = "Adaptive order (foundational difficulty): starting with core questions to establish your baseline."
    return ordered, reason
