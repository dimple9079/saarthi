"""Build-team academic check of the approved question bank.

Recomputes every numeric answer from first principles (independently of the stored key), checks MCQ keys
point to a real option, checks units and tolerances, and flags notation that may be hard to speak or braille.
This is a BUILD-TEAM check, not an independent teacher approval.
Usage: PYTHONPATH=. .venv/bin/python scripts/academic_check.py [--markdown out.md]
"""
import math
import re
import sys

from sqlalchemy import select

from app.db import SessionLocal
from app.models import Availability, Chapter, ContentStatus, Question, QuestionType, Topic

g = 10.0
E = {"Zn": -0.76, "Cu": 0.34, "Ag": 0.80, "H": 0.0}


def det(m):
    if len(m) == 1:
        return m[0][0]
    return sum((-1) ** j * m[0][j] * det([r[:j] + r[j + 1:] for r in m[1:]]) for j in range(len(m)))


def matmul(a, b):
    return [[sum(a[i][k] * b[k][j] for k in range(len(b))) for j in range(len(b[0]))] for i in range(len(a))]


A = [[2, -1], [0, 3]]; B = [[1, 4], [5, -2]]

# slug -> (independently computed value, unit expected, working)
EXPECTED = {
    "neg-to-pos": (6 - (-4), "m", "x_f − x_i = 6 − (−4)"),
    "car-back": (-5 - 15, "m", "−5 − 15"),
    "path-65": (40 + 25, "m", "40 + 25"),
    "avg-speed-15": (120 / 8, "m/s", "120 / 8"),
    "v-3t2": (6 * 2, "m/s", "dx/dt = 6t at t=2"),
    "cyclist-speed": ((300 + 100) / (60 + 40), "m/s", "400 m / 100 s"),
    "cyclist-velocity": ((300 - 100) / (60 + 40), "m/s", "200 m / 100 s"),
    "v-5t-2t2": (5 + 4 * 3, "m/s", "dx/dt = 5 + 4t at t=3"),
    "avg-acc-4": ((14 - 2) / 3, "m/s²", "(14 − 2)/3"),
    "train-brake": ((0 - 25) / 10, "m/s²", "(0 − 25)/10"),
    "a-from-v": (8 * 2, "m/s²", "dv/dt = 8t at t=2"),
    "area-24": (0.5 * 4 * 12, "m", "½ × 4 × 12"),
    "v-u-at": (0 + 3 * 5, "m/s", "v = u + at"),
    "s-56": (10 * 4 + 0.5 * 2 * 16, "m", "s = ut + ½at²"),
    "rest-100": (0.5 * 2 * 100, "m", "½ a t²"),
    "bike-stop": (20**2 / (2 * 4), "m", "u²/(2|a|)"),
    "drop-45": (0.5 * g * 9, "m", "½ g t²"),
    "throw-15": (15**2 / (2 * g), "m", "u²/(2g)"),
    "vt-rect": (6 * 5, "m", "6 × 5"),
    "two-stage-disp": (0.5 * 4 * 8 + 6 * 8, "m", "triangle 16 + rectangle 48"),
    "two-stage-acc": (8 / 4, "m/s²", "8/4"),
    "at-area": (3 * 4, "m/s", "area under a–t"),
    "zn-electrons": (2, "electrons", "Zn → Zn²⁺ + 2e⁻"),
    "mg-ag-ratio": (2, "silver ions", "Mg + 2Ag⁺ → Mg²⁺ + 2Ag"),
    "she-zero": (0.0, "V", "defined"),
    "zn-ag-emf": (E["Ag"] - E["Zn"], "V", "E°cathode − E°anode"),
    "cu-ag-emf": (E["Ag"] - E["Cu"], "V", "0.80 − 0.34"),
    "nernst-104": ((E["Cu"] - E["Zn"]) - 0.0591 / 2 * math.log10(1 / 0.01), "V", "1.10 − (0.0591/2) log(1/0.01)"),
    "zn-she-emf": (E["H"] - E["Zn"], "V", "0 − (−0.76)"),
    "elements-3x4": (3 * 4, "elements", "m × n"),
    "a21": (3, None, "row 2 column 1"),
    "sum-12": (A[0][1] + B[0][1], None, "−1 + 4"),
    "product-11": (matmul(A, B)[0][0], None, "2·1 + (−1)·5"),
    "det-10": (det(([[3, 2], [1, 4]])), None, "12 − 2"),
    "det-11": (det(([[2, -3], [1, 4]])), None, "8 + 3"),
    "det-zero": (det(([[5, 2], [10, 4]])), None, "20 − 20"),
    "det-3x3-13": (det(([[1, 0, 2], [3, 1, 0], [0, 2, 1]])), None, "1(1) − 0 + 2(6)"),
    "area-6": (abs(0.5 * det([[0, 0, 1], [4, 0, 1], [0, 3, 1]])), "square units", "½|det|"),
    "f2-dwarf-400": (400 / 4, "plants", "1/4 tt"),
    "f2-hetero-percent": (50, "percent", "2/4 Tt"),
    "gamete-types": (2**2, "kinds", "2ⁿ, n = 2"),
    "round-yellow-1600": (1600 * 9 / 16, "seeds", "9/16"),
    "round-green-1600": (1600 * 3 / 16, "seeds", "3/16"),
    "derivative-square-at-3": (2 * 3, None, "d(x²)/dx = 2x at x=3"),
    "cubic-derivative-at-2": (3 * 2**2, None, "d(x³)/dx = 3x² at x=2"),
    "five-x2-at-2": (10 * 2, None, "d(5x²)/dx = 10x at x=2"),
    "quadratic-at-1": (2 * 1 + 4, None, "d(x²+4x)/dx = 2x+4 at x=1"),
    "tangent-x2-at-4": (2 * 4, None, "slope = 2x at x=4"),
    "sqrt-approx-410": (2 + 0.1 / 4, None, "differential estimate near x=4"),
    "stationary-x-cubic": (2, None, "3x(x−2)=0"),
    "f-at-zero": (2, None, "f(0)=0−0+2"),
    "f-at-two": (2**3 - 3 * 2**2 + 2, None, "f(2)=8−12+2"),
    "zero-order-k": ((0.80 - 0.60) / 10, "mol L⁻¹ s⁻¹", "(0.80−0.60)/10"),
    "first-order-half-life": (0.693 / 0.0693, "min", "0.693/k"),
    "first-order-k-from-slope": (0.04, "s⁻¹", "absolute value of first-order plot slope"),
    "zero-order-half-life": (0.60 / (2 * 0.03), "min", "[A]0/(2k)"),
    "activation-energy-from-slope": (6000 * 8.314 / 1000, "kJ mol⁻¹", "|slope| × R"),
    "ln-ratio-arrhenius": (50000 / 8.314 * (1 / 300 - 1 / 310), None, "Ea/R × (1/T1−1/T2)"),
    "activation-from-slope-2": (4000 * 8.314 / 1000, "kJ mol⁻¹", "|slope| × R"),
    "population-balance": (500 + 80 - 30 + 20 - 10, "individuals", "N + births − deaths + immigration − emigration"),
    "population-growth-net": (120 - 45, "individuals", "births − deaths"),
}

