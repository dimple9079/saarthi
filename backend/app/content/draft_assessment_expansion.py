"""Idempotent draft assessment question expansion (+1 question per approved topic).

Brings all 11 currently approved CBSE Class XI-XII topics from 5 approved assessment
questions to 5 approved + 1 draft (= 6 once independently reviewed and approved).

Strict safeguards:
- Every new question starts as ContentStatus.draft (never auto-approved).
- Every new question keeps difficulty=None (never auto-classified).
- Existing approved questions are never modified or deleted.
- Idempotent by unique (topic_id, kind, slug, language, version).
"""
from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import ContentStatus, Question, QuestionKind, QuestionType, Topic

DRAFT_ASSESSMENT_QUESTIONS: list[dict] = [
    {
        "topic_slug": "position-and-displacement",
        "slug": "m911-disp-signed-1",
        "qtype": QuestionType.numeric,
        "prompt": "An object moves along a straight line from x equals minus 4 metres to x equals plus 12 metres. What is its displacement, in metres?",
        "numeric_answer": 16.0,
        "tolerance": 0.01,
        "unit": "m",
        "explanation": "Displacement equals final position minus initial position: 12 minus (minus 4) equals plus 16 metres.",
        "source_note": "CBSE Class XI Physics (Motion in a Straight Line) — draft awaiting independent teacher review.",
    },
    {
        "topic_slug": "speed-and-velocity",
        "slug": "m911-avg-vel-zero-1",
        "qtype": QuestionType.mcq,
        "prompt": "A runner completes one full circular lap and returns to the starting point in 60 seconds. Which statement is correct?",
        "options": [
            {"id": "a", "text": "Average velocity is zero, while average speed is positive."},
            {"id": "b", "text": "Both average velocity and average speed are zero."},
            {"id": "c", "text": "Average speed is zero, while average velocity is positive."},
            {"id": "d", "text": "Average velocity equals total path length divided by 60 seconds."},
        ],
        "correct_option": "a",
        "explanation": "Displacement is zero for a closed loop, so average velocity is zero. Total path length is non-zero, so average speed is positive.",
        "source_note": "CBSE Class XI Physics (Motion in a Straight Line) — draft awaiting independent teacher review.",
    },
    {
        "topic_slug": "acceleration",
        "slug": "m911-decel-numeric-1",
        "qtype": QuestionType.numeric,
        "prompt": "A cyclist slows uniformly from 20 metres per second to 8 metres per second in 4 seconds. What is the acceleration, in metres per second squared? Include the sign.",
        "numeric_answer": -3.0,
        "tolerance": 0.01,
        "unit": "m/s^2",
        "explanation": "Acceleration equals (v minus u) divided by t: (8 minus 20) divided by 4 equals minus 3 metres per second squared.",
        "source_note": "CBSE Class XI Physics (Motion in a Straight Line) — draft awaiting independent teacher review.",
    },
    {
        "topic_slug": "equations-of-motion",
        "slug": "m911-eq-motion-s-1",
        "qtype": QuestionType.numeric,
        "prompt": "Starting from rest, a cart accelerates uniformly at 4 metres per second squared for 3 seconds. How far does it travel, in metres?",
        "numeric_answer": 18.0,
        "tolerance": 0.01,
        "unit": "m",
        "explanation": "Using s equals u times t plus one half a t squared with u equals 0: s equals 0.5 times 4 times 9 equals 18 metres.",
        "source_note": "CBSE Class XI Physics (Motion in a Straight Line) — draft awaiting independent teacher review.",
    },
    {
        "topic_slug": "motion-graphs",
        "slug": "m911-vt-area-1",
        "qtype": QuestionType.mcq,
        "prompt": "On a velocity-versus-time graph for straight-line motion, what physical quantity does the signed area between the curve and the time axis represent?",
        "options": [
            {"id": "a", "text": "Acceleration"},
            {"id": "b", "text": "Displacement"},
            {"id": "c", "text": "Instantaneous speed"},
            {"id": "d", "text": "Initial position"},
        ],
        "correct_option": "b",
        "explanation": "Velocity integrated over time gives displacement; areas above the time axis are positive and below are negative.",
        "source_note": "CBSE Class XI Physics (Motion in a Straight Line) — draft awaiting independent teacher review.",
    },
    {
        "topic_slug": "rate-laws-and-graphs",
        "slug": "m911-first-order-k-unit-1",
        "qtype": QuestionType.mcq,
        "prompt": "What is the SI unit of the rate constant k for a first-order chemical reaction?",
        "options": [
            {"id": "a", "text": "mol per litre per second"},
            {"id": "b", "text": "per second (s to the power minus 1)"},
            {"id": "c", "text": "litre per mol per second"},
            {"id": "d", "text": "dimensionless"},
        ],
        "correct_option": "b",
        "explanation": "For rate equals k times concentration, k has units of (mol per litre per second) divided by (mol per litre), which simplifies to per second.",
        "source_note": "CBSE Class XII Chemistry (Chemical Kinetics) — draft awaiting independent teacher review.",
    },
    {
        "topic_slug": "arrhenius-and-activation-energy",
        "slug": "m911-arrhenius-slope-1",
        "qtype": QuestionType.mcq,
        "prompt": "In a graph of natural log of rate constant (ln k) on the vertical axis versus reciprocal absolute temperature (1 over T) on the horizontal axis, what is the slope of the straight line?",
        "options": [
            {"id": "a", "text": "Ea divided by R"},
            {"id": "b", "text": "minus Ea divided by R"},
            {"id": "c", "text": "minus Ea divided by 2.303 R"},
            {"id": "d", "text": "ln A"},
        ],
        "correct_option": "b",
        "explanation": "Taking the natural log of k equals A e to the power minus Ea over RT gives ln k equals ln A minus (Ea over R) times (1 over T), so the slope is minus Ea divided by R.",
        "source_note": "CBSE Class XII Chemistry (Chemical Kinetics) — draft awaiting independent teacher review.",
    },
    {
        "topic_slug": "rates-of-change",
        "slug": "m911-deriv-at-2-1",
        "qtype": QuestionType.numeric,
        "prompt": "For the function f of x equals 3 x squared minus 4 x plus 5, what is the value of the derivative f prime at x equals 2?",
        "numeric_answer": 8.0,
        "tolerance": 0.01,
        "unit": None,
        "explanation": "Differentiating term by term gives f prime of x equals 6 x minus 4. At x equals 2, f prime of 2 equals 12 minus 4 equals 8.",
        "source_note": "CBSE Class XII Mathematics (Applications of Derivatives) — draft awaiting independent teacher review.",
    },
    {
        "topic_slug": "increasing-decreasing-extrema",
        "slug": "m911-strict-inc-cond-1",
        "qtype": QuestionType.mcq,
        "prompt": "If a differentiable function f has f prime of x strictly greater than zero for every x in an open interval (a, b), how does f behave on (a, b)?",
        "options": [
            {"id": "a", "text": "It is strictly increasing on (a, b)."},
            {"id": "b", "text": "It is strictly decreasing on (a, b)."},
            {"id": "c", "text": "It is constant on (a, b)."},
            {"id": "d", "text": "It has a local maximum at every point of (a, b)."},
        ],
        "correct_option": "a",
        "explanation": "By the first derivative test, a strictly positive derivative throughout an open interval guarantees the function is strictly increasing on that interval.",
        "source_note": "CBSE Class XII Mathematics (Applications of Derivatives) — draft awaiting independent teacher review.",
    },
    {
        "topic_slug": "population-growth-and-attributes",
        "slug": "m911-pop-change-num-1",
        "qtype": QuestionType.numeric,
        "prompt": "A population starts at 200 individuals. In one year there are 40 births, 15 deaths, 10 immigrants and 5 emigrants. What is the population size at the end of the year?",
        "numeric_answer": 230.0,
        "tolerance": 0.01,
        "unit": "individuals",
        "explanation": "N final equals N initial plus (B plus I) minus (D plus E): 200 plus (40 plus 10) minus (15 plus 5) equals 200 plus 50 minus 20 equals 230.",
        "source_note": "CBSE Class XII Biology (Organisms and Populations) — draft awaiting independent teacher review.",
    },
    {
        "topic_slug": "species-interactions-and-age-structure",
        "slug": "m911-age-pyramid-exp-1",
        "qtype": QuestionType.mcq,
        "prompt": "Which age-pyramid shape indicates an expanding human population?",
        "options": [
            {"id": "a", "text": "A broad pre-reproductive base tapering upward toward older age groups."},
            {"id": "b", "text": "A narrow pre-reproductive base wider in the middle reproductive tier."},
            {"id": "c", "text": "Nearly equal pre-reproductive and reproductive tiers (bell-shaped)."},
            {"id": "d", "text": "A completely inverted triangle widest at the post-reproductive top."},
        ],
        "correct_option": "a",
        "explanation": "An expanding population has a high proportion of young pre-reproductive individuals, giving a broad triangular base.",
        "source_note": "CBSE Class XII Biology (Organisms and Populations) — draft awaiting independent teacher review.",
    },
]


