"""Simple lexical retrieval (BM25) over APPROVED lesson content only.

The corpus is small (a few hundred passages), so an in-process index rebuilt from the database
is fast and avoids a separate vector store. Relevance is decided by a score threshold plus
query-term coverage, which drives the "no approved content" fallback.
"""
import math
import re
from collections import Counter
from dataclasses import dataclass, field

from sqlalchemy.orm import Session, joinedload

from app.content_access import approved_corpus
from app.models import Chapter, Topic, TopicContent

STOPWORDS = set(
    """a an the is are was were be been being am do does did of to in on at by for with from as and or not no
    what which who whom whose why how when where this that these those it its it's i me my we our you your he she they
    them their can could should would will shall may might must about into than then there here also so if but such
    tell explain describe define meaning mean means please give show find example examples between difference
    kya hai hain hota hoti hote kaise ka ki ke mein me se ko aur batao samjhao matlab kyun kab kitna koi yeh ye woh wo
    kuch hum tum aap isko usko liye wala wali""".split()
)
# Keep "example"/"difference" out of coverage but they are common words; equations/units matter more.

IRREGULAR = {"matrices": "matrix", "vertices": "vertex", "axes": "axis", "indices": "index"}

# Deterministic CBSE STEM synonym map so approved NCERT passages are retrieved reliably
# without adding a vector database or letting out-of-scope questions pass.
STEM_SYNONYMS: dict[str, tuple[str, ...]] = {
    "mutualism": ("interaction", "species", "population", "symbiosis", "benefit"),
    "ecology": ("population", "organism", "species", "interaction"),
    "symbiosis": ("mutualism", "interaction", "species"),
    "derivative": ("slope", "tangent", "rate", "change"),
    "tangent": ("derivative", "slope", "curve"),
    "half": ("first", "order", "decay", "rate"),
    "decay": ("first", "order", "rate", "half"),
    "velocity": ("speed", "displacement", "motion"),
    "speed": ("velocity", "distance", "path"),
    "acceleration": ("velocity", "slope", "retardation"),
}

# Hindi (Devanagari) query terms mapped to English lesson vocabulary, so Hindi questions can
# retrieve approved English passages. Scientific meaning is preserved; no translation is stored as content.
HINDI_GLOSSARY = {
    # Motion in a Straight Line (Physics XI)
    "वेग": "velocity", "चाल": "speed", "त्वरण": "acceleration", "विस्थापन": "displacement", "स्थिति": "position",
    "दूरी": "distance path length", "पथ": "path", "गति": "motion", "समीकरण": "equation", "ग्राफ": "graph",
    "आलेख": "graph", "समय": "time", "औसत": "average", "तात्क्षणिक": "instantaneous", "मंदन": "retardation slowing",
    "ढलान": "slope", "प्रवणता": "slope", "क्षेत्रफल": "area", "मुक्त": "free", "पतन": "fall", "पहला": "first",
    "दूसरा": "second", "तीसरा": "third",
    # Laws of Motion (Physics XI)
    "बल": "force", "जड़त्व": "inertia", "संवेग": "momentum", "आवेग": "impulse", "घर्षण": "friction",
    "स्थैतिक": "static", "गतिज": "kinetic", "लोटनिक": "rolling", "तनाव": "tension", "प्रतिक्रिया": "reaction",
    "अभिलंब": "normal", "द्रव्यमान": "mass", "संतुलन": "equilibrium", "अभिकेंद्रीय": "centripetal",
    "आनत": "inclined", "घिरनी": "pulley", "प्रतिक्षेप": "recoil", "संरक्षण": "conservation", "बैंकिंग": "banked",
    # Matrices & Applications of Derivatives (Mathematics XII)
    "आव्यूह": "matrix", "सारणिक": "determinant", "गुणन": "multiplication",
    "पंक्ति": "row", "स्तंभ": "column",
    "अवकलन": "derivative", "अवकलज": "derivative", "स्पर्शरेखा": "tangent", "स्पर्श": "tangent",
    "वर्धमान": "increasing", "ह्रासमान": "decreasing", "उच्चिष्ट": "maximum maxima", "निम्निष्ठ": "minimum minima",
    "चरम": "extrema", "क्रांतिक": "critical", "परिवर्तन": "change rate", "फलन": "function", "वक्र": "curve",
    # Electrochemistry & Chemical Kinetics (Chemistry XII)
    "सेल": "cell", "इलेक्ट्रोड": "electrode", "विभव": "potential",
    "एनोड": "anode", "कैथोड": "cathode", "सेतु": "bridge", "लवण": "salt",
    "अभिक्रिया": "reaction", "दर": "rate", "कोटि": "order", "अर्धायु": "half life", "अर्ध": "half",
    "आयु": "life age", "सक्रियण": "activation", "ऊर्जा": "energy", "स्थिरांक": "constant",
    "सांद्रता": "concentration", "उत्प्रेरक": "catalyst", "टक्कर": "collision", "आर्हेनियस": "arrhenius",
    "शून्य": "zero", "प्रथम": "first",
    # Genetics & Organisms and Populations (Biology XII)
    "मेंडल": "mendel", "प्रभावी": "dominant", "अप्रभावी": "recessive", "एकसंकर": "monohybrid",
    "द्विसंकर": "dihybrid", "जीन": "gene", "युग्मविकल्पी": "allele", "पृथक्करण": "segregation",
    "स्वतंत्र": "independent", "अपव्यूहन": "assortment", "नियम": "law", "अनुपात": "ratio",
    "संकरण": "cross", "मटर": "pea",
    "समष्टि": "population", "जीव": "organism", "घनत्व": "density", "जन्मदर": "natality birth",
    "मृत्युदर": "mortality death", "वृद्धि": "growth", "चरघातांकी": "exponential", "संभार": "logistic",
    "क्षमता": "capacity carrying", "स्पर्धा": "competition", "परजीविता": "parasitism",
    "सहोपकारिता": "mutualism", "सहभोजिता": "commensalism", "परभक्षण": "predation",
    "पिरामिड": "pyramid", "प्रजाति": "species",
}

