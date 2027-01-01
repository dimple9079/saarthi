"""Additive draft content blocks for the two remaining structural gaps in review-gated showcase chapters.

Strictly inserts version=2 as ContentStatus.draft without modifying existing v1 review rows:
- Straight Lines (ch=56, topic='slope-and-angle-of-inclination'): adds 'definition' blocks.
- Cell: The Unit of Life (ch=81, topic='cell-theory-and-cell-types'): adds a 'worked_example' block.

Idempotent: skips any topic that already has version >= 2 in English.
"""
from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import ContentStatus, Topic, TopicContent

STRAIGHT_LINES_DEF_BLOCKS = [
    {
        "type": "definition",
        "term": "Inclination of a line",
        "definition": (
            "The inclination of a straight line is the angle theta (measured anti-clockwise from the positive x-axis) "
            "that the line makes with the positive direction of the x-axis. It lies in the interval from 0 degrees "
            "up to, but not including, 180 degrees."
        ),
    },
    {
        "type": "definition",
        "term": "Slope (gradient) of a line",
        "definition": (
            "The slope or gradient m of a non-vertical line is the tangent of its inclination theta: m equals tan theta. "
            "Equivalently, for any two distinct points (x1, y1) and (x2, y2) on the line, m equals (y2 minus y1) divided "
            "by (x2 minus x1), which is constant along the entire line. A vertical line has undefined slope because "
            "x2 minus x1 equals zero."
        ),
    },
]

CELL_WORKED_EXAMPLE_BLOCK = {
    "type": "worked_example",
    "title": "Classifying an unknown cell from observed features",
    "problem": (
        "A microscopy description reports a single-celled organism with a rigid cell wall, 70S ribosomes, "
        "a circular DNA molecule lying freely in the cytoplasm, and no nuclear membrane or mitochondria. "
        "Determine whether it is prokaryotic or eukaryotic and explain each clue."
    ),
    "steps": [
        "Check for a nuclear membrane: absent, so the genetic material lies in a nucleoid region rather than a true nucleus.",
        "Check DNA organization: a circular DNA molecule free in the cytoplasm matches bacterial (prokaryotic) chromosomes.",
        "Check ribosome type: 70S ribosomes are characteristic of prokaryotic cytoplasm (eukaryotic cytoplasm contains 80S ribosomes).",
        "Check membrane-bound organelles: mitochondria are absent, confirming no membrane-bound organelles are present.",
    ],
    "answer": (
        "The organism is a prokaryotic cell (such as a bacterium), because it lacks a true membrane-bound nucleus "
        "and membrane-bound organelles and contains 70S ribosomes."
    ),
}


def apply_draft_showcase_blocks(db: Session) -> dict[str, str]:
    results: dict[str, str] = {}
    targets = [
        ("slope-and-inclination", "prepend", STRAIGHT_LINES_DEF_BLOCKS),
        ("cell-theory-and-cell-types", "append", [CELL_WORKED_EXAMPLE_BLOCK]),
    ]
    for slug, position, blocks in targets:
        topic = db.scalar(select(Topic).where(Topic.slug == slug))
        if topic is None:
            results[slug] = "missing_topic"
            continue
        existing = list(
            db.scalars(
                select(TopicContent)
                .where(TopicContent.topic_id == topic.id, TopicContent.language == "en")
                .order_by(TopicContent.version.desc())
            ).all()
        )
        if not existing:
            results[slug] = "missing_v1"
            continue
        if any(tc.version >= 2 for tc in existing):
            results[slug] = "already_present"
            continue
        v1 = existing[0]
        body = dict(v1.body or {})
        sections = [dict(s) for s in (body.get("sections") or [])]
        body["sections"] = [*blocks, *sections] if position == "prepend" else [*sections, *blocks]
        db.add(
            TopicContent(
                topic_id=topic.id,
                language="en",
                version=v1.version + 1,
                status=ContentStatus.draft,
                authored_by="SAARTHI Content Team (draft awaiting independent teacher review)",
                sources=list(v1.sources or []),
                body=body,
            )
        )
        results[slug] = "inserted_v2_draft"
    db.commit()
    return results


if __name__ == "__main__":
    from app.db import SessionLocal

    with SessionLocal() as session:
        print("DRAFT_BLOCKS_RESULT:", apply_draft_showcase_blocks(session))
