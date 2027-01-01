import math
import re
import unicodedata

from app.models import Question, QuestionType

_NUM = re.compile(r"^\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*([a-zA-Z/²°\s\-·*^0-9]*)$")


def parse_number(raw: str) -> float | None:
    """Accepts '12', '-2.5', '−2.5' (Unicode minus), '+20 m', '11.25 m/s'. Returns None if not a number."""
    s = raw.replace("−", "-").replace("–", "-").replace(",", ".").strip()
    m = _NUM.match(s)
    if not m:
        return None
    if re.match(r"\s*[eE][+-]?\d", m.group(2) or ""):
        return None  # "1e5" style input is not read as 1
    try:
        v = float(m.group(1))
    except ValueError:
        return None
    return v if math.isfinite(v) else None


def normalize_short_answer(raw: str) -> str:
    normalized = unicodedata.normalize("NFKC", raw).casefold()
    words = "".join(" " if unicodedata.category(char).startswith("P") else char for char in normalized)
    return " ".join(words.split())


def grade(q: Question, response: str | None) -> bool:
    if response is None or not str(response).strip():
        return False
    if q.qtype == QuestionType.mcq:
        return str(response).strip().lower() == (q.correct_option or "").lower()
    if q.qtype == QuestionType.short_answer:
        candidate = normalize_short_answer(str(response))
        return bool(candidate) and any(
            candidate == normalize_short_answer(answer)
            for answer in (q.accepted_answers or [])
        )
    value = parse_number(str(response))
    if value is None or q.numeric_answer is None:
        return False
    return abs(value - q.numeric_answer) <= (q.tolerance or 0.0) + 1e-9


def correct_answer_text(q: Question) -> str:
    if q.qtype == QuestionType.mcq:
        opt = next((o for o in (q.options or []) if o["id"] == q.correct_option), None)
        return opt["text"] if opt else ""
    if q.qtype == QuestionType.short_answer:
        return (q.accepted_answers or [""])[0]
    n = q.numeric_answer
    shown = f"{n:g}" if n is not None else ""
    return f"{shown} {q.unit}".strip()


def response_text(q: Question, response: str | None) -> str:
    if response is None or not str(response).strip():
        return "No answer"
    if q.qtype == QuestionType.mcq:
        opt = next((o for o in (q.options or []) if o["id"] == response), None)
        return opt["text"] if opt else "Invalid option"
    return str(response).strip()


# ---------------------------------------------------------------------------
# Structured Rubric Evaluation (Extension of grading.py — zero auto-approval)
# ---------------------------------------------------------------------------

def evaluate_rubric_answer(
    response: str | None,
    rubric: list[dict],
) -> dict:
    """Deterministically evaluate a descriptive answer against an explicit teacher-reviewed rubric.

    Each rubric criterion dict supports:
      - id (str)
      - label (str)
      - max_marks (float >= 0)
      - required_terms (list[str]): normalized phrase variants any of which satisfies the criterion
      - formula_tokens (list[str], optional): expected formula/symbol substrings (normalized)
      - units (list[str], optional): expected unit markers
      - alt_explanations (list[str], optional): alternative acceptable explanations

    Never invents marks, never exceeds max_marks, and always flags uncertain/partial answers
    for independent human teacher review. Does NOT claim official CBSE board marking accuracy.
    """
    raw = (response or "").strip()
    norm = normalize_short_answer(raw)
    compact = re.sub(r"\s+", "", unicodedata.normalize("NFKC", raw).casefold())
    if not rubric:
        return {
            "awarded_marks": 0.0,
            "max_marks": 0.0,
            "percent": None,
            "criteria": [],
            "missing_concepts": [],
            "needs_human_review": True,
            "confidence": "none",
            "disclaimer": "No teacher-reviewed rubric is configured; human evaluation required.",
        }

    total_max = 0.0
    total_awarded = 0.0
    criteria_out: list[dict] = []
    missing_concepts: list[str] = []
    ambiguous_count = 0

    for idx, crit in enumerate(rubric, start=1):
        cid = str(crit.get("id") or f"c{idx}")
        label = str(crit.get("label") or f"Criterion {idx}")
        max_m = max(0.0, float(crit.get("max_marks") or 0.0))
        total_max += max_m

        req_terms = [normalize_short_answer(t) for t in (crit.get("required_terms") or []) if str(t).strip()]
        alt_terms = [normalize_short_answer(t) for t in (crit.get("alt_explanations") or []) if str(t).strip()]
        formula_tokens = [re.sub(r"\s+", "", str(f).casefold()) for f in (crit.get("formula_tokens") or []) if str(f).strip()]
        unit_tokens = [str(u).strip().casefold() for u in (crit.get("units") or []) if str(u).strip()]

        matched_parts: list[str] = []
        missing_parts: list[str] = []
        checks_total = 0
        checks_hit = 0

        if req_terms or alt_terms:
            checks_total += 1
            term_hit = any(t in norm for t in req_terms) or any(t in norm for t in alt_terms)
            if term_hit:
                checks_hit += 1
                matched_parts.append("concept/terminology")
            else:
                missing_parts.append("core concept or terminology")

        if formula_tokens:
            checks_total += 1
            if any(ft in compact for ft in formula_tokens):
                checks_hit += 1
                matched_parts.append("formula/working")
            else:
                missing_parts.append("expected formula or working")

        if unit_tokens:
            checks_total += 1
            if any(ut in raw.casefold() for ut in unit_tokens):
                checks_hit += 1
                matched_parts.append("SI unit")
            else:
                missing_parts.append("unit")

        if not norm:
            awarded = 0.0
            status = "missing"
        elif checks_total == 0:
            awarded = 0.0
            status = "needs_review"
            ambiguous_count += 1
        else:
            ratio = checks_hit / checks_total
            awarded = round(min(max_m, max_m * ratio), 2)
            if ratio == 1.0:
                status = "met"
            elif ratio > 0:
                status = "partial"
                ambiguous_count += 1
            else:
                status = "missing"

        total_awarded += awarded
        if status in ("missing", "partial"):
            missing_concepts.append(f"{label}: missing {', '.join(missing_parts) or 'required evidence'}")
        criteria_out.append({
            "id": cid,
            "label": label,
            "max_marks": max_m,
            "awarded_marks": awarded,
            "status": status,
            "matched": matched_parts,
            "missing": missing_parts,
        })

    total_awarded = round(min(total_max, total_awarded), 2)
    pct = round((total_awarded / total_max) * 100) if total_max > 0 else None
    has_negation = bool(re.search(r"\b(?:not|never|false|incorrect|wrong|cannot|doesn't|isn't|aren't|don't)\b", raw, flags=re.IGNORECASE))
    # Deterministic phrase matching cannot prove semantic correctness under negation or contradiction.
    needs_review = ambiguous_count > 0 or not norm or has_negation
    confidence = "low" if needs_review else "medium"
    return {
        "awarded_marks": total_awarded,
        "max_marks": round(total_max, 2),
        "percent": pct,
        "criteria": criteria_out,
        "missing_concepts": missing_concepts,
        "needs_human_review": needs_review,
        "confidence": confidence,
        "disclaimer": (
            "Provisional rubric-assisted feedback only; not official CBSE board marking. "
            "Uncertain, negated, or partial answers require independent human teacher review."
        ),
    }