def apply_draft_assessment_expansion(db: Session) -> dict[str, int]:
    inserted = 0
    skipped = 0
    missing = 0
    for item in DRAFT_ASSESSMENT_QUESTIONS:
        topic = db.scalar(select(Topic).where(Topic.slug == item["topic_slug"]))
        if topic is None:
            missing += 1
            continue
        exists = db.scalar(
            select(Question.id).where(
                Question.topic_id == topic.id,
                Question.kind == QuestionKind.assessment,
                Question.slug == item["slug"],
                Question.language == "en",
                Question.version == 1,
            )
        )
        if exists is not None:
            skipped += 1
            continue
        db.add(
            Question(
                topic_id=topic.id,
                kind=QuestionKind.assessment,
                qtype=item["qtype"],
                slug=item["slug"],
                order=6,
                language="en",
                version=1,
                status=ContentStatus.draft,
                prompt=item["prompt"],
                options=item.get("options"),
                correct_option=item.get("correct_option"),
                numeric_answer=item.get("numeric_answer"),
                tolerance=item.get("tolerance"),
                unit=item.get("unit"),
                explanation=item["explanation"],
                source_note=item["source_note"],
                difficulty=None,
            )
        )
        inserted += 1
    db.commit()
    return {"inserted": inserted, "skipped": skipped, "missing": missing}


if __name__ == "__main__":
    from app.db import SessionLocal

    with SessionLocal() as session:
        print("ASSESSMENT_EXPANSION_RESULT:", apply_draft_assessment_expansion(session))
