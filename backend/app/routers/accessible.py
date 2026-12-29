"""Braille documents and tactile graphic templates, generated only from APPROVED lesson content."""
import functools
import shutil
import subprocess
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy.orm import Session

from app.braille import louis
from app.braille.document import build, format_lines, paginate, to_brf_file, to_unicode_file
from app.content_access import approved_content, topic_has_approved_content
from app.db import get_db
from app.deps import require_student
from app.models import Topic, User
from app.tactile.graphics import topic_graphics

router = APIRouter(prefix="/api", tags=["accessible-formats"])

STANDARDS = {
    "english": "Unified English Braille (UEB), adopted in India for English braille",
    "hindi": "Bharati Braille (Devanagari), uncontracted, via liblouis hi-in-g1",
    "math_ueb": "UEB technical material (mathematics within UEB)",
    "math_nemeth": "Nemeth Code, EXPERIMENTAL subset written by SAARTHI; India's Braille Mathematics Code is Nemeth-based",
}
VERIFICATION = (
    "Generated automatically. Not yet checked by a certified braille transcriber, not embossed, and not "
    "tested on a refreshable braille display. Treat as a draft for teacher or transcriber review."
)
TACTILE_VERIFICATION = (
    "Digital template only. It has not been produced on swell paper or an embosser and has not been tested by "
    "touch. A digital image is not a tactile diagram until it is produced and checked."
)


def _topic_and_body(db: Session, topic_id: int, lang: str) -> tuple[Topic, dict]:
    topic = db.get(Topic, topic_id)
    if topic is None or not topic_has_approved_content(db, topic_id):
        raise HTTPException(404, "Topic not found.")
    content = approved_content(db, topic_id, lang)
    if content is None:
        raise HTTPException(404, "No approved lesson is available in this language for this topic.")
    return topic, content.body


@router.get("/topics/{topic_id}/braille")
def topic_braille(
    topic_id: int,
    code: Literal["ueb", "nemeth"] = Query("ueb", description="Code for mathematics and science notation"),
    contracted: bool = Query(True, description="UEB grade 2 (true) or grade 1 (false) for English prose"),
    lang: Literal["en", "hi"] = "en",
    format: Literal["json", "brf", "txt"] = "json",
    db: Session = Depends(get_db),
    _: User = Depends(require_student),
):
    topic, body = _topic_and_body(db, topic_id, lang)
    try:
        doc = build(body, topic.title if lang == "en" else (topic.title_hi or topic.title), lang, code, contracted)
    except louis.BrailleUnavailable:
        raise HTTPException(503, "Braille translation is not available on this server (liblouis is missing).")
    grade = "g2" if contracted else "g1"
    fname = f"{topic.slug}-{lang}-{code}-{grade}"
    if format == "brf":
        return Response(
            to_brf_file(doc).encode("ascii"),
            media_type="application/octet-stream",
            headers={"Content-Disposition": f'attachment; filename="{fname}.brf"'},
        )
    if format == "txt":
        return Response(
            to_unicode_file(doc).encode("utf-8"),
            media_type="text/plain; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{fname}-unicode-braille.txt"'},
        )
    lines = format_lines(doc)
    return {
        "topic_id": topic.id,
        "title": doc.title,
        "language": lang,
        "math_code": code,
        "contracted": contracted,
        "standards": {
            "prose": STANDARDS["hindi"] if lang == "hi" else STANDARDS["english"] + (" grade 2 (contracted)" if contracted else " grade 1 (uncontracted)"),
            "mathematics": STANDARDS["math_nemeth"] if code == "nemeth" else STANDARDS["math_ueb"],
        },
        "liblouis_version": louis.version(),
        "page_size": {"cells_per_line": 40, "lines_per_page": 25},
        "pages": len(paginate(lines)),
        "unsupported_symbols": doc.unsupported,
        "notes": doc.notes,
        "verification": VERIFICATION,
        "pairs": [{"kind": ln.kind, "print": ln.print_text, "braille": ln.braille} for ln in doc.lines],
    }


def _graphics(db: Session, topic_id: int):
    topic, body = _topic_and_body(db, topic_id, "en")
    try:
        return topic, topic_graphics(topic.slug, body)
    except louis.BrailleUnavailable:
        raise HTTPException(503, "Braille/tactile generation is not available on this server (liblouis is missing).")


@router.get("/topics/{topic_id}/tactile")
def topic_tactile_list(topic_id: int, db: Session = Depends(get_db), _: User = Depends(require_student)):
    topic, graphics = _graphics(db, topic_id)
    return {
        "topic_id": topic.id,
        "verification": TACTILE_VERIFICATION,
        "production": {
            "page": "A4 landscape, print at 100% scale (no fit-to-page)",
            "media": "Swell (microcapsule) paper through a heat fuser, or a graphics-capable embosser importing the SVG or PDF",
            "braille": "Labels are drawn as dots at standard sizes (dot 1.44 mm, cell 6.2 mm, line 10 mm) in UEB grade 1",
            "orientation": "Cut the top-right corner before giving the sheet to the student",
            "pdf_available": _pdf_available(),
        },
        "graphics": [
            {
                "id": g.id,
                "title": g.title,
                "objective": g.objective,
                "components": [c.__dict__ for c in g.components],
                "spatial_relationships": g.spatial,
                "touch_instructions": g.touch,
                "description": g.description,
                "layout_warnings": g.warnings,
            }
            for g in graphics
        ],
    }


@functools.cache
def _pdf_available() -> bool:
    return shutil.which("rsvg-convert") is not None


@router.get("/topics/{topic_id}/tactile/{graphic_id}")
def topic_tactile_file(
    topic_id: int,
    graphic_id: str,
    format: Literal["svg", "pdf"] = "svg",
    db: Session = Depends(get_db),
    _: User = Depends(require_student),
):
    _, graphics = _graphics(db, topic_id)
    g = next((x for x in graphics if x.id == graphic_id), None)
    if g is None:
        raise HTTPException(404, "Tactile graphic not found for this topic.")
    try:
        svg = g.svg()
    except louis.BrailleUnavailable:
        raise HTTPException(503, "Braille/tactile generation is not available on this server (liblouis is missing).")
    if format == "svg":
        return Response(svg, media_type="image/svg+xml", headers={"Content-Disposition": f'attachment; filename="{g.id}.svg"'})
    if not _pdf_available():
        raise HTTPException(503, "PDF export is not available on this server; download the SVG instead.")
    pdf = subprocess.run(["rsvg-convert", "-f", "pdf"], input=svg.encode(), capture_output=True, timeout=30, check=True).stdout
    return Response(pdf, media_type="application/pdf", headers={"Content-Disposition": f'attachment; filename="{g.id}.pdf"'})
