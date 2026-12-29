"""Regression checks for the Class XI and XII Science showcase curriculum."""
from importlib import import_module

from app.seed.curriculum import SHOWCASE


SCIENCE_SUBJECTS = ("physics", "chemistry", "mathematics", "biology")
NEW_SHOWCASES = (
    ("physics", 12, "Current Electricity"),
    ("mathematics", 11, "Straight Lines"),
    ("chemistry", 11, "Chemical Bonding and Molecular Structure"),
    ("biology", 11, "Cell: The Unit of Life"),
)


def test_every_science_subject_has_a_class_xi_and_xii_showcase():
    for subject in SCIENCE_SUBJECTS:
        assert any(key[0] == subject and key[1] == 11 for key in SHOWCASE)
        assert any(key[0] == subject and key[1] == 12 for key in SHOWCASE)


def test_new_showcase_chapters_are_review_gated():
    for key in NEW_SHOWCASES:
        meta = SHOWCASE[key]
        assert meta["requires_independent_review"] is True
        assert meta["module"]
        assert meta["questions_module"]
        assert len(meta["topics"]) >= 2


def test_every_showcase_topic_has_accessible_lesson_and_practice_and_assessment():
    for meta in SHOWCASE.values():
        lesson_module = import_module(f"app.seed.content.{meta['module']}")
        question_module = import_module(f"app.seed.content.{meta['questions_module']}")
        expected_slugs = {topic[0] for topic in meta["topics"]}
        assert set(lesson_module.TOPICS) == expected_slugs
        assert set(question_module.QUESTIONS) == expected_slugs
        assert lesson_module.SOURCES
        assert all(source.get("title") and source.get("publisher") and source.get("url") for source in lesson_module.SOURCES)

        for slug in expected_slugs:
            body = lesson_module.TOPICS[slug]
            assert body["summary"].strip()
            assert body["learning_objectives"]
            assert body["sections"]
            assert question_module.QUESTIONS[slug]["practice"]
            assert question_module.QUESTIONS[slug]["assessment"]

def test_new_chapters_include_nonvisual_graph_or_diagram_representations():
    visual_types = {
        ("physics", 12, "Current Electricity"): "graph",
        ("mathematics", 11, "Straight Lines"): "graph",
        ("chemistry", 11, "Chemical Bonding and Molecular Structure"): "table",
        ("biology", 11, "Cell: The Unit of Life"): "table",
    }
    for key, required_type in visual_types.items():
        meta = SHOWCASE[key]
        module = import_module(f"app.seed.content.{meta['module']}")
        assert any(
            section.get("type") == required_type
            for body in module.TOPICS.values()
            for section in body["sections"]
        )


def test_straight_lines_uses_the_official_cbse_unit_label():
    assert SHOWCASE[("mathematics", 11, "Straight Lines")]["unit_label"] == "Unit III: Coordinate Geometry"
