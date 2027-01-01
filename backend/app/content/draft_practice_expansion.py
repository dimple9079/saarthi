"""Idempotent draft practice question expansion (+3 questions per approved topic).

Brings all 11 currently approved CBSE Class XI-XII topics from 3 approved practice
questions to 3 approved + 3 draft (= 6 same-source practice items once independently
reviewed and approved, matching the 3 baseline + 3 follow-up comparison requirement).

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

def _mcq(topic_slug: str, slug: str, order: int, prompt: str, options: list[tuple[str, str]], correct: str, explanation: str, src: str) -> dict:
    return {
        "topic_slug": topic_slug,
        "slug": slug,
        "order": order,
        "qtype": QuestionType.mcq,
        "prompt": prompt,
        "options": [{"id": oid, "text": txt} for oid, txt in options],
        "correct_option": correct,
        "explanation": explanation,
        "source_note": f"{src} — draft awaiting independent teacher review.",
    }


def _num(topic_slug: str, slug: str, order: int, prompt: str, ans: float, unit: str | None, explanation: str, src: str) -> dict:
    return {
        "topic_slug": topic_slug,
        "slug": slug,
        "order": order,
        "qtype": QuestionType.numeric,
        "prompt": prompt,
        "numeric_answer": ans,
        "tolerance": 0.01,
        "unit": unit,
        "explanation": explanation,
        "source_note": f"{src} — draft awaiting independent teacher review.",
    }


P11 = "CBSE Class XI Physics (Motion in a Straight Line)"
C12 = "CBSE Class XII Chemistry (Chemical Kinetics)"
M12 = "CBSE Class XII Mathematics (Applications of Derivatives)"
B12 = "CBSE Class XII Biology (Organisms and Populations)"

DRAFT_PRACTICE_QUESTIONS: list[dict] = [
    # 1. position-and-displacement
    _num("position-and-displacement", "m92-pos-p4", 4, "An ant moves from x equals 2 metres to x equals minus 6 metres along a straight ruler. What is its displacement in metres? Include the sign.", -8.0, "m", "Displacement equals final position minus initial position: minus 6 minus 2 equals minus 8 metres.", P11),
    _num("position-and-displacement", "m92-pos-p5", 5, "A walker goes 15 metres east and then 10 metres west along a straight line. What is the total path length in metres?", 25.0, "m", "Path length adds every segment regardless of direction: 15 plus 10 equals 25 metres.", P11),
    _mcq("position-and-displacement", "m92-pos-p6", 6, "Which quantity can be negative, zero, or positive depending on the choice of origin and positive axis?", [("a", "Path length"), ("b", "Position coordinate"), ("c", "Total distance walked"), ("d", "Time interval")], "b", "Position is a signed coordinate relative to the chosen origin and positive direction.", P11),

    # 2. speed-and-velocity
    _num("speed-and-velocity", "m92-vel-p4", 4, "A bus travels 120 metres in 8 seconds along a straight road in the positive direction. What is its average velocity in metres per second?", 15.0, "m/s", "Average velocity equals displacement divided by time: 120 divided by 8 equals 15 metres per second.", P11),
    _mcq("speed-and-velocity", "m92-vel-p5", 5, "What is the relationship between instantaneous speed and the magnitude of instantaneous velocity?", [("a", "Instantaneous speed is always smaller"), ("b", "They are always equal"), ("c", "Instantaneous speed is always larger"), ("d", "They are unrelated")], "b", "Over an infinitesimally small time interval, path length equals magnitude of displacement, so both have the same value.", P11),
    _num("speed-and-velocity", "m92-vel-p6", 6, "A train moves at 72 kilometres per hour. Convert this speed to metres per second.", 20.0, "m/s", "Multiply by 5 divided by 18: 72 times 5 divided by 18 equals 20 metres per second.", P11),

    # 3. acceleration
    _num("acceleration", "m92-acc-p4", 4, "A scooter accelerates uniformly from 5 metres per second to 17 metres per second in 6 seconds. Find its acceleration in metres per second squared.", 2.0, "m/s^2", "Acceleration equals (17 minus 5) divided by 6 equals 12 divided by 6 equals 2 metres per second squared.", P11),
    _mcq("acceleration", "m92-acc-p5", 5, "When a car moving in the positive direction applies brakes and slows down, what is the sign of its acceleration?", [("a", "Positive"), ("b", "Negative"), ("c", "Zero"), ("d", "Undefined")], "b", "Because velocity decreases in the positive direction, change in velocity is negative, so acceleration is negative.", P11),
    _mcq("acceleration", "m92-acc-p6", 6, "If an object has zero acceleration throughout a time interval, how does its velocity behave?", [("a", "Velocity must be zero"), ("b", "Velocity increases steadily"), ("c", "Velocity stays constant"), ("d", "Velocity reverses sign")], "c", "Zero acceleration means zero rate of change of velocity, so velocity remains constant (possibly non-zero).", P11),

    # 4. equations-of-motion
    _num("equations-of-motion", "m92-eqm-p4", 4, "A car moving at 10 metres per second accelerates at 2 metres per second squared for 5 seconds. What is its final velocity in metres per second?", 20.0, "m/s", "Using v equals u plus a t: 10 plus 2 times 5 equals 20 metres per second.", P11),
    _num("equations-of-motion", "m92-eqm-p5", 5, "An object starts from rest and reaches a speed of 10 metres per second under constant acceleration of 5 metres per second squared. How much distance does it cover in metres?", 10.0, "m", "Using v squared equals u squared plus 2 a s: 100 equals 0 plus 10 s, so s equals 10 metres.", P11),
    _mcq("equations-of-motion", "m92-eqm-p6", 6, "Which condition must hold for the standard kinematic equations such as v equals u plus a t to be valid?", [("a", "Zero initial velocity"), ("b", "Constant acceleration"), ("c", "Circular motion"), ("d", "Increasing acceleration")], "b", "The standard SUVAT kinematic equations are derived assuming constant (uniform) acceleration.", P11),

    # 5. motion-graphs
    _mcq("motion-graphs", "m92-grp-p4", 4, "What does a horizontal straight line above the time axis on a position-time graph represent?", [("a", "Uniform positive velocity"), ("b", "Uniform acceleration"), ("c", "Object at rest"), ("d", "Negative velocity")], "c", "Zero slope on a position-time graph means the position does not change with time, so the object is at rest.", P11),
    _num("motion-graphs", "m92-grp-p5", 5, "A velocity-time graph is a horizontal line at v equals 6 metres per second from t equals 0 to t equals 5 seconds. What is the displacement in metres?", 30.0, "m", "Area of the rectangle under the graph is height times width: 6 times 5 equals 30 metres.", P11),
    _mcq("motion-graphs", "m92-grp-p6", 6, "What does the slope of a straight-line velocity-time graph give?", [("a", "Displacement"), ("b", "Path length"), ("c", "Constant acceleration"), ("d", "Average speed")], "c", "Slope equals change in velocity divided by change in time, which is acceleration.", P11),

    # 6. rate-laws-and-graphs
    _mcq("rate-laws-and-graphs", "m92-kin-p4", 4, "For a zero-order reaction, how does the rate of reaction depend on the concentration of reactant?", [("a", "Proportional to concentration"), ("b", "Proportional to square of concentration"), ("c", "Independent of concentration"), ("d", "Inversely proportional to concentration")], "c", "In a zero-order reaction, rate equals k times [R] to the power 0, which equals k (constant).", C12),
    _mcq("rate-laws-and-graphs", "m92-kin-p5", 5, "How does the half-life of a first-order reaction depend on the initial concentration [R]0?", [("a", "Directly proportional to [R]0"), ("b", "Independent of [R]0"), ("c", "Inversely proportional to [R]0"), ("d", "Proportional to [R]0 squared")], "b", "For first-order kinetics, t half equals 0.693 divided by k, which does not contain [R]0.", C12),
    _num("rate-laws-and-graphs", "m92-kin-p6", 6, "A first-order reaction has a rate constant k equals 0.0693 per second. Calculate its half-life in seconds.", 10.0, "s", "t half equals 0.693 divided by k equals 0.693 divided by 0.0693 equals 10 seconds.", C12),

    # 7. arrhenius-and-activation-energy
    _mcq("arrhenius-and-activation-energy", "m92-arr-p4", 4, "How does a catalyst increase the rate of a chemical reaction?", [("a", "By increasing temperature"), ("b", "By providing an alternate pathway with lower activation energy"), ("c", "By shifting equilibrium towards products"), ("d", "By increasing reactant enthalpy")], "b", "A catalyst lowers the activation energy barrier for both forward and reverse reactions without changing equilibrium.", C12),
    _mcq("arrhenius-and-activation-energy", "m92-arr-p5", 5, "What is the effect of increasing temperature on the rate constant k according to the Arrhenius equation?", [("a", "k decreases"), ("b", "k stays unchanged"), ("c", "k increases exponentially"), ("d", "k becomes zero")], "c", "Higher T makes minus Ea over RT less negative, so e to the power minus Ea over RT and k increase.", C12),
    _mcq("arrhenius-and-activation-energy", "m92-arr-p6", 6, "In the Arrhenius equation k equals A times e to the power minus Ea over RT, what does the factor e to the power minus Ea over RT represent?", [("a", "Total number of molecules"), ("b", "Fraction of molecules with energy equal to or greater than Ea"), ("c", "Reaction order"), ("d", "Half-life of the reaction")], "b", "The Boltzmann exponential factor gives the fraction of colliding molecules possessing at least the activation energy Ea.", C12),

    # 8. rates-of-change
    _num("rates-of-change", "m92-roc-p4", 4, "The side of a square increases at 3 centimetres per second. When the side is 5 centimetres, at what rate is the area increasing in square centimetres per second?", 30.0, "cm^2/s", "A equals x squared, so dA/dt equals 2 x dx/dt equals 2 times 5 times 3 equals 30 square centimetres per second.", M12),
    _num("rates-of-change", "m92-roc-p5", 5, "Find the slope of the tangent to the curve y equals x squared plus 2 x at x equals 3.", 8.0, None, "dy/dx equals 2 x plus 2. At x equals 3, dy/dx equals 6 plus 2 equals 8.", M12),
    _mcq("rates-of-change", "m92-roc-p6", 6, "If the tangent to a smooth curve at a point is parallel to the x-axis, what is dy/dx at that point?", [("a", "1"), ("b", "minus 1"), ("c", "0"), ("d", "Undefined")], "c", "A line parallel to the x-axis has slope zero, so dy/dx equals 0.", M12),

    # 9. increasing-decreasing-extrema
    _mcq("increasing-decreasing-extrema", "m92-ext-p4", 4, "At a point c where f prime of c equals 0 and f double prime of c is strictly positive, what does f have at x equals c?", [("a", "Local maximum"), ("b", "Local minimum"), ("c", "Neither"), ("d", "Vertical asymptote")], "b", "By the second derivative test, f prime(c) equals 0 and f double prime(c) greater than 0 indicates a local minimum.", M12),
    _num("increasing-decreasing-extrema", "m92-ext-p5", 5, "Find the value of x where the function f of x equals x squared minus 6 x plus 11 attains its minimum.", 3.0, None, "f prime of x equals 2 x minus 6 equals 0 gives x equals 3; f double prime equals 2 greater than 0 confirms a minimum.", M12),
    _mcq("increasing-decreasing-extrema", "m92-ext-p6", 6, "If f prime of x is strictly less than zero for every x in an open interval (a, b), how does f behave on (a, b)?", [("a", "Strictly increasing"), ("b", "Strictly decreasing"), ("c", "Constant"), ("d", "Always positive")], "b", "A negative derivative throughout an open interval means the function values decrease as x increases.", M12),

    # 10. population-growth-and-attributes
    _mcq("population-growth-and-attributes", "m92-pop-p4", 4, "Which shape characterizes the logistic growth curve (Verhulst-Pearl model) when resources are limited?", [("a", "J-shaped curve"), ("b", "S-shaped (sigmoid) curve"), ("c", "Horizontal straight line"), ("d", "U-shaped curve")], "b", "Limited resources create a carrying capacity K, producing an S-shaped (sigmoid) logistic growth curve.", B12),
    _mcq("population-growth-and-attributes", "m92-pop-p5", 5, "In the logistic growth equation dN/dt equals r N times (K minus N) divided by K, what does K represent?", [("a", "Intrinsic rate of natural increase"), ("b", "Carrying capacity of the habitat"), ("c", "Mortality rate"), ("d", "Immigration rate")], "b", "K is the carrying capacity—the maximum population size a given environment can sustainably support.", B12),
    _num("population-growth-and-attributes", "m92-pop-p6", 6, "If a pond initially has 50 lotus plants and 10 new plants are added through reproduction in one year, what is the per capita birth rate for that year?", 0.2, None, "Birth rate equals new individuals divided by initial population: 10 divided by 50 equals 0.2 offspring per lotus per year.", B12),

    # 11. species-interactions-and-age-structure
    _mcq("species-interactions-and-age-structure", "m92-spi-p4", 4, "Which population interaction benefits both participating species (+, +)?", [("a", "Commensalism"), ("b", "Parasitism"), ("c", "Mutualism"), ("d", "Amensalism")], "c", "In mutualism, both species gain a net benefit from the association, such as lichens or mycorrhizae.", B12),
    _mcq("species-interactions-and-age-structure", "m92-spi-p5", 5, "In commensalism, how are the two interacting species affected?", [("a", "Both harmed"), ("b", "One benefits, the other is neither harmed nor benefited"), ("c", "Both benefit"), ("d", "One harmed, the other unaffected")], "b", "Commensalism is a (+, 0) interaction where one species gains and the other is unaffected.", B12),
    _mcq("species-interactions-and-age-structure", "m92-spi-p6", 6, "Which age-pyramid shape represents a declining population?", [("a", "Broad base (expanding triangle)"), ("b", "Bell-shaped with equal lower tiers"), ("c", "Urn-shaped with a narrow pre-reproductive base"), ("d", "Rectangular column")], "c", "A declining population has fewer young pre-reproductive individuals than reproductive adults, producing an urn shape.", B12),
]


def apply_draft_practice_expansion(db: Session) -> dict[str, int]:
    inserted = 0
    skipped = 0
    missing = 0
    for item in DRAFT_PRACTICE_QUESTIONS:
        topic = db.scalar(select(Topic).where(Topic.slug == item["topic_slug"]))
        if topic is None:
            missing += 1
            continue
        exists = db.scalar(
            select(Question.id).where(
                Question.topic_id == topic.id,
                Question.kind == QuestionKind.practice,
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
                kind=QuestionKind.practice,
                qtype=item["qtype"],
                slug=item["slug"],
                order=item["order"],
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
        print("PRACTICE_EXPANSION_RESULT:", apply_draft_practice_expansion(session))