_TOKEN = re.compile(r"[a-z0-9]+|[\u0900-\u097F]+")


def stem(w: str) -> str:
    if w in IRREGULAR:
        return IRREGULAR[w]
    for suf, rep in (("ations", "at"), ("ation", "at"), ("ions", ""), ("ion", ""), ("ings", ""), ("ing", ""),
                     ("ies", "y"), ("ied", "y"), ("ed", ""), ("s", "")):
        if w.endswith(suf) and len(w) - len(suf) >= 3 and not (suf == "s" and w.endswith("ss")):
            return w[: -len(suf)] + rep
    return w


def tokenize(text: str, expand_hindi: bool = False) -> list[str]:
    out: list[str] = []
    for tok in _TOKEN.findall(text.lower()):
        if "\u0900" <= tok[0] <= "\u097F":
            if expand_hindi:
                # match glossary entries even with attached postpositions, e.g. "वेग" inside "वेगका"
                for hi, en in HINDI_GLOSSARY.items():
                    if hi in tok:
                        out.extend(stem(x) for x in en.split())
            continue
        if tok in STOPWORDS or len(tok) < 2 and not tok.isdigit():
            continue
        out.append(stem(tok))
    return out


@dataclass
class Passage:
    topic_id: int
    topic_title: str
    chapter_title: str
    subject: str
    section: str
    text: str
    tokens: list[str] = field(default_factory=list)


def block_to_text(b: dict) -> tuple[str, str]:
    t = b.get("type")
    if t == "text":
        return b["heading"], " ".join(b["paragraphs"])
    if t == "definition":
        return f"Definition: {b['term']}", f"{b['term']}: {b['definition']}"
    if t == "equation":
        vars_ = "; ".join(f"{v['symbol']} ({v['spoken']}) is {v['meaning']}" + (f" in {v['unit']}" if v.get("unit") else "") for v in b["variables"])
        return f"Equation: {b['label']}", " ".join(
            x for x in [f"{b['label']}: {b['notation']}.", f"Read as: {b['spoken']}", b.get("braille_maths") and f"Braille maths: {b['braille_maths']}.", f"Where {vars_}." if vars_ else "", b.get("conditions") and f"Valid when: {b['conditions']}", b.get("explanation")] if x
        )
    if t == "graph":
        return f"Graph: {b['title']}", " ".join(
            [f"{b['title']}. Horizontal axis: {b['x_axis']['label']} in {b['x_axis']['unit']}. Vertical axis: {b['y_axis']['label']} in {b['y_axis']['unit']}.",
             f"Shape: {b['shape']}", " ".join(b["key_points"]), " ".join(b["interpretation"])]
        )
    if t == "worked_example":
        return f"Worked example: {b['title']}", f"Problem: {b['problem']} Steps: {' '.join(b['steps'])} Answer: {b['answer']}"
    if t == "table":
        rows = " ".join("; ".join(str(c) for c in r) + "." for r in b["rows"])
        return b["caption"], f"{b['caption']}. {b['spoken_summary']} {rows}"
    if t == "matrix":
        return f"Matrix {b['name']}", f"{b['spoken']} {b.get('note', '')}"
    if t == "key_points":
        return "Key points", " ".join(b["items"])
    if t == "note":
        return b["kind"].replace("_", " ").title(), b["body"]
    return "", ""


