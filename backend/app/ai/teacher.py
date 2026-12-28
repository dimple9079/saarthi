"""AI Teacher: retrieval-grounded answers with the three mandatory outcomes.

1. answered     - relevant approved content found and the model answered from it
2. no_content   - no relevant approved content (or the model says the passages are insufficient)
3. unavailable  - AI provider not configured or failing; lessons and assessments are unaffected
"""
import re
import time
from dataclasses import dataclass, field

from sqlalchemy.orm import Session

from app.config import get_settings
from app.ai.llm import ChatMessage, LLMUnavailable, get_provider
from app.ai.retrieval import Passage, RetrievalResult, build_passages, retrieve

NO_CONTENT_MESSAGE = (
    "I cannot answer this reliably using the currently available approved learning material. "
    "Please try a question from the available topic content."
)
UNAVAILABLE_MESSAGE = (
    "The AI Teacher is unavailable right now. Your lessons, practice questions, assessments and progress "
    "still work normally. Please try the AI Teacher again later."
)
SENTINEL = "NO_ANSWER"

LANGUAGE_RULES = {
    "en": "Write the answer in simple, clear English.",
    "hi": (
        "Write the answer in Hindi using Devanagari script. The first time you use a scientific term, give the "
        "English term in brackets, for example वेग (velocity). Keep symbols, units and equations exactly as in the passages."
    ),
    "hinglish": (
        "Write the answer in Hinglish: conversational Hindi written in Roman (English) letters, mixed naturally with "
        "English scientific terms, for example 'Velocity ek vector quantity hai'. Keep symbols, units and equations "
        "exactly as in the passages."
    ),
}

SYSTEM_PROMPT = """You are the AI Teacher in SAARTHI, a learning app for blind CBSE Class XI and XII Science students who use screen readers.

Strict rules:
- Use ONLY the numbered passages from approved lessons below. Do not add facts, numbers or formulas that are not in them.
- If the passages do not contain enough information to answer the question, reply with exactly: NO_ANSWER
- Plain text only. No markdown, no tables, no LaTeX, no emojis, no references to pictures or "see the figure".
- For every equation, write it in plain notation followed by how it is read aloud, for example: v = u + at (v equals u plus a t).
- Explain step by step when the question asks how or why, or involves a calculation.
- Keep the answer under 180 words.
- Finish with a final line in the form: Sources: [1], [2] listing only the passages you used.
{language_rule}

The student is currently studying: {current_topic}."""


@dataclass
class SourceRef:
    topic_id: int
    topic_title: str
    chapter_title: str
    subject: str
    section: str


@dataclass
class TeacherAnswer:
    outcome: str
    message: str
    answer: str | None = None
    sources: list[SourceRef] = field(default_factory=list)
    lesson_passages: list[dict] = field(default_factory=list)
    provider: str | None = None
    latency_ms: int | None = None


def _ref(p: Passage) -> SourceRef:
    return SourceRef(p.topic_id, p.topic_title, p.chapter_title, p.subject, p.section)


def _clean(text: str) -> str:
    # Remove markdown emphasis/headings that screen readers would read literally.
    text = re.sub(r"[*_#`]+", "", text)
    return text.strip()


LOW_QUALITY_MESSAGE = (
    "The AI Teacher could not produce a reliable answer this time. "
    "Here are the matching passages from your approved lessons instead."
)


NON_ENGLISH_OFF_MESSAGE = (
    "AI explanations in Hindi and Hinglish are not switched on yet, because their quality has not been verified. "
    "Here are the matching passages from your approved lessons. You can choose English explanations in Settings."
)

_DEVANAGARI = re.compile(r"[\u0900-\u097F]")
_LATIN = re.compile(r"[A-Za-z]")


def script_mismatch(text: str, language: str) -> bool:
    """Hindi answers must be mostly Devanagari; Hinglish answers mostly Latin letters."""
    dev, lat = len(_DEVANAGARI.findall(text)), len(_LATIN.findall(text))
    total = dev + lat or 1
    if language == "hi":
        return dev / total < 0.6
    if language == "hinglish":
        return lat / total < 0.8
    return False


_NUMBER = re.compile(r"(?<![\w.])[−-]?\d+(?:\.\d+)?")
_LIST_MARKER = re.compile(r"^\s*(?:step\s*\d+[.:)]?|\d+[.)])\s", re.IGNORECASE | re.MULTILINE)


def _norm(n: str) -> str:
    n = n.replace("−", "-").lstrip("-")
    return (n.rstrip("0").rstrip(".") or "0") if "." in n else n


def _numbers(text: str) -> set[str]:
    return {_norm(n) for n in _NUMBER.findall(text)}


