"""Braille and tactile output: golden cases from the code rules, layout limits, approved-only access."""
import importlib
import xml.etree.ElementTree as ET

import pytest
from sqlalchemy import select

from app.braille import louis, nemeth
from app.braille.cells import to_brf
from app.braille.document import build, format_lines, paginate, to_brf_file
from app.db import SessionLocal
from app.models import Topic
from app.tactile.graphics import _fit, topic_graphics

pytestmark = pytest.mark.skipif(not louis.available(), reason="liblouis (lou_translate) is not installed")

BRAILLE_SUBJECTS = [
    "physics", "biology", "maths", "chemistry", "applications_derivatives", "chemical_kinetics",
    "organisms_populations", "current_electricity", "straight_lines", "chemical_bonding", "cell_unit",
]
TACTILE_SUBJECTS = [
    "physics", "biology", "maths", "chemistry", "applications_derivatives", "chemical_kinetics",
    "organisms_populations", "current_electricity", "straight_lines",
]


def all_topics():
    for m in BRAILLE_SUBJECTS:
        yield from importlib.import_module(f"app.seed.content.{m}").TOPICS.items()


def all_tactile_topics():
    special = {"equations-of-motion", "electrochemical-cells", "cell-emf-and-electrode-potential"}
    for m in TACTILE_SUBJECTS:
        for slug, body in importlib.import_module(f"app.seed.content.{m}").TOPICS.items():
            sections = body.get("sections", [])
            has_tactile_source = any(
                block["type"] in {"graph", "matrix"}
                or (block["type"] == "table" and block.get("caption", "").startswith("Punnett square"))
                for block in sections
            )
            if has_tactile_source or slug in special:
                yield slug, body


@pytest.mark.parametrize(
    "expr,expected",
    [
        ("x²", "⠭⠘⠆"),  # level indicator, number without numeric indicator in superscript
        ("v = u + at", "⠧⠀⠨⠅⠀⠥⠬⠁⠞"),  # Nemeth comparison sign spaced, operators unspaced
        ("½", "⠹⠂⠌⠆⠼"),  # simple fraction indicators
        ("x₂ − x₁", "⠭⠆⠤⠭⠂"),  # numeric subscripts directly after letter
        ("1.10 V", "⠼⠂⠨⠂⠴⠀⠠⠧"),  # numeric indicator, Nemeth decimal point
    ],
)
def test_nemeth_golden(expr, expected):
    braille, unsupported = nemeth.translate(expr, switch=False)
    assert braille == expected
    assert unsupported == []


def test_nemeth_parenthesized_ascii_exponent_is_supported():
    braille, unsupported = nemeth.translate("e^(−Ea/RT)", switch=False)
    assert unsupported == []
    assert "⠘" in braille


def test_nemeth_letter_subscripts_and_greek_rho_are_supported():
    braille, unsupported = nemeth.translate("Rₛ = ρL/A", switch=False)
    assert unsupported == []
    assert nemeth.SUBSCR in braille
    assert nemeth.GREEK["ρ"] in braille


def test_ueb_letter_subscripts_are_spelled_out_without_unsupported_symbols():
    doc = build(
        {"summary": "", "sections": [{"type": "equation", "label": "Resistance", "notation": "Rₛ = ρL/A", "spoken": "R sub s equals rho L over A", "variables": []}]},
        "Resistance", "en", "ueb", False,
    )
    assert doc.unsupported == {}
    assert all(not louis.has_escape(line.braille) for line in doc.lines)


def test_nemeth_prime_uses_dot_three():
    for mark in ("'", "′"):
        braille, unsupported = nemeth.translate(f"f{mark}(x)", switch=False)
        assert braille == "⠋⠄⠷⠭⠾"
        assert unsupported == []


def test_ueb_superscript_and_subscript_not_escaped():
    doc = build({"summary": "", "sections": [{"type": "equation", "label": "Third equation", "notation": "v² = u² + 2as", "spoken": "v squared", "variables": []}]}, "T", "en", "ueb", False)
    math = [ln.braille for ln in doc.lines if ln.kind == "math"][0]
    assert "⠔" in math  # UEB superscript indicator
    assert not louis.has_escape(math)


