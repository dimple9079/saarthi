"""Reviewer-ready DRAFT content package for CBSE Class XI Physics Chapter 4: Laws of Motion.

CRITICAL ACADEMIC GOVERNANCE:
- Every topic, content block, FBD template, and practice question in this module is strictly DRAFT.
- Nothing in this module is approved for student publication.
- Requires independent subject-teacher review through the existing /review workflow before publication.
- Does not invent textbook page numbers, external citations, or approval records.
"""
from __future__ import annotations

LAWS_OF_MOTION_CHAPTER_TITLE = "Laws of Motion"
LAWS_OF_MOTION_CLASS_LEVEL = 11
LAWS_OF_MOTION_SUBJECT_SLUG = "physics"
LAWS_OF_MOTION_PROVENANCE = (
    "SAARTHI internal draft package aligned with CBSE Class XI Physics Chapter 4 (Laws of Motion) syllabus scope. "
    "Status: draft / awaiting independent subject-expert review. Not yet approved for student use."
)

DRAFT_TOPICS: list[dict] = [
    {
        "slug": "newtons-three-laws-and-inertia",
        "order": 1,
        "title": "Newton's three laws of motion and inertia",
        "status": "draft",
        "sources": [LAWS_OF_MOTION_PROVENANCE],
        "summary": "Inertia, mass as a measure of inertia, net force and acceleration (F = ma), and action-reaction pairs acting on different bodies.",
        "learning_objectives": [
            "State Newton's first, second, and third laws clearly in words and SI units.",
            "Distinguish inertia from force and explain why action-reaction forces never cancel on the same body.",
            "Apply F_net = m a along a chosen coordinate axis.",
        ],
        "misconceptions": [
            "A moving object does not require a continuous net force to keep moving at constant velocity.",
            "Action and reaction act on two DIFFERENT objects, so they do not cancel each other.",
        ],
    },
    {
        "slug": "momentum-impulse-and-conservation",
        "order": 2,
        "title": "Momentum, impulse, and conservation of momentum",
        "status": "draft",
        "sources": [LAWS_OF_MOTION_PROVENANCE],
        "summary": "Linear momentum p = m v, impulse J = F Δt = Δp, and conservation of total momentum in an isolated system with zero net external force.",
        "learning_objectives": [
            "Calculate linear momentum and impulse with direction and SI units (kg·m/s or N·s).",
            "Explain how increasing collision duration lowers average impact force for the same change in momentum.",
            "Apply total momentum conservation p_initial = p_final to isolated two-body collisions or recoil.",
        ],
        "misconceptions": [
            "Momentum is a vector, so opposite directions must carry opposite signs before adding.",
            "Internal forces during a collision cancel in pairs and cannot change total system momentum.",
        ],
    },
    {
        "slug": "equilibrium-friction-and-inclined-plane",
        "order": 3,
        "title": "Equilibrium of forces, friction, and inclined planes",
        "status": "draft",
        "sources": [LAWS_OF_MOTION_PROVENANCE],
        "summary": "Concurrent force equilibrium (ΣF = 0), static vs kinetic friction, normal reaction, and component resolution on an inclined plane.",
        "learning_objectives": [
            "Resolve weight mg into mg sin θ (parallel to slope) and mg cos θ (perpendicular to slope).",
            "Distinguish static friction (self-adjusting up to μ_s N) from kinetic friction (μ_k N).",
            "Explicitly disclose the simplified μ_s = μ_k = μ model used by the interactive inclined-plane preview.",
        ],
        "misconceptions": [
            "Normal reaction on an incline is mg cos θ, NOT mg.",
            "Static friction is not always equal to μ_s N; it matches the applied/down-slope tendency up to the limiting value.",
        ],
        "assumptions": [
            "Interactive FBD preview uses a simplified single-coefficient model (μ_s = μ_k = μ), NOT universal for real surfaces.",
            "Rigid block with no rotation or air resistance.",
        ],
    },
    {
        "slug": "free-body-diagrams-and-atwood-machine",
        "order": 4,
        "title": "Free-body diagrams and connected bodies (Atwood machine)",
        "status": "draft",
        "sources": [LAWS_OF_MOTION_PROVENANCE],
        "summary": "Isolating one body, listing every external contact and field force with magnitude/direction/components, and solving ideal connected-body systems.",
        "learning_objectives": [
            "Construct a nonvisual structured force list containing name, magnitude (N), direction, and components.",
            "Write Newton's Second Law separately for each mass in an Atwood machine.",
            "Calculate acceleration a = (m1 - m2)g / (m1 + m2) and tension T = 2 m1 m2 g / (m1 + m2).",
        ],
        "misconceptions": [
            "String tension equals m1 g only when acceleration is zero; when accelerating, T lies between m1 g and m2 g.",
        ],
        "assumptions": [
            "Massless, inextensible string and ideal massless, frictionless pulley.",
            "No air resistance.",
        ],
    },
]