def ungrounded_numbers(answer: str, context: str) -> set[str]:
    """Numbers in the answer that never appear in the approved passages (invented examples or values).

    List markers ("1. ", "Step 2 ") are ignored. A small model inventing a worked example with its own numbers is
    the most common fabrication we observed, so any such number makes the answer fall back to the passages.
    """
    return _numbers(_LIST_MARKER.sub(" ", answer)) - _numbers(context)


def is_degenerate(text: str) -> bool:
    """Detect looping or empty model output (common with small local models in Hindi/Hinglish)."""
    words = re.findall(r"\w+", text)
    if len(words) < 3:
        return True
    if len(words) >= 40 and len(set(w.lower() for w in words)) / len(words) < 0.35:
        return True
    grams: dict[tuple[str, ...], int] = {}
    for i in range(len(words) - 3):
        g = tuple(w.lower() for w in words[i : i + 4])
        grams[g] = grams.get(g, 0) + 1
        if grams[g] >= 4:
            return True
    return False


def _passage_fallback(
    result, message: str, provider_name: str, latency: int | None = None, max_passages: int = 2
) -> "TeacherAnswer":
    return TeacherAnswer(
        outcome="unavailable",
        message=message,
        lesson_passages=[{"source": _ref(p).__dict__, "text": p.text} for p in result.passages[:max_passages]],
        provider=provider_name,
        latency_ms=latency,
    )


def ask(
    db: Session, question: str, language: str, topic_id: int | None,
    current_topic_title: str | None, quick_explain: bool = False,
) -> TeacherAnswer:
    passages = build_passages(db)
    if quick_explain:
        # Quick explain is a topic operation, not a lexical search for the generic words "explain simply".
        topic_passages = [p for p in passages if topic_id is not None and p.topic_id == topic_id]
        result = RetrievalResult(topic_passages, [1.0] * len(topic_passages), [], 1.0 if topic_passages else 0.0, bool(topic_passages))
    else:
        result = retrieve(passages, question, topic_id=topic_id)
    if not result.relevant:
        return TeacherAnswer(outcome="no_content", message=NO_CONTENT_MESSAGE)

    provider = get_provider()
    if language != "en" and provider.name != "none" and not get_settings().llm_non_english_verified:
        return _passage_fallback(result, NON_ENGLISH_OFF_MESSAGE, provider.name, max_passages=8 if quick_explain else 2)
    context = "\n\n".join(
        f"[{i}] {p.subject} - {p.chapter_title} - {p.topic_title} - {p.section}\n{p.text}" for i, p in enumerate(result.passages, 1)
    )
    messages = [
        ChatMessage("system", SYSTEM_PROMPT.format(language_rule=LANGUAGE_RULES.get(language, LANGUAGE_RULES["en"]), current_topic=current_topic_title or "not specified")),
        ChatMessage("user", f"Passages from approved lessons:\n\n{context}\n\nStudent's question: {question}"),
    ]
    t0 = time.monotonic()
    try:
        raw = provider.complete(messages)
    except LLMUnavailable:
        # Retrieval still works without AI: offer the matching approved lesson passages verbatim.
        return _passage_fallback(result, UNAVAILABLE_MESSAGE, provider.name, max_passages=8 if quick_explain else 2)
    latency = int((time.monotonic() - t0) * 1000)

    if SENTINEL in raw.upper().replace(" ", "_")[:40] or raw.strip().upper().startswith("NO_ANSWER"):
        return TeacherAnswer(outcome="no_content", message=NO_CONTENT_MESSAGE, provider=provider.name, latency_ms=latency)

    cited: list[int] = []
    m = re.search(r"Sources?\s*[:：]\s*(.+)$", raw, flags=re.IGNORECASE | re.DOTALL)
    body = raw
    if m:
        cited = [int(n) for n in re.findall(r"\d+", m.group(1)) if 1 <= int(n) <= len(result.passages)]
        body = raw[: m.start()]
    body = re.sub(r"\s*\[\d+(?:\s*,\s*\d+)*\]", "", body)  # inline citation markers read badly aloud
    if is_degenerate(body) or script_mismatch(body, language) or ungrounded_numbers(body, context):
        return _passage_fallback(result, LOW_QUALITY_MESSAGE, provider.name, latency, max_passages=8 if quick_explain else 2)
    used = [result.passages[i - 1] for i in dict.fromkeys(cited)] or result.passages[:2]
    return TeacherAnswer(
        outcome="answered",
        message="This answer was generated by AI from your approved lessons. Check it against the lesson if anything seems unclear.",
        answer=_clean(body),
        sources=[_ref(p) for p in used],
        provider=provider.name,
        latency_ms=latency,
    )