# Lightweight in-process BM25 corpus cache keyed by approved-content fingerprint
# ((id, topic_id, version, reviewed_at_iso, summary_len, section_count), ...), so it
# auto-invalidates on any approval/update or isolated test DB fixture switch.
_CORPUS_CACHE: dict[str, tuple[tuple[tuple[int, int, int, str | None, str, int], ...], list[Passage]]] = {}


def clear_passage_cache() -> None:
    _CORPUS_CACHE.clear()


def build_passages(db: Session) -> list[Passage]:
    contents: list[TopicContent] = approved_corpus(db, "en")
    fingerprint = tuple(
        sorted(
            (
                c.id,
                c.topic_id,
                c.version,
                c.reviewed_at.isoformat() if c.reviewed_at else None,
                str(c.body.get("summary", ""))[:80] if isinstance(c.body, dict) else "",
                len(c.body.get("sections", [])) if isinstance(c.body, dict) else 0,
            )
            for c in contents
        )
    )
    cached = _CORPUS_CACHE.get("en")
    if cached is not None and cached[0] == fingerprint:
        return cached[1]
    topics = {
        t.id: t
        for t in db.query(Topic).options(joinedload(Topic.chapter).joinedload(Chapter.subject)).filter(Topic.id.in_([c.topic_id for c in contents]))
    }
    passages: list[Passage] = []
    for c in contents:
        t = topics[c.topic_id]
        meta = dict(topic_id=t.id, topic_title=t.title, chapter_title=t.chapter.title, subject=t.chapter.subject.name)
        body = c.body
        overview = f"{t.title}. {body.get('summary', '')} Learning objectives: {' '.join(body.get('learning_objectives', []))}"
        passages.append(Passage(**meta, section="Overview", text=overview))
        for b in body.get("sections", []):
            section, text = block_to_text(b)
            if text:
                passages.append(Passage(**meta, section=section, text=text))
    for p in passages:
        # Topic and section titles are indexed with the text so "what is acceleration" finds the topic.
        p.tokens = tokenize(f"{p.topic_title} {p.section} {p.text}")
    _CORPUS_CACHE["en"] = (fingerprint, passages)
    return passages


@dataclass
class RetrievalResult:
    passages: list[Passage]
    scores: list[float]
    query_terms: list[str]
    coverage: float
    relevant: bool


MIN_SCORE = 2.0
MIN_COVERAGE = 0.6


def retrieve(passages: list[Passage], question: str, topic_id: int | None = None, k: int = 4) -> RetrievalResult:
    q_terms = list(dict.fromkeys(tokenize(question, expand_hindi=True)))
    if not q_terms or not passages:
        return RetrievalResult([], [], q_terms, 0.0, False)
    # Build per-term synonym sets (exact term always preferred with weight 1.0; synonyms 0.75).
    term_weights: dict[str, float] = {t: 1.0 for t in q_terms}
    syn_map: dict[str, set[str]] = {}
    for t in q_terms:
        syns = {stem(s) for s in STEM_SYNONYMS.get(t, ())}
        if syns:
            syn_map[t] = syns
            for s in syns:
                term_weights.setdefault(s, 0.75)
    N = len(passages)
    avgdl = sum(len(p.tokens) for p in passages) / N
    df = Counter()
    for p in passages:
        df.update(set(p.tokens))
    k1, b = 1.5, 0.75
    scored = []
    for p in passages:
        tf = Counter(p.tokens)
        dl = len(p.tokens)
        s = 0.0
        for term, wt in term_weights.items():
            if term not in tf:
                continue
            idf = math.log(1 + (N - df[term] + 0.5) / (df[term] + 0.5))
            s += wt * idf * tf[term] * (k1 + 1) / (tf[term] + k1 * (1 - b + b * dl / avgdl))
        if s > 0 and set(q_terms) & set(tokenize(p.topic_title)):
            s *= 1.2  # passage belongs to a topic named by the question
        if s > 0 and topic_id is not None and p.topic_id == topic_id:
            s *= 1.3  # prefer the topic the student is studying
        if s > 0:
            scored.append((s, p))
    scored.sort(key=lambda x: x[0], reverse=True)
    top = scored[:k]
    # Coverage counts a query term as covered when the term OR one of its CBSE STEM synonyms appears.
    def _term_covered(t: str, ptokens: set[str]) -> bool:
        return (t in ptokens) or bool(syn_map.get(t, set()) & ptokens)
    coverage = max((sum(1 for t in q_terms if _term_covered(t, set(p.tokens))) / len(q_terms) for _, p in top[:3]), default=0.0)
    relevant = bool(top) and top[0][0] >= MIN_SCORE and coverage >= MIN_COVERAGE
    return RetrievalResult([p for _, p in top], [s for s, _ in top], q_terms, coverage, relevant)