def test_brf_ascii_mapping():
    assert to_brf("⠁⠃⠉⠀⠼⠁") == "ABC #A"


@pytest.mark.parametrize("code", ["ueb", "nemeth"])
@pytest.mark.parametrize("contracted", [True, False])
def test_every_lesson_translates_within_page_limits(code, contracted):
    for slug, body in all_topics():
        doc = build(body, slug, "en", code, contracted)
        lines = format_lines(doc)
        assert all(len(line) <= 40 for line in lines), slug
        assert all(len(p) <= 25 for p in paginate(lines)), slug
        assert doc.unsupported == {}, (slug, doc.unsupported)
        brf = to_brf_file(doc)
        brf.encode("ascii")  # BRF must be pure ASCII
        assert all(not louis.has_escape(ln.braille) for ln in doc.lines), slug


def test_quadratic_only_when_lesson_says_curve():
    trapezium = [(0, 0), (5, 10), (10, 10), (15, 0)]
    assert _fit(trapezium, curved=False)[0] == "segments"
    assert _fit([(0, 0), (1, 1), (2, 4), (3, 9), (4, 16)], curved=True)[0] == "quadratic"
    assert _fit([(0, 5), (1, 7), (2, 9)])[0] == "linear"


def test_every_topic_with_a_tactile_source_has_template_without_layout_warnings():
    total = 0
    for slug, body in all_tactile_topics():
        graphics = topic_graphics(slug, body)
        assert graphics, f"no tactile template for {slug}"
        for g in graphics:
            total += 1
            assert g.warnings == [], (g.id, g.warnings)
            assert g.title and g.objective and g.components and g.spatial and g.touch and g.description
            root = ET.fromstring(g.svg())
            assert root.get("role") == "img"
            assert root.get("width") == "297mm" and root.get("height") == "210mm"
    assert total == 30


def _topic_id(slug):
    with SessionLocal() as db:
        return db.scalar(select(Topic.id).where(Topic.slug == slug))


def test_braille_api_requires_login(client):
    assert client.get(f"/api/topics/{_topic_id('motion-graphs')}/braille").status_code == 401


def test_braille_api_json_and_brf(student):
    tid = _topic_id("equations-of-motion")
    r = student.get(f"/api/topics/{tid}/braille", params={"code": "nemeth", "contracted": "false"})
    assert r.status_code == 200
    data = r.json()
    assert "EXPERIMENTAL" in data["standards"]["mathematics"]
    assert "Not yet checked" in data["verification"]
    assert data["pairs"] and data["unsupported_symbols"] == {}
    r = student.get(f"/api/topics/{tid}/braille", params={"format": "brf"})
    assert r.status_code == 200
    assert "attachment" in r.headers["content-disposition"]
    text = r.content.decode("ascii")
    pages = text.split("\f")
    for page in pages:
        lines = [ln for ln in page.split("\r\n")]
        assert len([ln for ln in lines if ln != ""]) <= 25
        assert all(len(ln) <= 40 for ln in lines)


def test_braille_api_hindi_unapproved_returns_404(student):
    tid = _topic_id("population-growth-and-attributes")
    r = student.get(f"/api/topics/{tid}/braille", params={"lang": "hi"})
    assert r.status_code == 404


def test_tactile_api(student):
    tid = _topic_id("rate-laws-and-graphs")
    r = student.get(f"/api/topics/{tid}/tactile")
    assert r.status_code == 200
    data = r.json()
    assert "not been produced" in data["verification"]
    ids = [g["id"] for g in data["graphics"]]
    assert "rate-laws-and-graphs-graph-1" in ids
    r = student.get(f"/api/topics/{tid}/tactile/rate-laws-and-graphs-graph-1")
    assert r.status_code == 200 and r.headers["content-type"].startswith("image/svg+xml")
    assert student.get(f"/api/topics/{tid}/tactile/not-a-graphic").status_code == 404
    if data["production"]["pdf_available"]:
        r = student.get(f"/api/topics/{tid}/tactile/rate-laws-and-graphs-graph-1", params={"format": "pdf"})
        assert r.status_code == 200 and r.content[:4] == b"%PDF"