DRAFT_PRACTICE_QUESTIONS: list[dict] = [
    {
        "topic_slug": "newtons-three-laws-and-inertia",
        "status": "draft",
        "qtype": "numeric",
        "prompt": "A net force of 20 N acts on a 4 kg block along a smooth horizontal surface. What is the acceleration of the block in m/s²?",
        "expected_numeric": 5.0,
        "unit": "m/s²",
        "explanation": "By Newton's Second Law, a = F_net / m = 20 / 4 = 5 m/s².",
        "sources": [LAWS_OF_MOTION_PROVENANCE],
    },
    {
        "topic_slug": "momentum-impulse-and-conservation",
        "status": "draft",
        "qtype": "numeric",
        "prompt": "A 2 kg object moves at 6 m/s. What is the magnitude of its linear momentum in kg·m/s?",
        "expected_numeric": 12.0,
        "unit": "kg·m/s",
        "explanation": "Linear momentum p = m × v = 2 × 6 = 12 kg·m/s.",
        "sources": [LAWS_OF_MOTION_PROVENANCE],
    },
    {
        "topic_slug": "momentum-impulse-and-conservation",
        "status": "draft",
        "qtype": "numeric",
        "prompt": "A constant force of 15 N acts on a body for 0.4 s. Calculate the magnitude of impulse imparted in N·s.",
        "expected_numeric": 6.0,
        "unit": "N·s",
        "explanation": "Impulse J = F × Δt = 15 × 0.4 = 6.0 N·s.",
        "sources": [LAWS_OF_MOTION_PROVENANCE],
    },
    {
        "topic_slug": "equilibrium-friction-and-inclined-plane",
        "status": "draft",
        "qtype": "numeric",
        "prompt": "A 10 kg block rests on a 30° frictionless incline (take g = 10 m/s²). What is the down-slope component of weight (mg sin θ) in N?",
        "expected_numeric": 50.0,
        "unit": "N",
        "explanation": "mg sin 30° = 10 × 10 × 0.5 = 50 N down the incline.",
        "sources": [LAWS_OF_MOTION_PROVENANCE],
    },
    {
        "topic_slug": "free-body-diagrams-and-atwood-machine",
        "status": "draft",
        "qtype": "numeric",
        "prompt": "In an ideal Atwood machine with m1 = 6 kg and m2 = 4 kg (take g = 10 m/s²), calculate the magnitude of acceleration in m/s².",
        "expected_numeric": 2.0,
        "unit": "m/s²",
        "explanation": "a = (m1 - m2)g / (m1 + m2) = (6 - 4) × 10 / (6 + 4) = 20 / 10 = 2 m/s².",
        "sources": [LAWS_OF_MOTION_PROVENANCE],
    },
    {
        "topic_slug": "free-body-diagrams-and-atwood-machine",
        "status": "draft",
        "qtype": "numeric",
        "prompt": "For the same ideal Atwood machine (m1 = 6 kg, m2 = 4 kg, g = 10 m/s²), calculate the tension in the string in N.",
        "expected_numeric": 48.0,
        "unit": "N",
        "explanation": "T = 2 m1 m2 g / (m1 + m2) = 2 × 6 × 4 × 10 / 10 = 48 N.",
        "sources": [LAWS_OF_MOTION_PROVENANCE],
    },
]