HARD_TO_SPEAK = re.compile(r"[²³⁺⁻₂₃|]")


def main() -> int:
    md = "--markdown" in sys.argv
    out_path = sys.argv[sys.argv.index("--markdown") + 1] if md else None
    rows, problems = [], []
    with SessionLocal() as db:
        qs = db.execute(
            select(Question, Topic).join(Topic, Topic.id == Question.topic_id)
            .join(Chapter, Chapter.id == Topic.chapter_id)
            .where(
                Question.status == ContentStatus.approved,
                Question.language == "en",
                Chapter.availability == Availability.available,
            )
            .order_by(Topic.id, Question.kind, Question.order)
        ).all()
        for q, t in qs:
            notes = []
            status = "ok"
            if q.qtype == QuestionType.numeric:
                if q.slug not in EXPECTED:
                    status = "NOT CHECKED"; notes.append("no independent computation")
                else:
                    val, unit, work = EXPECTED[q.slug]
                    if not math.isclose(q.numeric_answer, val, abs_tol=max(q.tolerance or 0, 1e-9)):
                        status = "MISMATCH"; notes.append(f"stored {q.numeric_answer}, computed {val}")
                    if unit is not None and (q.unit or "") != unit:
                        status = "MISMATCH"; notes.append(f"unit '{q.unit}' expected '{unit}'")
                    tol = q.tolerance or 0
                    if val and tol / abs(val) > 0.02:
                        notes.append(f"tolerance {tol} is over 2% of the answer")
                    notes.append(f"computed {val:g} via {work}")
            else:
                ids = [o["id"] for o in (q.options or [])]
                if q.correct_option not in ids:
                    status = "MISMATCH"; notes.append("key not among options")
                if len(ids) < 3:
                    notes.append("fewer than 3 options")
                key_text = next((o["text"] for o in q.options if o["id"] == q.correct_option), "")
                notes.append(f"key ({q.correct_option}): {key_text[:90]}; key needs subject-expert confirmation")
            if not q.explanation.strip():
                status = "MISMATCH"; notes.append("missing explanation")
            if HARD_TO_SPEAK.search(q.prompt):
                notes.append("prompt uses symbols (superscripts, subscripts or |); relies on the spoken-maths layer")
            if status != "ok":
                problems.append((t.slug, q.slug, status, notes))
            rows.append((t.title, q.kind.value, q.slug, q.qtype.value, status, "; ".join(notes)))
    by_topic = {}
    for r in rows:
        by_topic.setdefault(r[0], []).append(r)
    print(f"questions checked: {len(rows)}; topics: {len(by_topic)}; problems: {len(problems)}")
    for p in problems:
        print("PROBLEM", p)
    if out_path:
        with open(out_path, "w") as f:
            f.write("# Build-team academic check: question bank\n\n")
            f.write("Generated by `backend/scripts/academic_check.py`. This is a **build-team check**, not an independent teacher approval. ")
            f.write("Numeric answers are recomputed from first principles; MCQ keys are only checked to point at an existing option and still need a subject expert.\n\n")
            f.write(f"Questions: {len(rows)}. Topics: {len(by_topic)}. Problems found: {len(problems)}.\n\n")
            for title, rs in by_topic.items():
                f.write(f"## {title}\n\n| Set | Question | Type | Result | Notes |\n|---|---|---|---|---|\n")
                for r in rs:
                    f.write(f"| {r[1]} | {r[2]} | {r[3]} | {r[4]} | {r[5].replace('|', '∣')} |\n")
                f.write("\n")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
