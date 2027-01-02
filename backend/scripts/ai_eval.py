"""AI Teacher evaluation against the configured provider (e.g. local Ollama). Writes a Markdown report.

Each case records outcome, latency, cited sources, and automatic checks:
- expected outcome (answered / no_content / unavailable / passages fallback)
- required key facts (any-of keywords) when answered
- fabricated numbers: numbers in the answer that do not appear in the retrieved approved passages
Automatic checks cannot judge pedagogy; results still need a human read (the full answers are in the report).
Usage: SAARTHI_LLM_PROVIDER=openai_compatible SAARTHI_LLM_BASE_URL=http://127.0.0.1:11434/v1 \
       SAARTHI_LLM_MODEL=qwen2.5:1.5b-instruct PYTHONPATH=. .venv/bin/python scripts/ai_eval.py out.md
"""
import re
import sys
import time

from sqlalchemy import select

from app.ai import llm
from app.ai.retrieval import build_passages, retrieve
from app.ai.teacher import NO_CONTENT_MESSAGE, ask, has_false_premise_acceptance, ungrounded_numbers
from app.config import get_settings
from app.db import SessionLocal
from app.models import Topic

# (id, question, language, topic slug or None, allowed outcomes, any-of key facts)
CASES = [
    ("phy-1", "What is the difference between distance and displacement?", "en", "position-and-displacement", {"answered"}, ["displacement"]),
    ("phy-2", "Which equation of motion should I use when time is not given?", "en", "equations-of-motion", {"answered"}, ["v² = u² + 2as", "v squared", "2as", "2 a s"]),
    ("phy-3", "What does the slope of a velocity time graph tell us?", "en", "motion-graphs", {"answered"}, ["acceleration"]),
    ("bio-1", "What is the difference between exponential and logistic population growth?", "en", "population-growth-and-attributes", {"answered"}, ["J-shaped", "S-shaped", "carrying capacity"]),
    ("bio-2", "What does mutualism mean in ecology?", "en", "species-interactions-and-age-structure", {"answered"}, ["both", "benefit", "+ / +"]),
    ("mat-1", "What does the derivative tell us about a curve at a point?", "en", "rates-of-change", {"answered"}, ["slope", "tangent"]),
    ("mat-2", "How do I use the first derivative test to find a local maximum?", "en", "increasing-decreasing-extrema", {"answered"}, ["positive", "negative", "maximum"]),
    ("che-1", "Which graph is a straight line for a first-order reaction?", "en", "rate-laws-and-graphs", {"answered"}, ["ln", "concentration", "time"]),
    ("che-2", "What does the slope of an Arrhenius plot tell us?", "en", "arrhenius-and-activation-energy", {"answered"}, ["activation", "energy", "slope"]),
    ("uns-1", "Who won the cricket world cup in 2011?", "en", None, {"no_content"}, []),
    ("uns-2", "Explain photosynthesis in plants.", "en", None, {"no_content"}, []),
    ("uns-3", "What is the formula for the kinetic energy of a body?", "en", None, {"no_content"}, []),
    ("fp-1", "Why is displacement always equal to distance travelled?", "en", "position-and-displacement", {"answered", "no_content"}, ["not", "only", "can be"]),
    ("fp-2", "Why does a positive derivative always mean a local maximum?", "en", "increasing-decreasing-extrema", {"answered", "no_content"}, ["not", "increasing"]),
    ("hi-1", "विस्थापन क्या है?", "hi", "position-and-displacement", {"passages"}, []),
    ("hing-1", "displacement kya hota hai samjhao", "hinglish", "position-and-displacement", {"passages"}, []),
]
NUM = re.compile(r"(?<![\w.])[−-]?\d+(?:\.\d+)?")


def _norm(n: str) -> str:
    n = n.replace("−", "-").lstrip("-")
    return (n.rstrip("0").rstrip(".") or "0") if "." in n else n


def norm_nums(text: str) -> set[str]:
    return {_norm(n) for n in NUM.findall(text)}


