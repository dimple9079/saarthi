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