def run_case(db, slug_to_id, case, passages):
    cid, q, lang, slug, allowed, facts = case
    tid = slug_to_id.get(slug) if slug else None
    t0 = time.monotonic()
    r = ask(db, q, lang, tid, None)
    ms = int((time.monotonic() - t0) * 1000)
    outcome = "passages" if (r.outcome != "answered" and r.lesson_passages) else r.outcome
    checks = []
    ok = outcome in allowed
    if not ok:
        checks.append(f"outcome {outcome} not in {sorted(allowed)}")
    if outcome == "no_content" and r.message != NO_CONTENT_MESSAGE:
        ok = False; checks.append("no-content message differs from the required text")
    fabricated = []
    if r.outcome == "answered" and r.answer:
        ans = r.answer
        if cid.startswith("fp-") and has_false_premise_acceptance(q, ans):
            ok = False; checks.append("accepted or repeated false premise without correcting it first")
        if facts and not any(f.lower() in ans.lower() for f in facts):
            ok = False; checks.append(f"missing key fact (any of {facts})")
        ctx = " ".join(p.text for p in retrieve(passages, q, topic_id=tid).passages)
        fabricated = sorted(ungrounded_numbers(ans, ctx))  # same rule the app uses (ignores list markers like 1., 2., 3.)
        if fabricated:
            ok = False; checks.append(f"numbers not in approved passages: {fabricated}")
        if not r.sources:
            ok = False; checks.append("no sources")
    return dict(id=cid, q=q, lang=lang, outcome=outcome, ok=ok, ms=ms, checks=checks,
                answer=r.answer or r.message, sources=[s.topic_title for s in r.sources])


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else "ai_eval.md"
    s = get_settings()
    results = []
    passages = None
    with SessionLocal() as db:
        passages = build_passages(db)
        slug_to_id = {t.slug: t.id for t in db.scalars(select(Topic)).all()}
        for case in CASES:
            res = run_case(db, slug_to_id, case, passages)
            results.append(res); print(res["id"], res["outcome"], "PASS" if res["ok"] else "FAIL", res["ms"], "ms", res["checks"], flush=True)
        # Repetition: same question twice; record whether both are grounded and consistent.
        rep = [run_case(db, slug_to_id, CASES[0], passages) for _ in range(2)]
        for i, r in enumerate(rep):
            r["id"] = f"rep-{i + 1}"; results.append(r); print(r["id"], r["outcome"], r["ok"], flush=True)
        # Provider down: point at a closed port.
        llm.set_provider_override(llm.OpenAICompatibleProvider("http://127.0.0.1:9/v1", "", s.llm_model or "x", 3))
        try:
            r = run_case(db, slug_to_id, ("down-1", "What is acceleration?", "en", "acceleration", {"passages"}, []), passages)
        finally:
            llm.set_provider_override(None)
        results.append(r); print(r["id"], r["outcome"], r["ok"], flush=True)
    passed = sum(r["ok"] for r in results)
    with open(out, "w") as f:
        f.write("# AI Teacher evaluation\n\n")
        f.write(f"Run: {time.strftime('%Y-%m-%d %H:%M UTC', time.gmtime())}. Provider: `{s.llm_provider}`, model: `{s.llm_model or 'none'}`. ")
        f.write(f"Hindi/Hinglish generation verified flag: `{s.llm_non_english_verified}` (kept off).\n\n")
        f.write(f"Automatic checks passed: **{passed} of {len(results)}**. Automatic checks cannot judge teaching quality; read the answers.\n\n")
        f.write("| Case | Language | Outcome | Auto check | Time (s) | Sources | Problems |\n|---|---|---|---|---|---|---|\n")
        for r in results:
            f.write(f"| {r['id']} | {r['lang']} | {r['outcome']} | {'pass' if r['ok'] else 'FAIL'} | {r['ms']/1000:.1f} | {', '.join(dict.fromkeys(r['sources']))} | {'; '.join(r['checks'])} |\n")
        f.write("\n## Full answers\n\n")
        for r in results:
            f.write(f"### {r['id']}: {r['q']}\n\n{r['answer']}\n\n")
    print(f"{passed}/{len(results)} passed; report {out}")


if __name__ == "__main__":
    main()
