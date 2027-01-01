"""Deterministic subject-specialist STEM solvers for SAARTHI (Math, Physics, Chemistry, Biology, Graph)."""
from __future__ import annotations

import ast
import math
import re
from collections import Counter
from fractions import Fraction
from typing import Any

from .engine import StemError, StemSolution, StemStep, fmt_num, safe_eval_numeric
from .math_speech import MathSpeechError, expression_result

# ---------------------------------------------------------------------------
# Mathematics Intelligence
# ---------------------------------------------------------------------------

def solve_math_expression(expr: str) -> StemSolution:
    """Parse spoken/typed expression safely and evaluate if purely numeric."""
    try:
        parsed = expression_result(expr)
    except MathSpeechError as exc:
        raise StemError(str(exc)) from exc
    notation = parsed["notation"]
    value_str: str | None = None
    try:
        val = safe_eval_numeric(notation)
        value_str = fmt_num(val)
    except StemError:
        value_str = None
    steps = [
        StemStep(1, "Parse expression", notation, f"Spoken form: {parsed['spoken']}."),
    ]
    if value_str is not None:
        steps.append(StemStep(2, "Evaluate deterministically", f"{notation} = {value_str}", "Computed using safe AST arithmetic."))
        return StemSolution(
            subject="mathematics",
            problem_type="expression",
            answer=value_str,
            unit=None,
            spoken_summary=f"{parsed['spoken']} equals {value_str}.",
            steps=steps,
            data={"notation": notation, "spoken": parsed["spoken"], "mathml": parsed["mathml"]},
        )
    return StemSolution(
        subject="mathematics",
        problem_type="expression",
        answer=notation,
        unit=None,
        spoken_summary=f"Parsed expression: {parsed['spoken']}.",
        steps=steps,
        data={"notation": notation, "spoken": parsed["spoken"], "mathml": parsed["mathml"]},
    )


def solve_quadratic(a: float, b: float, c: float) -> StemSolution:
    """Solve a*x^2 + b*x + c = 0 with full discriminant analysis."""
    if abs(a) < 1e-12:
        if abs(b) < 1e-12:
            raise StemError("Coefficients a and b cannot both be zero.")
        root = -c / b
        ans = f"x = {fmt_num(root)}"
        return StemSolution(
            subject="mathematics",
            problem_type="linear_equation",
            answer=ans,
            unit=None,
            spoken_summary=f"This reduces to a linear equation with solution {ans}.",
            steps=[
                StemStep(1, "Equation", f"{fmt_num(b)}x + {fmt_num(c)} = 0", "Since a is zero, this is a linear equation."),
                StemStep(2, "Isolate x", f"x = {-fmt_num(c) if c >= 0 else fmt_num(-c)} / {fmt_num(b)} = {fmt_num(root)}", "Divide both sides by b."),
            ],
            data={"roots": [root]},
        )

    disc = b * b - 4 * a * c
    eq_str = f"{fmt_num(a)}x^2 + {fmt_num(b)}x + {fmt_num(c)} = 0"
    steps = [
        StemStep(1, "Standard form", eq_str, f"Identify a = {fmt_num(a)}, b = {fmt_num(b)}, c = {fmt_num(c)}."),
        StemStep(2, "Discriminant", f"D = ({fmt_num(b)})^2 - 4({fmt_num(a)})({fmt_num(c)}) = {fmt_num(disc)}", "D determines the nature of the roots."),
    ]
    if disc > 1e-12:
        sq = math.sqrt(disc)
        r1 = (-b + sq) / (2 * a)
        r2 = (-b - sq) / (2 * a)
        ans = f"x = {fmt_num(r1)}, {fmt_num(r2)}"
        steps.append(StemStep(3, "Two distinct real roots", ans, f"x = (-b ± √D) / (2a) with √D = {fmt_num(sq)}."))
        return StemSolution(
            subject="mathematics",
            problem_type="quadratic_equation",
            answer=ans,
            unit=None,
            spoken_summary=f"Discriminant is {fmt_num(disc)}, so there are two real roots: {fmt_num(r1)} and {fmt_num(r2)}.",
            steps=steps,
            data={"discriminant": disc, "roots": [r1, r2], "nature": "two_real"},
        )
    if abs(disc) <= 1e-12:
        r = -b / (2 * a)
        ans = f"x = {fmt_num(r)} (repeated)"
        steps.append(StemStep(3, "One repeated real root", ans, "Since D = 0, x = -b / (2a)."))
        return StemSolution(
            subject="mathematics",
            problem_type="quadratic_equation",
            answer=ans,
            unit=None,
            spoken_summary=f"Discriminant is zero, so there is one repeated real root: {fmt_num(r)}.",
            steps=steps,
            data={"discriminant": 0.0, "roots": [r], "nature": "repeated_real"},
        )
    real = -b / (2 * a)
    imag = math.sqrt(-disc) / (2 * abs(a))
    ans = f"x = {fmt_num(real)} ± {fmt_num(imag)}i"
    steps.append(StemStep(3, "Two complex conjugate roots", ans, "Since D < 0, roots are non-real conjugates."))
    return StemSolution(
        subject="mathematics",
        problem_type="quadratic_equation",
        answer=ans,
        unit=None,
        spoken_summary=f"Discriminant is negative ({fmt_num(disc)}), so there are two complex roots: {fmt_num(real)} plus or minus {fmt_num(imag)} i.",
        steps=steps,
        data={"discriminant": disc, "real": real, "imag": imag, "nature": "complex_conjugate"},
    )


def solve_polynomial_derivative(coefficients: list[float], evaluate_at: float | None = None) -> StemSolution:
    """Differentiate a polynomial given in ascending power order [c0, c1, c2, ...] -> c0 + c1*x + c2*x^2."""
    if not coefficients:
        raise StemError("Provide at least one polynomial coefficient.")
    if len(coefficients) > 12:
        raise StemError("Polynomial degree must be at most 11.")

    def _fmt_poly(cs: list[float]) -> str:
        terms: list[str] = []
        for power in range(len(cs) - 1, -1, -1):
            coef = cs[power]
            if abs(coef) < 1e-12:
                continue
            if power == 0:
                terms.append(fmt_num(coef))
            elif power == 1:
                terms.append(f"{fmt_num(coef)}x")
            else:
                terms.append(f"{fmt_num(coef)}x^{power}")
        return " + ".join(terms).replace("+ -", "- ") or "0"

    deriv = [coefficients[p] * p for p in range(1, len(coefficients))] or [0.0]
    second_deriv = [deriv[p] * p for p in range(1, len(deriv))] or [0.0]
    poly_str = _fmt_poly(coefficients)
    deriv_str = _fmt_poly(deriv)
    second_deriv_str = _fmt_poly(second_deriv)

    def _eval_poly(cs: list[float], x_val: float) -> float:
        return sum(cs[p] * (x_val ** p) for p in range(len(cs)))

    # Strip trailing zeros from derivative to determine exact polynomial degree of f'(x)
    d_trim = list(deriv)
    while len(d_trim) > 1 and abs(d_trim[-1]) < 1e-12:
        d_trim.pop()

    crit_points: list[dict[str, Any]] = []
    crit_status = "closed_form"
    roots: list[float] = []
    if len(d_trim) == 1:
        # Constant derivative (linear or constant f): no isolated critical points
        if abs(d_trim[0]) < 1e-12:
            crit_status = "everywhere_stationary"
    elif len(d_trim) == 2:
        # Linear f'(x) = b0 + b1*x -> exact root x = -b0/b1
        roots = [-d_trim[0] / d_trim[1]]
    elif len(d_trim) == 3:
        # Quadratic f'(x) = c0 + c1*x + c2*x^2 -> exact quadratic formula
        qc, qb, qa = d_trim[0], d_trim[1], d_trim[2]
        disc = qb * qb - 4.0 * qa * qc
        if abs(disc) < 1e-12:
            roots = [-qb / (2.0 * qa)]
        elif disc > 0:
            sq = math.sqrt(disc)
            roots = sorted([(-qb - sq) / (2.0 * qa), (-qb + sq) / (2.0 * qa)])
    else:
        crit_status = "degree_exceeds_closed_form"

    for r in roots:
        f_val = _eval_poly(coefficients, r)
        f2_val = _eval_poly(second_deriv, r)
        if f2_val > 1e-12:
            kind = "local_minimum"
        elif f2_val < -1e-12:
            kind = "local_maximum"
        else:
            # First-derivative sign-change fallback when f''(r) = 0
            delta = 1e-3
            s_left = _eval_poly(deriv, r - delta)
            s_right = _eval_poly(deriv, r + delta)
            if s_left > 1e-12 and s_right < -1e-12:
                kind = "local_maximum"
            elif s_left < -1e-12 and s_right > 1e-12:
                kind = "local_minimum"
            else:
                kind = "stationary_inflection_or_saddle"
        crit_points.append({
            "x": round(r, 6),
            "y": round(f_val, 6),
            "f_double_prime": round(f2_val, 6),
            "classification": kind,
        })

    monotonic: list[dict[str, str]] = []
    if crit_status == "closed_form":
        bounds: list[float] = sorted(roots)
        cuts = [None, *bounds, None]
        for i in range(len(cuts) - 1):
            lo, hi = cuts[i], cuts[i + 1]
            if lo is None and hi is None:
                test_x = 0.0
                label = "(-∞, +∞)"
            elif lo is None and hi is not None:
                test_x = hi - 1.0
                label = f"(-∞, {fmt_num(hi)})"
            elif lo is not None and hi is None:
                test_x = lo + 1.0
                label = f"({fmt_num(lo)}, +∞)"
            else:
                assert lo is not None and hi is not None
                test_x = 0.5 * (lo + hi)
                label = f"({fmt_num(lo)}, {fmt_num(hi)})"
            slope_sample = _eval_poly(deriv, test_x)
            beh = "increasing" if slope_sample > 1e-12 else ("decreasing" if slope_sample < -1e-12 else "constant")
            monotonic.append({"interval": label, "behaviour": beh})

    steps = [
        StemStep(1, "Original function", f"f(x) = {poly_str}", "Coefficients are in ascending powers of x (exact symbolic polynomial)."),
        StemStep(2, "First & second derivatives", f"f'(x) = {deriv_str}; f''(x) = {second_deriv_str}", "Apply d/dx (a·x^n) = n·a·x^(n-1) to each term."),
    ]
    data: dict[str, Any] = {
        "method": "exact_symbolic_polynomial",
        "domain": "(-∞, +∞)",
        "derivative_coefficients": deriv,
        "derivative": deriv_str,
        "second_derivative_coefficients": second_deriv,
        "second_derivative": second_deriv_str,
        "critical_points_status": crit_status,
        "critical_points": crit_points,
        "monotonic_intervals": monotonic,
        "assumptions": ["Exact symbolic polynomial differentiation over all real numbers ℝ", "Local extrema classifications are exact for polynomials up to degree 3 (no global claim unless domain boundaries are supplied)"],
    }
    if crit_points:
        cp_txt = "; ".join(f"x={fmt_num(cp['x'])} ({cp['classification'].replace('_', ' ')})" for cp in crit_points)
        steps.append(StemStep(3, "Critical points", cp_txt, "Exact roots of f'(x) = 0 classified via f''(x) / sign-change test."))
    if evaluate_at is not None:
        val = _eval_poly(deriv, evaluate_at)
        f_at = _eval_poly(coefficients, evaluate_at)
        intercept = f_at - val * evaluate_at
        tangent_line = f"y = {fmt_num(val)}x + {fmt_num(intercept)}".replace("+ -", "- ")
        steps.append(StemStep(len(steps) + 1, "Evaluate slope & tangent", f"f'({fmt_num(evaluate_at)}) = {fmt_num(val)}; tangent: {tangent_line}", f"Substitute x = {fmt_num(evaluate_at)} into f(x) and f'(x)."))
        data["slope_at"] = evaluate_at
        data["slope_value"] = val
        data["f_at"] = round(f_at, 6)
        data["tangent_line"] = tangent_line
        return StemSolution(
            subject="mathematics",
            problem_type="polynomial_derivative",
            answer=f"f'(x) = {deriv_str}; f'({fmt_num(evaluate_at)}) = {fmt_num(val)}; tangent {tangent_line}",
            unit=None,
            spoken_summary=f"The exact derivative is {deriv_str} and second derivative is {second_deriv_str}. At x equals {fmt_num(evaluate_at)}, the tangent slope is {fmt_num(val)} with tangent line {tangent_line}.",
            steps=steps,
            data=data,
        )
    return StemSolution(
        subject="mathematics",
        problem_type="polynomial_derivative",
        answer=f"f'(x) = {deriv_str}",
        unit=None,
        spoken_summary=f"The exact derivative of {poly_str} is {deriv_str} and the second derivative is {second_deriv_str}.",
        steps=steps,
        data=data,
    )


def _validate_matrix(name: str, raw: list[list[float]]) -> list[list[float]]:
    if not raw or not all(isinstance(row, list) and len(row) > 0 for row in raw):
        raise StemError(f"Matrix {name} must be a non-empty 2D list of numbers.")
    rows = len(raw)
    cols = len(raw[0])
    if rows > 10 or cols > 10:
        raise StemError(f"Matrix {name} dimensions must be at most 10 by 10.")
    out: list[list[float]] = []
    for r_idx, row in enumerate(raw):
        if len(row) != cols:
            raise StemError(f"Matrix {name} row {r_idx + 1} has {len(row)} entries, expected {cols}.")
        clean_row: list[float] = []
        for val in row:
            if isinstance(val, bool) or not isinstance(val, (int, float)) or not math.isfinite(val):
                raise StemError(f"Matrix {name} contains an invalid non-numeric value.")
            clean_row.append(float(val))
        out.append(clean_row)
    return out


def solve_matrix_multiply(matrix_a: list[list[float]], matrix_b: list[list[float]]) -> StemSolution:
    """Deterministically multiply two rectangular numeric matrices A (m×n) and B (n×p)."""
    a = _validate_matrix("A", matrix_a)
    b = _validate_matrix("B", matrix_b)
    m, n = len(a), len(a[0])
    b_rows, p = len(b), len(b[0])
    if n != b_rows:
        raise StemError(
            f"Cannot multiply a {m}×{n} matrix by a {b_rows}×{p} matrix: "
            f"columns of A ({n}) must equal rows of B ({b_rows})."
        )

    c: list[list[float]] = []
    steps: list[StemStep] = [
        StemStep(
            1,
            "Check dimensions",
            f"A is {m}×{n}, B is {b_rows}×{p} → C = A × B is {m}×{p}",
            f"Columns of A ({n}) match rows of B ({b_rows}), so multiplication is valid.",
        ),
    ]
    step_num = 2
    for i in range(m):
        out_row: list[float] = []
        for j in range(p):
            terms = [a[i][k] * b[k][j] for k in range(n)]
            total = sum(terms)
            out_row.append(total)
            expr = " + ".join(f"({fmt_num(a[i][k])} × {fmt_num(b[k][j])})" for k in range(n))
            steps.append(StemStep(
                step_num,
                f"Entry C[{i + 1},{j + 1}]",
                f"{expr} = {fmt_num(total)}",
                f"Dot product of row {i + 1} of A and column {j + 1} of B.",
            ))
            step_num += 1
        c.append(out_row)

    fmt_row = lambda row: "[" + ", ".join(fmt_num(x) for x in row) + "]"
    ans = "[" + "; ".join(fmt_row(r) for r in c) + "]"
    spoken_rows = ". ".join(
        f"Row {i + 1}: {', '.join(fmt_num(x) for x in r)}"
        for i, r in enumerate(c)
    )
    spoken_summary = (
        f"Product of a {m} by {n} matrix and a {b_rows} by {p} matrix is a {m} by {p} matrix. {spoken_rows}."
    )
    return StemSolution(
        subject="mathematics",
        problem_type="matrix_multiply",
        answer=ans,
        unit=None,
        spoken_summary=spoken_summary,
        steps=steps,
        data={"matrix_c": c, "rows": m, "cols": p},
    )


def solve_conic_circle(h: float, k: float, r: float) -> StemSolution:
    """Coordinate Geometry: Circle (x - h)^2 + (y - k)^2 = r^2 with nonvisual cardinal points."""
    h_f = _as_finite_float(h, "h")
    k_f = _as_finite_float(k, "k")
    r_f = _as_finite_float(r, "r")
    if r_f <= 0 or r_f > 1e4:
        raise StemError("Radius r must be strictly positive (<= 10000).")
    eq_std = f"(x - {fmt_num(h_f)})² + (y - {fmt_num(k_f)})² = {fmt_num(r_f * r_f)}"
    area = math.pi * r_f * r_f
    circ = 2 * math.pi * r_f
    points = [
        {"label": "East (rightmost)", "x": round(h_f + r_f, 4), "y": round(k_f, 4)},
        {"label": "North (highest)", "x": round(h_f, 4), "y": round(k_f + r_f, 4)},
        {"label": "West (leftmost)", "x": round(h_f - r_f, 4), "y": round(k_f, 4)},
        {"label": "South (lowest)", "x": round(h_f, 4), "y": round(k_f - r_f, 4)},
    ]
    ans = f"{eq_std}; centre ({fmt_num(h_f)}, {fmt_num(k_f)}), radius {fmt_num(r_f)}"
    spoken = (
        f"Circle centred at ({fmt_num(h_f)}, {fmt_num(k_f)}) with radius {fmt_num(r_f)}. "
        f"Standard equation: x minus {fmt_num(h_f)} squared plus y minus {fmt_num(k_f)} squared equals {fmt_num(r_f * r_f)}. "
        f"Circumference is {fmt_num(circ)} units, area is {fmt_num(area)} square units. "
        f"Doubling the radius doubles the circumference and multiplies the area by 4."
    )
    steps = [
        StemStep(1, "Standard equation", eq_std, f"Centre (h, k) = ({fmt_num(h_f)}, {fmt_num(k_f)}), r = {fmt_num(r_f)}."),
        StemStep(2, "Boundary points", "; ".join(f"{pt['label']}: ({fmt_num(pt['x'])}, {fmt_num(pt['y'])})" for pt in points), "Four cardinal points for nonvisual spatial exploration."),
        StemStep(3, "Measurements", f"Circumference = {fmt_num(circ)}, Area = {fmt_num(area)}", "Computed using C = 2πr and A = πr²."),
    ]
    return StemSolution(
        subject="mathematics",
        problem_type="math_circle",
        answer=ans,
        unit="units",
        spoken_summary=spoken,
        steps=steps,
        data={"h": h_f, "k": k_f, "r": r_f, "area": round(area, 4), "circumference": round(circ, 4), "points": points},
    )


def solve_conic_parabola(a: float, orientation: str = "y2=4ax") -> StemSolution:
    """Coordinate Geometry: Standard parabola vertex, focus, directrix, latus rectum, and sample points."""
    a_f = _as_finite_float(a, "a")
    if abs(a_f) < 1e-12 or abs(a_f) > 1e4:
        raise StemError("Parabola parameter a must be non-zero (|a| <= 10000).")
    orient = orientation.strip().lower()
    if orient in ("y2=4ax", "horizontal"):
        opening = "right" if a_f > 0 else "left"
        focus = (a_f, 0.0)
        directrix = f"x = {fmt_num(-a_f)}"
        eq = f"y² = {fmt_num(4 * a_f)}x"
        points = [
            {"label": "Vertex", "x": 0.0, "y": 0.0},
            {"label": "Upper latus rectum", "x": round(a_f, 4), "y": round(abs(2 * a_f), 4)},
            {"label": "Lower latus rectum", "x": round(a_f, 4), "y": round(-abs(2 * a_f), 4)},
        ]
    elif orient in ("x2=4ay", "vertical"):
        opening = "upward" if a_f > 0 else "downward"
        focus = (0.0, a_f)
        directrix = f"y = {fmt_num(-a_f)}"
        eq = f"x² = {fmt_num(4 * a_f)}y"
        points = [
            {"label": "Vertex", "x": 0.0, "y": 0.0},
            {"label": "Right latus rectum", "x": round(abs(2 * a_f), 4), "y": round(a_f, 4)},
            {"label": "Left latus rectum", "x": round(-abs(2 * a_f), 4), "y": round(a_f, 4)},
        ]
    else:
        raise StemError("orientation must be 'y2=4ax' or 'x2=4ay'.")
    lr = abs(4 * a_f)
    ans = f"{eq}; focus ({fmt_num(focus[0])}, {fmt_num(focus[1])}), directrix {directrix}, latus rectum {fmt_num(lr)}"
    spoken = (
        f"Parabola {eq}, opening {opening}. Vertex is at the origin (0, 0). "
        f"Focus is at ({fmt_num(focus[0])}, {fmt_num(focus[1])}), directrix is the line {directrix}, "
        f"and the latus rectum has length {fmt_num(lr)} units."
    )
    return StemSolution(
        subject="mathematics",
        problem_type="math_parabola",
        answer=ans,
        unit="units",
        spoken_summary=spoken,
        steps=[
            StemStep(1, "Standard equation", eq, f"Opens {opening} with parameter a = {fmt_num(a_f)}."),
            StemStep(2, "Key features", f"Vertex (0, 0), Focus ({fmt_num(focus[0])}, {fmt_num(focus[1])}), Directrix {directrix}", f"Length of latus rectum = |4a| = {fmt_num(lr)}."),
            StemStep(3, "Sample points", "; ".join(f"{p['label']}: ({fmt_num(p['x'])}, {fmt_num(p['y'])})" for p in points), "Points on the parabola for nonvisual exploration."),
        ],
        data={"equation": eq, "opening": opening, "focus": list(focus), "directrix": directrix, "latus_rectum": lr, "points": points},
    )


def solve_vector_ops(v1: list[float], v2: list[float]) -> StemSolution:
    """Vectors & 3D Geometry: magnitudes, sum, dot product, cross product, and angle."""
    if not isinstance(v1, list) or not isinstance(v2, list) or len(v1) != len(v2) or len(v1) not in (2, 3):
        raise StemError("Provide two vectors of equal length (2D or 3D).")
    a = [_as_finite_float(x, "v1[]") for x in v1]
    b = [_as_finite_float(x, "v2[]") for x in v2]
    dim = len(a)
    mag_a = math.sqrt(sum(x * x for x in a))
    mag_b = math.sqrt(sum(x * x for x in b))
    v_sum = [a[i] + b[i] for i in range(dim)]
    dot = sum(a[i] * b[i] for i in range(dim))
    if dim == 3:
        cross = [
            a[1] * b[2] - a[2] * b[1],
            a[2] * b[0] - a[0] * b[2],
            a[0] * b[1] - a[1] * b[0],
        ]
    else:
        cross = [0.0, 0.0, a[0] * b[1] - a[1] * b[0]]
    angle_deg: float | None = None
    if mag_a > 1e-12 and mag_b > 1e-12:
        cos_theta = max(-1.0, min(1.0, dot / (mag_a * mag_b)))
        angle_deg = math.degrees(math.acos(cos_theta))
    ortho = abs(dot) < 1e-9 and mag_a > 1e-12 and mag_b > 1e-12
    fmt_v = lambda vec: "(" + ", ".join(fmt_num(x) for x in vec) + ")"
    ans = f"A·B = {fmt_num(dot)}, A×B = {fmt_v(cross)}" + (f", θ = {fmt_num(angle_deg)}°" if angle_deg is not None else "")
    spoken = (
        f"Magnitude of A is {fmt_num(mag_a)}, magnitude of B is {fmt_num(mag_b)}. "
        f"Dot product is {fmt_num(dot)}. "
        f"Cross product is {fmt_v(cross)}. "
        + (f"Angle between them is {fmt_num(angle_deg)} degrees." if angle_deg is not None else "Angle undefined for zero vector.")
        + (" The vectors are perpendicular." if ortho else "")
    )
    return StemSolution(
        subject="mathematics",
        problem_type="math_vectors",
        answer=ans,
        unit="degrees" if angle_deg is not None else None,
        spoken_summary=spoken,
        steps=[
            StemStep(1, "Magnitudes", f"|A| = {fmt_num(mag_a)}, |B| = {fmt_num(mag_b)}", "Euclidean norm √(Σ component²)."),
            StemStep(2, "Sum & dot product", f"A + B = {fmt_v(v_sum)}, A·B = {fmt_num(dot)}", "Orthogonal when A·B = 0." if ortho else "Scalar projection product."),
            StemStep(3, "Cross product & angle", f"A×B = {fmt_v(cross)}" + (f", θ = {fmt_num(angle_deg)}°" if angle_deg is not None else ""), "θ = arccos((A·B)/(|A||B|))."),
        ],
        data={"mag_a": round(mag_a, 4), "mag_b": round(mag_b, 4), "sum": v_sum, "dot": round(dot, 4), "cross": cross, "angle_deg": round(angle_deg, 4) if angle_deg is not None else None, "orthogonal": ortho},
    )


def solve_conic_ellipse(h: float, k: float, a: float, b: float, orientation: str = "horizontal") -> StemSolution:
    """Coordinate Geometry: Translated ellipse centre, vertices, co-vertices, foci, and eccentricity."""
    h_f = _as_finite_float(h, "h")
    k_f = _as_finite_float(k, "k")
    a_f = _as_finite_float(a, "a")
    b_f = _as_finite_float(b, "b")
    if a_f <= 0 or b_f <= 0 or a_f > 1e4 or b_f > 1e4:
        raise StemError("Semi-axes a and b must be strictly positive (<= 10000).")
    semi_major, semi_minor = max(a_f, b_f), min(a_f, b_f)
    c_f = math.sqrt(max(0.0, semi_major * semi_major - semi_minor * semi_minor))
    ecc = c_f / semi_major
    lr = (2 * semi_minor * semi_minor) / semi_major
    orient = orientation.strip().lower()
    if orient == "horizontal":
        eq = f"(x - {fmt_num(h_f)})²/{fmt_num(semi_major**2)} + (y - {fmt_num(k_f)})²/{fmt_num(semi_minor**2)} = 1"
        vertices = [[round(h_f - semi_major, 4), round(k_f, 4)], [round(h_f + semi_major, 4), round(k_f, 4)]]
        co_vertices = [[round(h_f, 4), round(k_f - semi_minor, 4)], [round(h_f, 4), round(k_f + semi_minor, 4)]]
        foci = [[round(h_f - c_f, 4), round(k_f, 4)], [round(h_f + c_f, 4), round(k_f, 4)]]
    elif orient == "vertical":
        eq = f"(x - {fmt_num(h_f)})²/{fmt_num(semi_minor**2)} + (y - {fmt_num(k_f)})²/{fmt_num(semi_major**2)} = 1"
        vertices = [[round(h_f, 4), round(k_f - semi_major, 4)], [round(h_f, 4), round(k_f + semi_major, 4)]]
        co_vertices = [[round(h_f - semi_minor, 4), round(k_f, 4)], [round(h_f + semi_minor, 4), round(k_f, 4)]]
        foci = [[round(h_f, 4), round(k_f - c_f, 4)], [round(h_f, 4), round(k_f + c_f, 4)]]
    else:
        raise StemError("orientation must be 'horizontal' or 'vertical'.")
    points = [
        {"label": "Centre", "x": round(h_f, 4), "y": round(k_f, 4)},
        {"label": "Vertex 1", "x": vertices[0][0], "y": vertices[0][1]},
        {"label": "Vertex 2", "x": vertices[1][0], "y": vertices[1][1]},
        {"label": "Focus 1", "x": foci[0][0], "y": foci[0][1]},
        {"label": "Focus 2", "x": foci[1][0], "y": foci[1][1]},
    ]
    ans = f"{eq}; e = {fmt_num(ecc)}, foci ({fmt_num(foci[0][0])}, {fmt_num(foci[0][1])}) & ({fmt_num(foci[1][0])}, {fmt_num(foci[1][1])})"
    spoken = (
        f"{orient.title()} ellipse centred at ({fmt_num(h_f)}, {fmt_num(k_f)}) with semi-major axis {fmt_num(semi_major)}, "
        f"semi-minor axis {fmt_num(semi_minor)}, and eccentricity {fmt_num(ecc)}. "
        f"Foci are at ({fmt_num(foci[0][0])}, {fmt_num(foci[0][1])}) and ({fmt_num(foci[1][0])}, {fmt_num(foci[1][1])})."
    )
    return StemSolution(
        subject="mathematics",
        problem_type="math_ellipse",
        answer=ans,
        unit="units",
        spoken_summary=spoken,
        steps=[
            StemStep(1, "Standard equation", eq, f"Semi-major a = {fmt_num(semi_major)}, semi-minor b = {fmt_num(semi_minor)}."),
            StemStep(2, "Foci & eccentricity", f"c = √(a² - b²) = {fmt_num(c_f)}; e = c/a = {fmt_num(ecc)}", "For an ellipse, 0 ≤ e < 1."),
            StemStep(3, "Latus rectum & vertices", f"LR = 2b²/a = {fmt_num(lr)}", f"Vertices: {vertices}; Co-vertices: {co_vertices}."),
        ],
        data={"equation": eq, "orientation": orient, "centre": [h_f, k_f], "semi_major": semi_major, "semi_minor": semi_minor, "c": round(c_f, 4), "eccentricity": round(ecc, 4), "latus_rectum": round(lr, 4), "vertices": vertices, "co_vertices": co_vertices, "foci": foci, "points": points, "assumptions": ["Standard Euclidean Cartesian axes"]},
    )


def solve_conic_hyperbola(h: float, k: float, a: float, b: float, orientation: str = "horizontal") -> StemSolution:
    """Coordinate Geometry: Translated hyperbola vertices, foci, eccentricity, and asymptotes."""
    h_f = _as_finite_float(h, "h")
    k_f = _as_finite_float(k, "k")
    a_f = _as_finite_float(a, "a")
    b_f = _as_finite_float(b, "b")
    if a_f <= 0 or b_f <= 0 or a_f > 1e4 or b_f > 1e4:
        raise StemError("Parameters a and b must be strictly positive (<= 10000).")
    c_f = math.sqrt(a_f * a_f + b_f * b_f)
    ecc = c_f / a_f
    lr = (2 * b_f * b_f) / a_f
    orient = orientation.strip().lower()
    if orient == "horizontal":
        eq = f"(x - {fmt_num(h_f)})²/{fmt_num(a_f**2)} - (y - {fmt_num(k_f)})²/{fmt_num(b_f**2)} = 1"
        vertices = [[round(h_f - a_f, 4), round(k_f, 4)], [round(h_f + a_f, 4), round(k_f, 4)]]
        foci = [[round(h_f - c_f, 4), round(k_f, 4)], [round(h_f + c_f, 4), round(k_f, 4)]]
        slope = b_f / a_f
    elif orient == "vertical":
        eq = f"(y - {fmt_num(k_f)})²/{fmt_num(a_f**2)} - (x - {fmt_num(h_f)})²/{fmt_num(b_f**2)} = 1"
        vertices = [[round(h_f, 4), round(k_f - a_f, 4)], [round(h_f, 4), round(k_f + a_f, 4)]]
        foci = [[round(h_f, 4), round(k_f - c_f, 4)], [round(h_f, 4), round(k_f + c_f, 4)]]
        slope = a_f / b_f
    else:
        raise StemError("orientation must be 'horizontal' or 'vertical'.")
    asym = f"y - {fmt_num(k_f)} = ±{fmt_num(slope)}(x - {fmt_num(h_f)})"
    points = [
        {"label": "Centre", "x": round(h_f, 4), "y": round(k_f, 4)},
        {"label": "Vertex 1", "x": vertices[0][0], "y": vertices[0][1]},
        {"label": "Vertex 2", "x": vertices[1][0], "y": vertices[1][1]},
        {"label": "Focus 1", "x": foci[0][0], "y": foci[0][1]},
        {"label": "Focus 2", "x": foci[1][0], "y": foci[1][1]},
    ]
    ans = f"{eq}; e = {fmt_num(ecc)}, asymptotes {asym}"
    spoken = (
        f"{orient.title()} hyperbola centred at ({fmt_num(h_f)}, {fmt_num(k_f)}) with eccentricity {fmt_num(ecc)}. "
        f"Vertices are at ({fmt_num(vertices[0][0])}, {fmt_num(vertices[0][1])}) and ({fmt_num(vertices[1][0])}, {fmt_num(vertices[1][1])}). "
        f"Asymptotes have slope plus or minus {fmt_num(slope)} passing through the centre."
    )
    return StemSolution(
        subject="mathematics",
        problem_type="math_hyperbola",
        answer=ans,
        unit="units",
        spoken_summary=spoken,
        steps=[
            StemStep(1, "Standard equation", eq, f"Transverse semi-axis a = {fmt_num(a_f)}, conjugate semi-axis b = {fmt_num(b_f)}."),
            StemStep(2, "Foci & eccentricity", f"c = √(a² + b²) = {fmt_num(c_f)}; e = c/a = {fmt_num(ecc)}", "For a hyperbola, e > 1."),
            StemStep(3, "Asymptotes", asym, f"Latus rectum = 2b²/a = {fmt_num(lr)}."),
        ],
        data={"equation": eq, "orientation": orient, "centre": [h_f, k_f], "a": a_f, "b": b_f, "c": round(c_f, 4), "eccentricity": round(ecc, 4), "asymptotes": asym, "latus_rectum": round(lr, 4), "vertices": vertices, "foci": foci, "points": points, "assumptions": ["Standard Euclidean Cartesian axes"]},
    )


def solve_polynomial_integral(coefficients: list[float], lower: float | None = None, upper: float | None = None) -> StemSolution:
    """Calculus: Exact indefinite (+C) and definite integral of a polynomial [c0, c1, c2, ...]."""
    if not isinstance(coefficients, list) or not coefficients or len(coefficients) > 12:
        raise StemError("Provide 1 to 12 polynomial coefficients [c0, c1, c2, ...].")
    cs = [_as_finite_float(c, "coefficients[]") for c in coefficients]
    anti = [0.0] + [cs[p] / (p + 1) for p in range(len(cs))]

    def _fmt_poly(p_cs: list[float]) -> str:
        terms: list[str] = []
        for p in range(len(p_cs) - 1, -1, -1):
            coef = p_cs[p]
            if abs(coef) < 1e-12:
                continue
            if p == 0:
                terms.append(fmt_num(coef))
            elif p == 1:
                terms.append(f"{fmt_num(coef)}x")
            else:
                terms.append(f"{fmt_num(coef)}x^{p}")
        return " + ".join(terms).replace("+ -", "- ") or "0"

    indef = f"{_fmt_poly(anti)} + C"
    steps = [
        StemStep(1, "Integrand", f"f(x) = {_fmt_poly(cs)}", "Ascending powers of x."),
        StemStep(2, "Power rule", f"F(x) = {indef}", "∫ x^n dx = x^(n+1) / (n+1) + C."),
    ]
    data: dict[str, Any] = {"antiderivative_coefficients": anti, "indefinite": indef, "assumptions": ["Exact polynomial integration; C is constant of integration"]}
    if lower is not None and upper is not None:
        lo = _as_finite_float(lower, "lower")
        hi = _as_finite_float(upper, "upper")
        val_hi = sum(anti[p] * (hi ** p) for p in range(len(anti)))
        val_lo = sum(anti[p] * (lo ** p) for p in range(len(anti)))
        definite = val_hi - val_lo
        steps.append(StemStep(3, "Fundamental theorem", f"F({fmt_num(hi)}) - F({fmt_num(lo)}) = {fmt_num(val_hi)} - {fmt_num(val_lo)} = {fmt_num(definite)}", "Signed definite integral over [lower, upper]."))
        data["lower"] = lo
        data["upper"] = hi
        data["definite_value"] = round(definite, 6)
        ans = f"∫ f(x) dx = {indef}; definite [{fmt_num(lo)}, {fmt_num(hi)}] = {fmt_num(definite)}"
        spoken = f"Indefinite integral is {_fmt_poly(anti)} plus C. Definite integral from {fmt_num(lo)} to {fmt_num(hi)} equals {fmt_num(definite)}."
    else:
        ans = f"∫ f(x) dx = {indef}"
        spoken = f"The indefinite integral of {_fmt_poly(cs)} is {_fmt_poly(anti)} plus constant C."
    return StemSolution(subject="mathematics", problem_type="math_integral", answer=ans, unit=None, spoken_summary=spoken, steps=steps, data=data)


def solve_plane_distance(point: list[float], normal: list[float], d: float) -> StemSolution:
    """3D Geometry: Perpendicular distance from point (x0,y0,z0) to plane Ax + By + Cz + d = 0."""
    if not isinstance(point, list) or not isinstance(normal, list) or len(point) != 3 or len(normal) != 3:
        raise StemError("point and normal must each be 3D vectors [x, y, z].")
    px, py, pz = [_as_finite_float(x, "point[]") for x in point]
    nx, ny, nz = [_as_finite_float(x, "normal[]") for x in normal]
    d_f = _as_finite_float(d, "d")
    norm_mag = math.sqrt(nx * nx + ny * ny + nz * nz)
    if norm_mag < 1e-12:
        raise StemError("Normal vector cannot be the zero vector.")
    num = abs(nx * px + ny * py + nz * pz + d_f)
    dist = num / norm_mag
    on_plane = dist < 1e-9
    plane_eq = f"{fmt_num(nx)}x + {fmt_num(ny)}y + {fmt_num(nz)}z + {fmt_num(d_f)} = 0".replace("+ -", "- ")
    ans = f"distance = {fmt_num(dist)} units" + (" (point lies on the plane)" if on_plane else "")
    spoken = (
        f"Distance from point ({fmt_num(px)}, {fmt_num(py)}, {fmt_num(pz)}) to plane {plane_eq} is {fmt_num(dist)} units."
        + (" The point lies on the plane." if on_plane else "")
    )
    return StemSolution(
        subject="mathematics",
        problem_type="math_plane_distance",
        answer=ans,
        unit="units",
        spoken_summary=spoken,
        steps=[
            StemStep(1, "Plane & normal", f"{plane_eq}; |n| = {fmt_num(norm_mag)}", "Normal vector gives perpendicular direction to the plane."),
            StemStep(2, "Distance formula", f"D = |{fmt_num(nx)}({fmt_num(px)}) + {fmt_num(ny)}({fmt_num(py)}) + {fmt_num(nz)}({fmt_num(pz)}) + {fmt_num(d_f)}| / {fmt_num(norm_mag)} = {fmt_num(dist)}", "Perpendicular distance formula in 3D Cartesian geometry."),
        ],
        data={"plane": plane_eq, "distance": round(dist, 6), "normal_magnitude": round(norm_mag, 6), "on_plane": on_plane, "assumptions": ["3D Euclidean Cartesian geometry"]},
    )


_SAFE_UNARY_FUNCS: dict[str, Any] = {
    "sin": math.sin,
    "cos": math.cos,
    "tan": math.tan,
    "exp": math.exp,
    "log": math.log,
    "sqrt": math.sqrt,
    "abs": abs,
}


def _safe_eval_expr(expression: str, x_val: float) -> float:
    """Safely evaluate a single-variable real expression f(x) via AST whitelist (zero eval)."""
    cleaned = (expression or "").strip().replace("^", "**")
    if not cleaned or len(cleaned) > 160:
        raise StemError("Provide a non-empty expression of at most 160 characters.")
    try:
        tree = ast.parse(cleaned, mode="eval")
    except SyntaxError as exc:
        raise StemError(f"Unsupported or invalid mathematical syntax: '{expression}'.") from exc

    def _eval(node: ast.AST) -> float:
        if isinstance(node, ast.Expression):
            return _eval(node.body)
        if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)) and not isinstance(node.value, bool):
            return float(node.value)
        if isinstance(node, ast.Name):
            if node.id == "x":
                return x_val
            if node.id == "pi":
                return math.pi
            if node.id == "e":
                return math.e
            raise StemError(f"Unsupported variable or identifier '{node.id}'. Only variable 'x', 'pi', and 'e' are supported.")
        if isinstance(node, ast.UnaryOp):
            operand = _eval(node.operand)
            if isinstance(node.op, ast.UAdd):
                return +operand
            if isinstance(node.op, ast.USub):
                return -operand
            raise StemError("Unsupported unary operator.")
        if isinstance(node, ast.BinOp):
            left = _eval(node.left)
            right = _eval(node.right)
            if isinstance(node.op, ast.Add):
                return left + right
            if isinstance(node.op, ast.Sub):
                return left - right
            if isinstance(node.op, ast.Mult):
                return left * right
            if isinstance(node.op, ast.Div):
                if abs(right) < 1e-30:
                    raise ZeroDivisionError("division by zero")
                return left / right
            if isinstance(node.op, ast.Pow):
                if abs(right) > 100:
                    raise StemError("Exponent magnitude exceeds safe limit (100).")
                res = left ** right
                if isinstance(res, complex):
                    raise ValueError("complex result")
                return float(res)
            raise StemError("Unsupported binary operator.")
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and len(node.args) == 1 and not node.keywords:
            fn = _SAFE_UNARY_FUNCS.get(node.func.id)
            if fn is None:
                raise StemError(f"Unsupported function '{node.func.id}'. Allowed: {', '.join(sorted(_SAFE_UNARY_FUNCS))}.")
            return float(fn(_eval(node.args[0])))
        raise StemError("Unsupported expression construct.")

    val = _eval(tree)
    if not math.isfinite(val):
        raise ValueError("non-finite result")
    return val


def _symbolic_limit_match(expression: str, x0: float) -> tuple[float, str] | None:
    """Exact textbook symbolic limits for classic indeterminate 0/0 forms."""
    norm = re.sub(r"\s+", "", expression.lower().replace("^", "**"))
    if abs(x0) < 1e-12:
        if norm in ("sin(x)/x", "(sin(x))/x"):
            return 1.0, "Standard trigonometric limit: lim_{x->0} sin(x)/x = 1."
        if norm in ("tan(x)/x", "(tan(x))/x"):
            return 1.0, "Standard trigonometric limit: lim_{x->0} tan(x)/x = 1."
        if norm in ("(1-cos(x))/x", "(cos(x)-1)/x"):
            return 0.0, "Standard trigonometric limit: lim_{x->0} (1 - cos(x))/x = 0."
        if norm in ("(exp(x)-1)/x", "(e**x-1)/x"):
            return 1.0, "Standard exponential limit: lim_{x->0} (e^x - 1)/x = 1."
        if norm in ("log(1+x)/x", "log(x+1)/x"):
            return 1.0, "Standard logarithmic limit: lim_{x->0} ln(1 + x)/x = 1."
    return None


def _one_sided_limit(expression: str, x0: float, sign: int) -> tuple[str, float | None, list[dict[str, float]]]:
    """Estimate LHL (sign=-1) or RHL (sign=+1) deterministically using non-commensurate approach steps."""
    hs = [1e-2, 7.3e-3, 1e-3, 6.1e-4, 1e-4, 3.7e-5, 1e-5, 1.9e-6, 1e-6]
    samples: list[dict[str, float]] = []
    vals: list[float] = []
    for h in hs:
        xv = x0 + sign * h
        try:
            yv = _safe_eval_expr(expression, xv)
            vals.append(yv)
            samples.append({"x": round(xv, 8), "fx": round(yv, 6)})
        except StemError:
            raise
        except (ZeroDivisionError, OverflowError, ValueError):
            return "undefined_or_infinite", None, samples
    if len(vals) < 4:
        return "undefined", None, samples
    if abs(vals[-1]) >= 1e5 and abs(vals[-1]) > abs(vals[-3]) * 5.0 and all(
        (vals[-1] > 0 and v > 0) or (vals[-1] < 0 and v < 0) for v in vals[-4:]
    ):
        return ("plus_infinity" if vals[-1] > 0 else "minus_infinity"), None, samples
    tail = vals[-4:]
    ref = tail[-1]
    spread = max(abs(v - ref) for v in tail)
    if spread <= 1e-3 * max(1.0, abs(ref)):
        return "finite", round(ref, 6), samples
    return "inconclusive_oscillating", None, samples


def solve_limit(expression: str, x0: float, side: str = "both") -> StemSolution:
    """Calculus: Left-hand limit, right-hand limit, and standard symbolic limits."""
    x0_f = _as_finite_float(x0, "x0")
    side_norm = (side or "both").strip().lower()
    if side_norm not in ("left", "right", "both"):
        raise StemError("side must be 'left', 'right', or 'both'.")
    sym = _symbolic_limit_match(expression, x0_f)
    l_status, l_val, l_samples = _one_sided_limit(expression, x0_f, -1)
    r_status, r_val, r_samples = _one_sided_limit(expression, x0_f, +1)

    if sym is not None:
        exact_val, rule = sym
        l_status, l_val = "finite", exact_val
        r_status, r_val = "finite", exact_val
        method = "symbolic"
        est_tag = ""
    else:
        rule = "Numerical estimate via non-commensurate one-sided approach sequences x0 ± h (h = 10^-2 ... 10^-6); not a formal symbolic proof."
        method = "numerical_one_sided"
        est_tag = " (numerical estimate)"

    exists = (l_status == "finite" and r_status == "finite" and l_val is not None and r_val is not None and abs(l_val - r_val) <= 1e-3 * max(1.0, abs(l_val)))
    limit_val = round((l_val + r_val) / 2.0, 6) if (exists and l_val is not None and r_val is not None) else None
    inconclusive = ("inconclusive" in l_status) or ("inconclusive" in r_status)
    status_label = "exists" if exists else ("inconclusive" if inconclusive else "does_not_exist")

    if side_norm == "left":
        ans = f"LHL = {fmt_num(l_val)}{est_tag}" if l_status == "finite" and l_val is not None else f"LHL: {l_status.replace('_', ' ')}"
        spoken = f"Left-hand limit of {expression} as x approaches {fmt_num(x0_f)} from the left is {ans}."
    elif side_norm == "right":
        ans = f"RHL = {fmt_num(r_val)}{est_tag}" if r_status == "finite" and r_val is not None else f"RHL: {r_status.replace('_', ' ')}"
        spoken = f"Right-hand limit of {expression} as x approaches {fmt_num(x0_f)} from the right is {ans}."
    elif exists and limit_val is not None:
        ans = f"limit = {fmt_num(limit_val)}{est_tag} (LHL = {fmt_num(l_val)}, RHL = {fmt_num(r_val)})"
        spoken = f"As x approaches {fmt_num(x0_f)}, both left-hand and right-hand limits of {expression} converge to {fmt_num(limit_val)}{est_tag}. The two-sided limit exists."
    elif inconclusive:
        l_txt = fmt_num(l_val) if l_val is not None else l_status.replace("_", " ")
        r_txt = fmt_num(r_val) if r_val is not None else r_status.replace("_", " ")
        ans = f"Inconclusive (LHL = {l_txt}, RHL = {r_txt})"
        spoken = f"The limit of {expression} at x equals {fmt_num(x0_f)} is inconclusive from numerical sampling (possibly oscillating or slowly converging). Left-hand: {l_txt}. Right-hand: {r_txt}."
    else:
        l_txt = fmt_num(l_val) if l_val is not None else l_status.replace("_", " ")
        r_txt = fmt_num(r_val) if r_val is not None else r_status.replace("_", " ")
        ans = f"Limit does not exist (LHL = {l_txt}, RHL = {r_txt})"
        spoken = f"The two-sided limit of {expression} at x equals {fmt_num(x0_f)} does not exist. Left-hand behaviour: {l_txt}. Right-hand behaviour: {r_txt}."

    return StemSolution(
        subject="mathematics",
        problem_type="math_limit",
        answer=ans,
        unit=None,
        spoken_summary=spoken,
        steps=[
            StemStep(1, "Left-hand limit (LHL)", f"x → {fmt_num(x0_f)}⁻: {l_val if l_val is not None else l_status}", f"Approached using {len(l_samples)} non-commensurate points."),
            StemStep(2, "Right-hand limit (RHL)", f"x → {fmt_num(x0_f)}⁺: {r_val if r_val is not None else r_status}", f"Approached using {len(r_samples)} non-commensurate points."),
            StemStep(3, "Existence check", ans, rule),
        ],
        data={
            "expression": expression,
            "x0": x0_f,
            "side": side_norm,
            "method": method,
            "status": status_label,
            "lhl_status": l_status,
            "lhl": l_val,
            "rhl_status": r_status,
            "rhl": r_val,
            "exists": exists,
            "limit": limit_val,
            "points": (l_samples[-2:] + r_samples[-2:]),
            "assumptions": [rule, "Symbolic shortcuts cover classic NCERT 0/0 limits; general functions use one-sided numerical convergence checks."],
        },
    )


def solve_continuity(expression: str, x0: float) -> StemSolution:
    """Calculus: Check continuity at x0 and classify removable, jump, or infinite discontinuity."""
    x0_f = _as_finite_float(x0, "x0")
    lim_sol = solve_limit(expression, x0_f, side="both")
    ld = lim_sol.data
    defined = True
    fx0: float | None = None
    try:
        fx0 = round(_safe_eval_expr(expression, x0_f), 6)
    except StemError:
        raise
    except (ZeroDivisionError, OverflowError, ValueError):
        defined = False

    if ld["exists"] and defined and fx0 is not None and ld["limit"] is not None and abs(fx0 - ld["limit"]) <= 1e-2 * max(1.0, abs(fx0)):
        classification = "continuous"
        summary = f"f(x) = {expression} is continuous at x = {fmt_num(x0_f)} because f(x0) = {fmt_num(fx0)} matches LHL and RHL."
    elif ld["exists"] and (not defined or (fx0 is not None and ld["limit"] is not None and abs(fx0 - ld["limit"]) > 1e-2 * max(1.0, abs(fx0)))):
        classification = "removable_discontinuity"
        summary = f"Removable discontinuity at x = {fmt_num(x0_f)}: the two-sided limit exists ({fmt_num(ld['limit'])}), but f(x0) is {'undefined' if not defined else fmt_num(fx0)}."
    elif ld["lhl_status"] == "finite" and ld["rhl_status"] == "finite":
        classification = "jump_discontinuity"
        summary = f"Jump discontinuity at x = {fmt_num(x0_f)}: LHL ({fmt_num(ld['lhl'])}) differs from RHL ({fmt_num(ld['rhl'])})."
    elif "infinity" in str(ld["lhl_status"]) or "infinity" in str(ld["rhl_status"]):
        classification = "infinite_discontinuity"
        summary = f"Infinite discontinuity at x = {fmt_num(x0_f)}: the function diverges near x0."
    else:
        classification = "discontinuous_indeterminate"
        summary = f"Function is discontinuous or indeterminate at x = {fmt_num(x0_f)}."

    return StemSolution(
        subject="mathematics",
        problem_type="math_continuity",
        answer=f"{classification.replace('_', ' ')} at x = {fmt_num(x0_f)}",
        unit=None,
        spoken_summary=summary,
        steps=[
            StemStep(1, "Function value f(x0)", f"f({fmt_num(x0_f)}) = {fmt_num(fx0)}" if defined and fx0 is not None else f"f({fmt_num(x0_f)}) is undefined", "Condition 1 for continuity."),
            StemStep(2, "Two-sided limit", lim_sol.answer, "Condition 2 for continuity: LHL must equal RHL."),
            StemStep(3, "Classification", classification.replace("_", " "), summary),
        ],
        data={
            "expression": expression,
            "x0": x0_f,
            "defined": defined,
            "fx0": fx0,
            "lhl": ld["lhl"],
            "rhl": ld["rhl"],
            "limit": ld["limit"],
            "classification": classification,
            "assumptions": ["Continuity evaluated at a single point x0 using real-valued AST evaluation."],
        },
    )


def solve_3d_plane_equation(point: list[float], normal: list[float], second_normal: list[float] | None = None) -> StemSolution:
    """3D Geometry: Cartesian & vector equation of a plane, plus optional angle between two planes."""
    if not isinstance(point, list) or not isinstance(normal, list) or len(point) != 3 or len(normal) != 3:
        raise StemError("point and normal must each be 3D vectors [x, y, z].")
    px, py, pz = [_as_finite_float(x, "point[]") for x in point]
    nx, ny, nz = [_as_finite_float(x, "normal[]") for x in normal]
    n_mag = math.sqrt(nx * nx + ny * ny + nz * nz)
    if n_mag < 1e-12:
        raise StemError("Normal vector cannot be the zero vector.")
    d_val = -(nx * px + ny * py + nz * pz)
    rhs = -d_val
    cart_eq = f"{fmt_num(nx)}x + {fmt_num(ny)}y + {fmt_num(nz)}z + {fmt_num(d_val)} = 0".replace("+ -", "- ")
    vec_eq = f"r · ({fmt_num(nx)}i + {fmt_num(ny)}j + {fmt_num(nz)}k) = {fmt_num(rhs)}"
    steps = [
        StemStep(1, "Normal & point", f"n = ({fmt_num(nx)}, {fmt_num(ny)}, {fmt_num(nz)}), p0 = ({fmt_num(px)}, {fmt_num(py)}, {fmt_num(pz)})", f"|n| = {fmt_num(n_mag)}."),
        StemStep(2, "Compute constant d", f"d = -(n · p0) = {fmt_num(d_val)}", f"Cartesian form: {cart_eq}."),
    ]
    data: dict[str, Any] = {
        "cartesian_equation": cart_eq,
        "vector_equation": vec_eq,
        "d": round(d_val, 6),
        "normal_magnitude": round(n_mag, 6),
        "assumptions": ["3D Euclidean Cartesian geometry"],
    }
    ans = f"{cart_eq}"
    spoken = f"Plane equation through ({fmt_num(px)}, {fmt_num(py)}, {fmt_num(pz)}) with normal ({fmt_num(nx)}, {fmt_num(ny)}, {fmt_num(nz)}) is {cart_eq}."

    if second_normal is not None:
        if not isinstance(second_normal, list) or len(second_normal) != 3:
            raise StemError("second_normal must be a 3D vector [A2, B2, C2].")
        n2x, n2y, n2z = [_as_finite_float(x, "second_normal[]") for x in second_normal]
        n2_mag = math.sqrt(n2x * n2x + n2y * n2y + n2z * n2z)
        if n2_mag < 1e-12:
            raise StemError("second_normal cannot be the zero vector.")
        dot = abs(nx * n2x + ny * n2y + nz * n2z)
        cos_phi = max(-1.0, min(1.0, dot / (n_mag * n2_mag)))
        angle_deg = math.degrees(math.acos(cos_phi))
        rel = "parallel" if angle_deg < 1e-6 else ("perpendicular" if abs(angle_deg - 90.0) < 1e-6 else "intersecting obliquely")
        steps.append(StemStep(3, "Angle between planes", f"φ = arccos(|n1·n2| / (|n1||n2|)) = {fmt_num(angle_deg)}°", f"Planes are {rel}."))
        data["angle_between_planes_deg"] = round(angle_deg, 4)
        data["plane_relationship"] = rel
        ans = f"{cart_eq}; angle with second plane = {fmt_num(angle_deg)}° ({rel})"
        spoken += f" Angle with the second plane is {fmt_num(angle_deg)} degrees ({rel})."

    return StemSolution(subject="mathematics", problem_type="math_3d_plane", answer=ans, unit="degrees" if second_normal is not None else None, spoken_summary=spoken, steps=steps, data=data)


def solve_3d_line_plane(line_point: list[float], line_dir: list[float], normal: list[float], d: float) -> StemSolution:
    """3D Geometry: Line equation, angle between line and plane, and intersection/parallel relationship."""
    for arr, label in ((line_point, "line_point"), (line_dir, "line_dir"), (normal, "normal")):
        if not isinstance(arr, list) or len(arr) != 3:
            raise StemError(f"{label} must be a 3D vector [x, y, z].")
    p0 = [_as_finite_float(x, "line_point[]") for x in line_point]
    v = [_as_finite_float(x, "line_dir[]") for x in line_dir]
    n = [_as_finite_float(x, "normal[]") for x in normal]
    d_f = _as_finite_float(d, "d")
    v_mag = math.sqrt(sum(c * c for c in v))
    n_mag = math.sqrt(sum(c * c for c in n))
    if v_mag < 1e-12:
        raise StemError("line_dir cannot be the zero vector.")
    if n_mag < 1e-12:
        raise StemError("normal cannot be the zero vector.")

    nv = sum(n[i] * v[i] for i in range(3))
    np0_d = sum(n[i] * p0[i] for i in range(3)) + d_f
    sin_theta = max(0.0, min(1.0, abs(nv) / (n_mag * v_mag)))
    angle_deg = math.degrees(math.asin(sin_theta))
    line_eq = f"r = ({fmt_num(p0[0])}, {fmt_num(p0[1])}, {fmt_num(p0[2])}) + t({fmt_num(v[0])}, {fmt_num(v[1])}, {fmt_num(v[2])})"
    intersection: list[float] | None = None
    distance: float | None = None

    if abs(nv) > 1e-12:
        t_hit = -np0_d / nv
        intersection = [round(p0[i] + t_hit * v[i], 4) for i in range(3)]
        relationship = "intersects_at_point"
        rel_txt = f"intersects at ({fmt_num(intersection[0])}, {fmt_num(intersection[1])}, {fmt_num(intersection[2])})"
    elif abs(np0_d) <= 1e-9:
        relationship = "lies_in_plane"
        distance = 0.0
        rel_txt = "lies completely inside the plane"
    else:
        relationship = "parallel_to_plane"
        distance = abs(np0_d) / n_mag
        rel_txt = f"parallel to the plane (distance = {fmt_num(distance)} units)"

    ans = f"angle = {fmt_num(angle_deg)}°, {rel_txt}"
    spoken = f"Line {line_eq} makes an angle of {fmt_num(angle_deg)} degrees with the plane and {rel_txt}."
    return StemSolution(
        subject="mathematics",
        problem_type="math_3d_line_plane",
        answer=ans,
        unit="degrees, units",
        spoken_summary=spoken,
        steps=[
            StemStep(1, "Line equation", line_eq, f"|v| = {fmt_num(v_mag)}, |n| = {fmt_num(n_mag)}."),
            StemStep(2, "Angle between line & plane", f"θ = arcsin(|n·v| / (|n||v|)) = {fmt_num(angle_deg)}°", "Angle between a line and plane uses sine, not cosine."),
            StemStep(3, "Intersection & relationship", rel_txt, "Solved from n·(p0 + tv) + d = 0."),
        ],
        data={
            "line_equation": line_eq,
            "angle_deg": round(angle_deg, 4),
            "relationship": relationship,
            "intersection": intersection,
            "distance": round(distance, 4) if distance is not None else None,
            "assumptions": ["3D Euclidean Cartesian geometry"],
        },
    )


# ---------------------------------------------------------------------------
# Physics Intelligence
# ---------------------------------------------------------------------------

def solve_kinematics(u: float | None = None, v: float | None = None, a: float | None = None, t: float | None = None) -> StemSolution:
    """Solve uniform-acceleration kinematics given any 3 of (u, v, a, t) or (u, a, t) for s."""
    steps: list[StemStep] = []
    if u is not None and a is not None and t is not None and v is None:
        v_calc = u + a * t
        s_calc = u * t + 0.5 * a * t * t
        steps = [
            StemStep(1, "Given", f"u = {fmt_num(u)} m/s, a = {fmt_num(a)} m/s^2, t = {fmt_num(t)} s", "Standard SI units."),
            StemStep(2, "First equation", f"v = u + at = {fmt_num(u)} + ({fmt_num(a)})({fmt_num(t)}) = {fmt_num(v_calc)} m/s", "Find final velocity."),
            StemStep(3, "Second equation", f"s = ut + 0.5at^2 = {fmt_num(s_calc)} m", "Find displacement."),
        ]
        return StemSolution(
            subject="physics",
            problem_type="kinematics",
            answer=f"v = {fmt_num(v_calc)} m/s, s = {fmt_num(s_calc)} m",
            unit="m/s, m",
            spoken_summary=f"Final velocity is {fmt_num(v_calc)} metres per second and displacement is {fmt_num(s_calc)} metres.",
            steps=steps,
            data={"v": v_calc, "s": s_calc},
        )
    if v is not None and u is not None and a is not None and t is None:
        if abs(a) < 1e-12:
            raise StemError("Acceleration cannot be zero when solving for time from v, u, and a.")
        t_calc = (v - u) / a
        if t_calc < 0:
            raise StemError("Computed time is negative; check signs of u, v, and a.")
        s_calc = u * t_calc + 0.5 * a * t_calc * t_calc
        steps = [
            StemStep(1, "First equation", f"t = (v - u) / a = ({fmt_num(v)} - {fmt_num(u)}) / {fmt_num(a)} = {fmt_num(t_calc)} s", "Solve v = u + at for t."),
            StemStep(2, "Displacement", f"s = ut + 0.5at^2 = {fmt_num(s_calc)} m", "Substitute t into the second equation of motion."),
        ]
        return StemSolution(
            subject="physics",
            problem_type="kinematics",
            answer=f"t = {fmt_num(t_calc)} s, s = {fmt_num(s_calc)} m",
            unit="s, m",
            spoken_summary=f"Time taken is {fmt_num(t_calc)} seconds and displacement is {fmt_num(s_calc)} metres.",
            steps=steps,
            data={"t": t_calc, "s": s_calc},
        )
    raise StemError("Provide either (u, a, t) or (u, v, a) in SI units.")


def solve_ohms_law(voltage: float | None = None, current: float | None = None, resistance: float | None = None) -> StemSolution:
    provided = sum(x is not None for x in (voltage, current, resistance))
    if provided != 2:
        raise StemError("Provide exactly two of voltage (V), current (A), and resistance (ohm).")
    if voltage is None:
        assert current is not None and resistance is not None
        v_val = current * resistance
        p_val = v_val * current
        return StemSolution(
            subject="physics",
            problem_type="ohms_law",
            answer=f"V = {fmt_num(v_val)} V",
            unit="V",
            spoken_summary=f"Voltage is {fmt_num(v_val)} volts and power dissipated is {fmt_num(p_val)} watts.",
            steps=[
                StemStep(1, "Ohm's Law", f"V = I × R = {fmt_num(current)} × {fmt_num(resistance)} = {fmt_num(v_val)} V", "SI unit of voltage is volt (V)."),
                StemStep(2, "Electrical power", f"P = V × I = {fmt_num(p_val)} W", "SI unit of power is watt (W)."),
            ],
            data={"voltage": v_val, "power": p_val},
        )
    if current is None:
        assert voltage is not None and resistance is not None
        if abs(resistance) < 1e-12:
            raise StemError("Resistance cannot be zero.")
        i_val = voltage / resistance
        p_val = voltage * i_val
        return StemSolution(
            subject="physics",
            problem_type="ohms_law",
            answer=f"I = {fmt_num(i_val)} A",
            unit="A",
            spoken_summary=f"Current is {fmt_num(i_val)} amperes and power is {fmt_num(p_val)} watts.",
            steps=[
                StemStep(1, "Ohm's Law", f"I = V / R = {fmt_num(voltage)} / {fmt_num(resistance)} = {fmt_num(i_val)} A", "Current is directly proportional to voltage and inversely proportional to resistance."),
                StemStep(2, "Electrical power", f"P = V × I = {fmt_num(p_val)} W", "Power dissipated in the resistor."),
            ],
            data={"current": i_val, "power": p_val},
        )
    assert voltage is not None and current is not None
    if abs(current) < 1e-12:
        raise StemError("Current cannot be zero when solving for resistance.")
    r_val = voltage / current
    p_val = voltage * current
    return StemSolution(
        subject="physics",
        problem_type="ohms_law",
        answer=f"R = {fmt_num(r_val)} ohm",
        unit="ohm",
        spoken_summary=f"Resistance is {fmt_num(r_val)} ohms and power is {fmt_num(p_val)} watts.",
        steps=[
            StemStep(1, "Ohm's Law", f"R = V / I = {fmt_num(voltage)} / {fmt_num(current)} = {fmt_num(r_val)} Ω", "SI unit of resistance is ohm (Ω)."),
            StemStep(2, "Electrical power", f"P = V × I = {fmt_num(p_val)} W", "Power dissipated in the circuit."),
        ],
        data={"resistance": r_val, "power": p_val},
    )


def solve_force(mass_kg: float, acceleration_ms2: float) -> StemSolution:
    if mass_kg <= 0:
        raise StemError("Mass must be positive.")
    f = mass_kg * acceleration_ms2
    return StemSolution(
        subject="physics",
        problem_type="newtons_second_law",
        answer=f"F = {fmt_num(f)} N",
        unit="N",
        spoken_summary=f"Net force is {fmt_num(f)} newtons.",
        steps=[
            StemStep(1, "Newton's Second Law", f"F = m × a = {fmt_num(mass_kg)} × {fmt_num(acceleration_ms2)} = {fmt_num(f)} N", "1 newton equals 1 kilogram metre per second squared."),
        ],
        data={"force": f},
    )


def solve_projectile(u: float, angle_deg: float, g: float = 9.8) -> StemSolution:
    """Mechanics: Ideal level-ground projectile motion (air resistance neglected)."""
    u_f = _as_finite_float(u, "u")
    ang = _as_finite_float(angle_deg, "angle_deg")
    g_f = _as_finite_float(g, "g", 9.8)
    if u_f <= 0 or u_f > 1e4:
        raise StemError("Initial speed u must be strictly positive (<= 10000 m/s).")
    if ang <= 0 or ang >= 90:
        raise StemError("Launch angle must be strictly between 0 and 90 degrees.")
    if g_f <= 0 or g_f > 100:
        raise StemError("Gravity g must be between 0 and 100 m/s².")
    rad = math.radians(ang)
    ux = u_f * math.cos(rad)
    uy = u_f * math.sin(rad)
    t_flight = (2 * uy) / g_f
    h_max = (uy * uy) / (2 * g_f)
    rng = (u_f * u_f * math.sin(2 * rad)) / g_f
    series = []
    for i in range(5):
        t = round(t_flight * i / 4.0, 4)
        x = round(ux * t, 4)
        y = round(max(0.0, uy * t - 0.5 * g_f * t * t), 4)
        series.append({"t": t, "x": x, "y": y})
    ans = f"T = {fmt_num(t_flight)} s, H = {fmt_num(h_max)} m, R = {fmt_num(rng)} m"
    spoken = (
        f"Projectile launched at {fmt_num(u_f)} metres per second and {fmt_num(ang)} degrees "
        f"(assuming g equals {fmt_num(g_f)} and no air resistance). "
        f"Time of flight is {fmt_num(t_flight)} seconds, maximum height is {fmt_num(h_max)} metres, "
        f"and horizontal range is {fmt_num(rng)} metres."
    )
    return StemSolution(
        subject="physics",
        problem_type="physics_projectile",
        answer=ans,
        unit="s, m",
        spoken_summary=spoken,
        steps=[
            StemStep(1, "Velocity components", f"u_x = {fmt_num(ux)} m/s, u_y = {fmt_num(uy)} m/s", "Decompose launch velocity horizontally and vertically."),
            StemStep(2, "Flight time & height", f"T = 2u_y/g = {fmt_num(t_flight)} s, H = u_y²/(2g) = {fmt_num(h_max)} m", "Peak height occurs at t = T/2."),
            StemStep(3, "Horizontal range", f"R = u² sin(2θ)/g = {fmt_num(rng)} m", "Maximum range occurs at 45° for level ground."),
        ],
        data={"ux": round(ux, 4), "uy": round(uy, 4), "time_of_flight": round(t_flight, 4), "max_height": round(h_max, 4), "range": round(rng, 4), "series": series, "assumptions": ["Level ground (launch and landing height equal)", "Air resistance neglected", f"Uniform gravity g = {fmt_num(g_f)} m/s²"]},
    )


def solve_inclined_plane(mass_kg: float, angle_deg: float, mu: float = 0.0, g: float = 9.8) -> StemSolution:
    """Mechanics: Block on an inclined plane with structured free-body force list."""
    m_f = _as_finite_float(mass_kg, "mass_kg")
    ang = _as_finite_float(angle_deg, "angle_deg")
    mu_f = _as_finite_float(mu, "mu", 0.0)
    g_f = _as_finite_float(g, "g", 9.8)
    if m_f <= 0 or m_f > 1e5:
        raise StemError("Mass must be strictly positive (<= 100000 kg).")
    if ang <= 0 or ang >= 90:
        raise StemError("Incline angle must be strictly between 0 and 90 degrees.")
    if mu_f < 0 or mu_f > 5:
        raise StemError("Friction coefficient mu must be between 0 and 5.")
    if g_f <= 0:
        raise StemError("Gravity g must be positive.")
    rad = math.radians(ang)
    weight = m_f * g_f
    normal = weight * math.cos(rad)
    f_par = weight * math.sin(rad)
    f_fric_max = mu_f * normal
    if f_par > f_fric_max + 1e-9:
        status_txt = "sliding down the plane"
        friction = f_fric_max
        net_force = f_par - friction
        accel = net_force / m_f
    else:
        status_txt = "stationary (held by friction)"
        friction = f_par
        net_force = 0.0
        accel = 0.0
    forces = [
        {"name": "Weight (mg)", "magnitude_n": round(weight, 4), "direction": "Vertically downward"},
        {"name": "Normal force (N)", "magnitude_n": round(normal, 4), "direction": "Perpendicular upward from surface"},
        {"name": "Down-slope gravity (mg sin θ)", "magnitude_n": round(f_par, 4), "direction": "Down the incline"},
        {"name": "Friction (f)", "magnitude_n": round(friction, 4), "direction": "Up the incline (opposing motion)"},
    ]
    ans = f"{status_txt}; F_net = {fmt_num(net_force)} N, a = {fmt_num(accel)} m/s²"
    spoken = (
        f"Free-body analysis for a {fmt_num(m_f)} kilogram block on a {fmt_num(ang)} degree incline with friction coefficient {fmt_num(mu_f)}. "
        f"Weight is {fmt_num(weight)} newtons downward, normal force is {fmt_num(normal)} newtons, "
        f"down-slope component is {fmt_num(f_par)} newtons, and friction is {fmt_num(friction)} newtons up the plane. "
        f"The block is {status_txt} with acceleration {fmt_num(accel)} metres per second squared."
    )
    return StemSolution(
        subject="physics",
        problem_type="physics_inclined_plane",
        answer=ans,
        unit="N, m/s²",
        spoken_summary=spoken,
        steps=[
            StemStep(1, "Weight & components", f"mg = {fmt_num(weight)} N; mg cos θ = {fmt_num(normal)} N; mg sin θ = {fmt_num(f_par)} N", "Resolve weight perpendicular and parallel to the incline."),
            StemStep(2, "Friction check", f"f_max = μN = {fmt_num(f_fric_max)} N vs mg sin θ = {fmt_num(f_par)} N", f"Result: {status_txt}."),
            StemStep(3, "Net force & acceleration", f"F_net = {fmt_num(net_force)} N, a = {fmt_num(accel)} m/s²", "Apply Newton's Second Law along the slope."),
        ],
        data={"status": status_txt, "weight": round(weight, 4), "normal": round(normal, 4), "f_parallel": round(f_par, 4), "friction": round(friction, 4), "net_force": round(net_force, 4), "acceleration": round(accel, 4), "forces": forces, "assumptions": ["Single coefficient model: static and kinetic friction treated equal (μ_s = μ_k = μ)", "Rigid block, no rotation or air drag", f"Uniform gravity g = {fmt_num(g_f)} m/s²"]},
    )


def solve_pendulum(length_m: float, g: float = 9.8) -> StemSolution:
    """Oscillations: Simple pendulum small-angle SHM period, frequency, and angular frequency."""
    l_f = _as_finite_float(length_m, "length_m")
    g_f = _as_finite_float(g, "g", 9.8)
    if l_f <= 0 or l_f > 1000:
        raise StemError("Pendulum length must be strictly positive (<= 1000 m).")
    if g_f <= 0 or g_f > 100:
        raise StemError("Gravity g must be between 0 and 100 m/s².")
    omega = math.sqrt(g_f / l_f)
    period = 2 * math.pi / omega
    freq = 1.0 / period
    ans = f"T = {fmt_num(period)} s, f = {fmt_num(freq)} Hz, ω = {fmt_num(omega)} rad/s"
    spoken = (
        f"Simple pendulum of length {fmt_num(l_f)} metres under gravity {fmt_num(g_f)} metres per second squared (small-angle SHM). "
        f"Time period is {fmt_num(period)} seconds, frequency is {fmt_num(freq)} hertz, "
        f"and angular frequency is {fmt_num(omega)} radians per second. "
        f"If length doubles, the period multiplies by root 2 (about 1.414)."
    )
    return StemSolution(
        subject="physics",
        problem_type="physics_pendulum",
        answer=ans,
        unit="s, Hz, rad/s",
        spoken_summary=spoken,
        steps=[
            StemStep(1, "Angular frequency", f"ω = √(g / L) = √({fmt_num(g_f)} / {fmt_num(l_f)}) = {fmt_num(omega)} rad/s", "Independent of bob mass under small-angle approximation."),
            StemStep(2, "Time period", f"T = 2π√(L / g) = {fmt_num(period)} s", "T is proportional to √L."),
            StemStep(3, "Frequency", f"f = 1 / T = {fmt_num(freq)} Hz", "Complete oscillations per second."),
        ],
        data={"length_m": l_f, "g": g_f, "period_s": round(period, 4), "frequency_hz": round(freq, 4), "omega_rad_s": round(omega, 4), "assumptions": ["Small-angle SHM approximation (θ ≲ 15°)", "Massless, inextensible string", "No air drag or pivot friction"]},
    )


def solve_work_energy(
    mass_kg: float,
    force_n: float,
    distance_m: float,
    angle_deg: float = 0.0,
    speed_ms: float | None = None,
    height_m: float | None = None,
    g: float = 9.8,
) -> StemSolution:
    """Mechanics: Work by constant force, kinetic energy, potential energy, and mechanical energy."""
    m_f = _as_finite_float(mass_kg, "mass_kg")
    f_f = _as_finite_float(force_n, "force_n")
    d_f = _as_finite_float(distance_m, "distance_m")
    ang = _as_finite_float(angle_deg, "angle_deg", 0.0)
    g_f = _as_finite_float(g, "g", 9.8)
    if m_f <= 0:
        raise StemError("mass_kg must be strictly positive.")
    if d_f < 0:
        raise StemError("distance_m cannot be negative.")
    if ang < 0 or ang > 180:
        raise StemError("angle_deg must be between 0 and 180 degrees.")
    work = f_f * d_f * math.cos(math.radians(ang))
    if speed_ms is not None:
        v_f = _as_finite_float(speed_ms, "speed_ms")
        if v_f < 0:
            raise StemError("speed_ms is a non-negative scalar and cannot be negative.")
        ke = 0.5 * m_f * (v_f ** 2)
    else:
        ke = None
    pe = m_f * g_f * _as_finite_float(height_m, "height_m") if height_m is not None else None
    total_me = ((ke or 0.0) + (pe or 0.0)) if (ke is not None or pe is not None) else None
    steps = [
        StemStep(1, "Work done", f"W = F × d × cos θ = {fmt_num(f_f)} × {fmt_num(d_f)} × cos({fmt_num(ang)}°) = {fmt_num(work)} J", "SI unit of work and energy is joule (J)."),
    ]
    ans_parts = [f"W = {fmt_num(work)} J"]
    if ke is not None:
        steps.append(StemStep(2, "Kinetic energy", f"KE = 0.5 × m × v² = {fmt_num(ke)} J", "Energy of motion."))
        ans_parts.append(f"KE = {fmt_num(ke)} J")
    if pe is not None:
        steps.append(StemStep(len(steps) + 1, "Potential energy", f"PE = m × g × h = {fmt_num(pe)} J", f"Using g = {fmt_num(g_f)} m/s²."))
        ans_parts.append(f"PE = {fmt_num(pe)} J")
    if total_me is not None:
        ans_parts.append(f"ME = {fmt_num(total_me)} J")
    ans = ", ".join(ans_parts)
    spoken = f"Work done is {fmt_num(work)} joules." + (f" Kinetic energy is {fmt_num(ke)} joules." if ke is not None else "") + (f" Gravitational potential energy is {fmt_num(pe)} joules." if pe is not None else "") + (f" Total mechanical energy is {fmt_num(total_me)} joules." if total_me is not None else "")
    return StemSolution(
        subject="physics",
        problem_type="physics_work_energy",
        answer=ans,
        unit="J",
        spoken_summary=spoken,
        steps=steps,
        data={"work_j": round(work, 4), "ke_j": round(ke, 4) if ke is not None else None, "pe_j": round(pe, 4) if pe is not None else None, "mechanical_energy_j": round(total_me, 4) if total_me is not None else None, "assumptions": ["Constant force over straight displacement", "Uniform gravity near Earth surface", "Non-conservative losses ignored for mechanical energy"]},
    )


def solve_circular_motion(mass_kg: float, radius_m: float, speed_ms: float) -> StemSolution:
    """Mechanics: Uniform circular motion — angular speed, centripetal acceleration/force, period."""
    m_f = _as_finite_float(mass_kg, "mass_kg")
    r_f = _as_finite_float(radius_m, "radius_m")
    v_f = _as_finite_float(speed_ms, "speed_ms")
    if m_f <= 0 or r_f <= 0 or v_f < 0:
        raise StemError("mass_kg and radius_m must be strictly positive; speed_ms must be non-negative.")
    omega = v_f / r_f
    a_c = (v_f * v_f) / r_f
    f_c = m_f * a_c
    period = (2 * math.pi * r_f / v_f) if v_f > 1e-12 else None
    freq = (1.0 / period) if period else None
    ans = f"ω = {fmt_num(omega)} rad/s, a_c = {fmt_num(a_c)} m/s², F_c = {fmt_num(f_c)} N" + (f", T = {fmt_num(period)} s" if period else "")
    spoken = (
        f"Uniform circular motion: angular velocity is {fmt_num(omega)} radians per second, "
        f"centripetal acceleration is {fmt_num(a_c)} metres per second squared inward, "
        f"and centripetal force is {fmt_num(f_c)} newtons toward the centre."
        + (f" Period is {fmt_num(period)} seconds." if period else "")
    )
    return StemSolution(
        subject="physics",
        problem_type="physics_circular_motion",
        answer=ans,
        unit="rad/s, m/s², N",
        spoken_summary=spoken,
        steps=[
            StemStep(1, "Angular velocity", f"ω = v / r = {fmt_num(v_f)} / {fmt_num(r_f)} = {fmt_num(omega)} rad/s", "Links linear and angular speed."),
            StemStep(2, "Centripetal acceleration", f"a_c = v² / r = {fmt_num(a_c)} m/s²", "Directed radially inward."),
            StemStep(3, "Centripetal force", f"F_c = m × a_c = {fmt_num(f_c)} N", f"Period T = {fmt_num(period)} s." if period else "Object is at rest."),
        ],
        data={"omega_rad_s": round(omega, 4), "a_c_ms2": round(a_c, 4), "f_c_n": round(f_c, 4), "period_s": round(period, 4) if period else None, "frequency_hz": round(freq, 4) if freq else None, "assumptions": ["Uniform circular motion (constant speed)", "Ideal centre-directed constraint force"]},
    )


def solve_gravitation(mass1_kg: float, mass2_kg: float, distance_m: float) -> StemSolution:
    """Gravitation: Newton's universal law of gravitation, field strength, and potential energy."""
    G = 6.67430e-11
    m1 = _as_finite_float(mass1_kg, "mass1_kg")
    m2 = _as_finite_float(mass2_kg, "mass2_kg")
    r = _as_finite_float(distance_m, "distance_m")
    if m1 <= 0 or m2 <= 0 or r <= 0:
        raise StemError("mass1_kg, mass2_kg, and distance_m must all be strictly positive.")
    force = G * m1 * m2 / (r * r)
    field = G * m1 / (r * r)
    potential_u = -G * m1 * m2 / r
    ans = f"F = {force:.4e} N, g = {field:.4e} N/kg, U = {potential_u:.4e} J"
    spoken = (
        f"Gravitational attraction is {force:.3e} newtons. "
        f"Gravitational field due to mass 1 at distance {fmt_num(r)} metres is {field:.3e} newtons per kilogram. "
        f"Gravitational potential energy is {potential_u:.3e} joules (negative because gravity is attractive)."
    )
    return StemSolution(
        subject="physics",
        problem_type="physics_gravitation",
        answer=ans,
        unit="N, N/kg, J",
        spoken_summary=spoken,
        steps=[
            StemStep(1, "Gravitational force", f"F = G·m1·m2 / r² = {force:.4e} N", "G = 6.6743 × 10⁻¹¹ N·m²/kg²."),
            StemStep(2, "Field strength", f"g = G·m1 / r² = {field:.4e} N/kg", "Field experienced by m2 due to m1."),
            StemStep(3, "Potential energy", f"U = -G·m1·m2 / r = {potential_u:.4e} J", "Zero reference taken at infinity."),
        ],
        data={"force_n": force, "field_n_per_kg": field, "potential_energy_j": potential_u, "G": G, "assumptions": ["Point masses or spherically symmetric bodies", "Newtonian gravity (non-relativistic)"]},
    )


def solve_atwood_machine(m1_kg: float, m2_kg: float, g: float = 9.8) -> StemSolution:
    """Connected bodies: Ideal Atwood machine (massless, frictionless pulley & inextensible string)."""
    m1 = _as_finite_float(m1_kg, "m1_kg")
    m2 = _as_finite_float(m2_kg, "m2_kg")
    g_f = _as_finite_float(g, "g", 9.8)
    if m1 <= 0 or m2 <= 0 or g_f <= 0:
        raise StemError("m1_kg, m2_kg, and g must all be strictly positive.")
    accel = (m1 - m2) * g_f / (m1 + m2)
    tension = (2 * m1 * m2 * g_f) / (m1 + m2)
    direction = "m1 accelerates downward, m2 upward" if accel > 1e-12 else ("m2 accelerates downward, m1 upward" if accel < -1e-12 else "balanced equilibrium (zero acceleration)")
    forces = [
        {"body": "m1", "force": "Weight (m1·g)", "magnitude_n": round(m1 * g_f, 4), "direction": "Downward"},
        {"body": "m1", "force": "Tension (T)", "magnitude_n": round(tension, 4), "direction": "Upward"},
        {"body": "m2", "force": "Weight (m2·g)", "magnitude_n": round(m2 * g_f, 4), "direction": "Downward"},
        {"body": "m2", "force": "Tension (T)", "magnitude_n": round(tension, 4), "direction": "Upward"},
    ]
    ans = f"a = {fmt_num(abs(accel))} m/s² ({direction}), T = {fmt_num(tension)} N"
    spoken = (
        f"Connected bodies over an ideal pulley: mass 1 is {fmt_num(m1)} kg, mass 2 is {fmt_num(m2)} kg. "
        f"Magnitude of acceleration is {fmt_num(abs(accel))} metres per second squared ({direction}). "
        f"String tension is {fmt_num(tension)} newtons throughout."
    )
    return StemSolution(
        subject="physics",
        problem_type="physics_atwood",
        answer=ans,
        unit="m/s², N",
        spoken_summary=spoken,
        steps=[
            StemStep(1, "Equations of motion", "m1·g - T = m1·a; T - m2·g = m2·a", "Upward taken positive for m2, downward for m1."),
            StemStep(2, "Acceleration", f"a = (m1 - m2)g / (m1 + m2) = {fmt_num(accel)} m/s²", direction),
            StemStep(3, "Tension", f"T = 2·m1·m2·g / (m1 + m2) = {fmt_num(tension)} N", "Same tension on both sides of an ideal massless pulley."),
        ],
        data={"m1_kg": m1, "m2_kg": m2, "acceleration_ms2": round(accel, 4), "tension_n": round(tension, 4), "direction": direction, "forces": forces, "assumptions": ["Massless, inextensible string", "Massless, frictionless pulley", "No air drag"]},
    )


# ---------------------------------------------------------------------------
# Rotational Mechanics (Physics Class XI)
# ---------------------------------------------------------------------------

def solve_torque_angular(
    radius_m: float,
    force_n: float,
    angle_deg: float = 90.0,
    inertia_kgm2: float | None = None,
    omega_rads: float | None = None,
) -> StemSolution:
    """Rotational Mechanics: Torque magnitude/direction, angular acceleration, angular momentum, rotational KE."""
    r_f = _as_finite_float(radius_m, "radius_m")
    f_f = _as_finite_float(force_n, "force_n")
    ang = _as_finite_float(angle_deg, "angle_deg", 90.0)
    if r_f < 0:
        raise StemError("radius_m (lever arm magnitude) cannot be negative.")
    if ang < 0 or ang > 180:
        raise StemError("angle_deg between r and F must be between 0 and 180 degrees.")
    torque = r_f * f_f * math.sin(math.radians(ang))
    direction = "zero torque" if abs(torque) < 1e-12 else "perpendicular to r–F plane (right-hand rule: +k/CCW for positive sense)"
    steps = [
        StemStep(1, "Torque magnitude", f"τ = r × F × sin θ = {fmt_num(r_f)} × {fmt_num(f_f)} × sin({fmt_num(ang)}°) = {fmt_num(torque)} N·m", f"Vector direction: {direction}."),
    ]
    ans_parts = [f"τ = {fmt_num(torque)} N·m"]
    alpha: float | None = None
    ang_mom: float | None = None
    rot_ke: float | None = None
    if inertia_kgm2 is not None:
        i_f = _as_finite_float(inertia_kgm2, "inertia_kgm2")
        if i_f <= 0:
            raise StemError("inertia_kgm2 must be strictly positive.")
        alpha = torque / i_f
        steps.append(StemStep(2, "Angular acceleration", f"α = τ / I = {fmt_num(torque)} / {fmt_num(i_f)} = {fmt_num(alpha)} rad/s²", "Rotational analogue of F = ma."))
        ans_parts.append(f"α = {fmt_num(alpha)} rad/s²")
        if omega_rads is not None:
            w_f = _as_finite_float(omega_rads, "omega_rads")
            ang_mom = i_f * w_f
            rot_ke = 0.5 * i_f * w_f * w_f
            steps.append(StemStep(3, "Angular momentum & rotational KE", f"L = Iω = {fmt_num(ang_mom)} kg·m²/s; K_rot = 0.5Iω² = {fmt_num(rot_ke)} J", "L is a vector along the axis; K_rot is a scalar."))
            ans_parts.append(f"L = {fmt_num(ang_mom)} kg·m²/s, K_rot = {fmt_num(rot_ke)} J")
    ans = ", ".join(ans_parts)
    spoken = f"Torque magnitude is {fmt_num(torque)} newton-metres, directed {direction}." + (f" Angular acceleration is {fmt_num(alpha)} radians per second squared." if alpha is not None else "") + (f" Angular momentum is {fmt_num(ang_mom)} kilogram metre squared per second and rotational kinetic energy is {fmt_num(rot_ke)} joules." if rot_ke is not None else "")
    return StemSolution(
        subject="physics",
        problem_type="physics_torque_angular",
        answer=ans,
        unit="N·m, rad/s², kg·m²/s, J",
        spoken_summary=spoken,
        steps=steps,
        data={"torque_nm": round(torque, 4), "direction": direction, "alpha_rads2": round(alpha, 4) if alpha is not None else None, "angular_momentum_kgm2s": round(ang_mom, 4) if ang_mom is not None else None, "rotational_ke_j": round(rot_ke, 4) if rot_ke is not None else None, "assumptions": ["Rigid body rotating about a fixed axis", "Torque τ and angular momentum L are axial vectors; K_rot is a scalar"]},
    )


_INERTIA_SHAPES: dict[str, tuple[float, str, str, bool]] = {
    "solid_sphere": (2.0 / 5.0, "diameter", "R", True),
    "hollow_sphere": (2.0 / 3.0, "diameter", "R", True),
    "solid_cylinder": (1.0 / 2.0, "central axis", "R", True),
    "hollow_cylinder": (1.0, "central axis", "R", True),
    "disc": (1.0 / 2.0, "central axis perpendicular to plane", "R", True),
    "ring": (1.0, "central axis perpendicular to plane", "R", True),
    "rod_center": (1.0 / 12.0, "centre perpendicular to length", "L", False),
    "rod_end": (1.0 / 3.0, "one end perpendicular to length", "L", False),
}


def solve_moment_of_inertia(shape: str, mass_kg: float, radius_m: float | None = None, length_m: float | None = None) -> StemSolution:
    """Rotational Mechanics: Moment of inertia for standard rigid bodies + pure rolling factors."""
    key = (shape or "").strip().lower()
    if key not in _INERTIA_SHAPES:
        raise StemError(f"Unsupported shape '{shape}'. Supported: {', '.join(sorted(_INERTIA_SHAPES))}.")
    coeff, axis_desc, dim_var, can_roll = _INERTIA_SHAPES[key]
    m_f = _as_finite_float(mass_kg, "mass_kg")
    if m_f <= 0:
        raise StemError("mass_kg must be strictly positive.")
    if dim_var == "R":
        dim = _as_finite_float(radius_m, "radius_m")
    else:
        dim = _as_finite_float(length_m, "length_m")
    if dim <= 0:
        raise StemError(f"{'radius_m' if dim_var == 'R' else 'length_m'} must be strictly positive.")
    inertia = coeff * m_f * dim * dim
    steps = [
        StemStep(1, "Standard formula", f"I = {fmt_num(coeff)} · M · {dim_var}²", f"Uniform {key.replace('_', ' ')} about {axis_desc}."),
        StemStep(2, "Substitute values", f"I = {fmt_num(coeff)} × {fmt_num(m_f)} × {fmt_num(dim)}² = {fmt_num(inertia)} kg·m²", "SI unit is kilogram metre squared."),
    ]
    data: dict[str, Any] = {
        "shape": key,
        "axis": axis_desc,
        "inertia_kgm2": round(inertia, 6),
        "shape_factor_k": round(coeff, 4),
        "supports_pure_rolling": can_roll,
        "assumptions": ["Uniform mass density", f"Rotation strictly about {axis_desc}"],
    }
    ans = f"I = {fmt_num(inertia)} kg·m²"
    spoken = f"Moment of inertia of a uniform {key.replace('_', ' ')} about its {axis_desc} is {fmt_num(inertia)} kilogram metres squared."
    if can_roll:
        rot_frac = coeff / (1.0 + coeff)
        trans_frac = 1.0 / (1.0 + coeff)
        steps.append(StemStep(3, "Pure rolling without slipping", f"a_incline = g·sin θ / (1 + {fmt_num(coeff)}); KE_rot = {fmt_num(rot_frac * 100)}% of total KE", f"Translational KE = {fmt_num(trans_frac * 100)}% of total KE."))
        data["rolling_rotational_ke_fraction"] = round(rot_frac, 4)
        data["rolling_translational_ke_fraction"] = round(trans_frac, 4)
        data["assumptions"].append("Pure rolling assumes v = ωR with sufficient static friction (no slipping)")
        spoken += f" In pure rolling without slipping, {fmt_num(rot_frac * 100)} percent of kinetic energy is rotational."
    return StemSolution(subject="physics", problem_type="physics_moment_of_inertia", answer=ans, unit="kg·m²", spoken_summary=spoken, steps=steps, data=data)


def solve_angular_momentum_conservation(i1_kgm2: float, omega1_rads: float, i2_kgm2: float) -> StemSolution:
    """Rotational Mechanics: Conservation of angular momentum (isolated system, zero net external torque)."""
    i1 = _as_finite_float(i1_kgm2, "i1_kgm2")
    w1 = _as_finite_float(omega1_rads, "omega1_rads")
    i2 = _as_finite_float(i2_kgm2, "i2_kgm2")
    if i1 <= 0 or i2 <= 0:
        raise StemError("i1_kgm2 and i2_kgm2 must be strictly positive.")
    l_val = i1 * w1
    w2 = l_val / i2
    k1 = 0.5 * i1 * w1 * w1
    k2 = 0.5 * i2 * w2 * w2
    delta_k = k2 - k1
    ans = f"L = {fmt_num(l_val)} kg·m²/s, ω2 = {fmt_num(w2)} rad/s, ΔK_rot = {fmt_num(delta_k)} J"
    spoken = (
        f"With zero net external torque, angular momentum is conserved at {fmt_num(l_val)} kilogram metres squared per second. "
        f"Final angular velocity is {fmt_num(w2)} radians per second. "
        f"Rotational kinetic energy changes from {fmt_num(k1)} joules to {fmt_num(k2)} joules (internal work delta K equals {fmt_num(delta_k)} joules)."
    )
    return StemSolution(
        subject="physics",
        problem_type="physics_angular_conservation",
        answer=ans,
        unit="kg·m²/s, rad/s, J",
        spoken_summary=spoken,
        steps=[
            StemStep(1, "Conserved angular momentum", f"L = I1·ω1 = {fmt_num(i1)} × {fmt_num(w1)} = {fmt_num(l_val)} kg·m²/s", "Assumes net external torque τ_ext = 0."),
            StemStep(2, "Final angular velocity", f"ω2 = L / I2 = {fmt_num(l_val)} / {fmt_num(i2)} = {fmt_num(w2)} rad/s", "Reducing inertia increases angular speed."),
            StemStep(3, "Rotational KE change", f"K1 = {fmt_num(k1)} J, K2 = {fmt_num(k2)} J, ΔK = {fmt_num(delta_k)} J", "Internal forces do work even while L stays constant."),
        ],
        data={"angular_momentum_kgm2s": round(l_val, 4), "omega2_rads": round(w2, 4), "k1_j": round(k1, 4), "k2_j": round(k2, 4), "delta_k_j": round(delta_k, 4), "assumptions": ["Zero net external torque (isolated system)", "No dissipative torque losses"]},
    )


# ---------------------------------------------------------------------------
# Chemistry Intelligence
# ---------------------------------------------------------------------------

def _parse_formula(formula: str) -> Counter[str]:
    """Parse a chemical formula including nested parentheses, e.g. Ca(OH)2, Fe2(SO4)3."""
    s = formula.strip().replace(" ", "")
    if not s:
        raise StemError("Empty chemical formula.")
    stack: list[Counter[str]] = [Counter()]
    i = 0
    while i < len(s):
        ch = s[i]
        if ch in "([":
            stack.append(Counter())
            i += 1
        elif ch in ")]":
            if len(stack) == 1:
                raise StemError(f"Unmatched closing bracket in formula '{formula}'.")
            i += 1
            num_start = i
            while i < len(s) and s[i].isdigit():
                i += 1
            mult = int(s[num_start:i]) if i > num_start else 1
            top = stack.pop()
            for el, cnt in top.items():
                stack[-1][el] += cnt * mult
        elif ch.isupper():
            i += 1
            while i < len(s) and s[i].islower():
                i += 1
            j = i - 1
            while j > 0 and s[j].islower():
                j -= 1
            el = s[j:i]
            num_start = i
            while i < len(s) and s[i].isdigit():
                i += 1
            cnt = int(s[num_start:i]) if i > num_start else 1
            stack[-1][el] += cnt
        else:
            raise StemError(f"Unsupported character '{ch}' in formula '{formula}'.")
    if len(stack) != 1:
        raise StemError(f"Unclosed bracket in formula '{formula}'.")
    return stack[0]


def _nullspace_vector(matrix: list[list[Fraction]]) -> list[Fraction]:
    """Return one exact rational nullspace vector via RREF (for chemical balancing)."""
    rows = len(matrix)
    cols = len(matrix[0])
    m = [row[:] for row in matrix]
    pivot_cols: list[int] = []
    r = 0
    for c in range(cols):
        pivot = next((i for i in range(r, rows) if m[i][c] != 0), None)
        if pivot is None:
            continue
        m[r], m[pivot] = m[pivot], m[r]
        pv = m[r][c]
        m[r] = [x / pv for x in m[r]]
        for i in range(rows):
            if i != r and m[i][c] != 0:
                factor = m[i][c]
                m[i] = [m[i][j] - factor * m[r][j] for j in range(cols)]
        pivot_cols.append(c)
        r += 1
    free_cols = [c for c in range(cols) if c not in pivot_cols]
    if not free_cols:
        raise StemError("Chemical equation cannot be balanced with positive integer coefficients.")
    free = free_cols[-1]
    vec = [Fraction(0) for _ in range(cols)]
    vec[free] = Fraction(1)
    for row_idx, pc in enumerate(pivot_cols):
        vec[pc] = -m[row_idx][free]
    return vec


def balance_chemical_equation(equation: str) -> StemSolution:
    """Deterministically balance a chemical equation using exact rational linear algebra."""
    normalized = equation.replace("→", "->").replace("=", "->")
    if normalized.count("->") != 1:
        raise StemError("Use a single arrow '->' separating reactants and products (e.g. H2 + O2 -> H2O).")
    lhs_raw, rhs_raw = [side.strip() for side in normalized.split("->")]
    reactants = [x.strip() for x in lhs_raw.split("+") if x.strip()]
    products = [x.strip() for x in rhs_raw.split("+") if x.strip()]
    if not reactants or not products:
        raise StemError("Both reactants and products are required.")
    if len(reactants) + len(products) > 12:
        raise StemError("Too many species in one equation (maximum 12).")

    lhs_counts = [_parse_formula(f) for f in reactants]
    rhs_counts = [_parse_formula(f) for f in products]
    elements = sorted({el for c in lhs_counts + rhs_counts for el in c})
    if not elements:
        raise StemError("No valid chemical elements found.")

    matrix: list[list[Fraction]] = []
    for el in elements:
        row = [Fraction(c.get(el, 0)) for c in lhs_counts] + [Fraction(-c.get(el, 0)) for c in rhs_counts]
        matrix.append(row)

    vec = _nullspace_vector(matrix)
    # Clear denominators to smallest positive integers
    lcm_den = 1
    for q in vec:
        lcm_den = math.lcm(lcm_den, q.denominator)
    ints = [int(q * lcm_den) for q in vec]
    if all(x < 0 for x in ints):
        ints = [-x for x in ints]
    if any(x <= 0 for x in ints):
        raise StemError("Could not find strictly positive balancing coefficients for this equation.")
    g = 0
    for x in ints:
        g = math.gcd(g, x)
    ints = [x // g for x in ints]

    l_coeffs = ints[: len(reactants)]
    r_coeffs = ints[len(reactants) :]

    # Independent atom conservation audit
    audit: dict[str, int] = {}
    for el in elements:
        left_sum = sum(l_coeffs[i] * lhs_counts[i].get(el, 0) for i in range(len(reactants)))
        right_sum = sum(r_coeffs[i] * rhs_counts[i].get(el, 0) for i in range(len(products)))
        if left_sum != right_sum:
            raise StemError("Atom conservation verification failed.")
        audit[el] = left_sum

    def _fmt_side(species: list[str], coeffs: list[int]) -> str:
        return " + ".join(f"{c if c != 1 else ''}{sp}" for c, sp in zip(coeffs, species))

    balanced = f"{_fmt_side(reactants, l_coeffs)} -> {_fmt_side(products, r_coeffs)}"
    audit_text = ", ".join(f"{el}: {n}" for el, n in audit.items())
    return StemSolution(
        subject="chemistry",
        problem_type="equation_balancing",
        answer=balanced,
        unit=None,
        spoken_summary=f"Balanced equation: {balanced.replace('->', 'yields')}. Atom counts match on both sides ({audit_text}).",
        steps=[
            StemStep(1, "Identify species", f"Reactants: {', '.join(reactants)}. Products: {', '.join(products)}.", f"Elements involved: {', '.join(elements)}."),
            StemStep(2, "Solve stoichiometric balance", balanced, "Computed smallest positive integer coefficients using exact rational arithmetic."),
            StemStep(3, "Verify atom conservation", audit_text, "Every element has identical atom count on both sides."),
        ],
        data={"reactant_coefficients": l_coeffs, "product_coefficients": r_coeffs, "atom_audit": audit},
    )


def solve_half_life(order: int, rate_constant: float, initial_conc: float | None = None) -> StemSolution:
    """Half-life calculator aligned with Class XII Chemical Kinetics (order 0 or 1)."""
    if rate_constant <= 0:
        raise StemError("Rate constant k must be positive.")
    if order == 1:
        t_half = math.log(2) / rate_constant
        return StemSolution(
            subject="chemistry",
            problem_type="kinetics_half_life",
            answer=f"t_1/2 = {fmt_num(t_half)} s",
            unit="s",
            spoken_summary=f"For a first-order reaction, half-life is {fmt_num(t_half)} seconds, independent of initial concentration.",
            steps=[
                StemStep(1, "Formula", "t_1/2 = 0.693 / k", "First-order half-life is independent of initial concentration [R]0."),
                StemStep(2, "Substitute k", f"t_1/2 = ln(2) / {fmt_num(rate_constant)} = {fmt_num(t_half)} s", "Assuming k is in s^-1."),
            ],
            data={"order": 1, "half_life": t_half},
        )
    if order == 0:
        if initial_conc is None or initial_conc <= 0:
            raise StemError("Initial concentration [R]0 must be provided and positive for zero-order reactions.")
        t_half = initial_conc / (2 * rate_constant)
        return StemSolution(
            subject="chemistry",
            problem_type="kinetics_half_life",
            answer=f"t_1/2 = {fmt_num(t_half)} s",
            unit="s",
            spoken_summary=f"For a zero-order reaction, half-life is {fmt_num(t_half)} seconds.",
            steps=[
                StemStep(1, "Formula", "t_1/2 = [R]0 / (2k)", "Zero-order half-life is directly proportional to initial concentration."),
                StemStep(2, "Substitute", f"t_1/2 = {fmt_num(initial_conc)} / (2 × {fmt_num(rate_constant)}) = {fmt_num(t_half)} s", "Assuming consistent concentration and time units."),
            ],
            data={"order": 0, "half_life": t_half},
        )
    raise StemError("Only order 0 and order 1 half-life formulas are supported.")


# ---------------------------------------------------------------------------
# Biology Intelligence
# ---------------------------------------------------------------------------

def solve_punnett_monohybrid(parent1: str, parent2: str) -> StemSolution:
    """Deterministic Mendelian monohybrid cross (e.g. 'Tt' x 'Tt')."""
    p1 = parent1.strip()
    p2 = parent2.strip()
    if len(p1) != 2 or len(p2) != 2 or not (p1.isalpha() and p2.isalpha()):
        raise StemError("Provide two-letter diploid genotypes (e.g. 'Tt' and 'Tt').")
    if p1[0].lower() != p1[1].lower() or p2[0].lower() != p2[1].lower() or p1[0].lower() != p2[0].lower():
        raise StemError("Both parents must share the same gene letter (e.g. 'Tt' and 'tt').")

    def _norm(g: str) -> str:
        return "".join(sorted(g, key=lambda ch: (0 if ch.isupper() else 1)))

    combos = [_norm(a + b) for a in p1 for b in p2]
    geno_counts = Counter(combos)
    dom_symbol = p1[0].upper()
    dom_count = sum(1 for g in combos if dom_symbol in g)
    rec_count = len(combos) - dom_count

    geno_str = ", ".join(f"{k}: {v}/4 ({v * 25}%)" for k, v in sorted(geno_counts.items()))
    pheno_str = f"Dominant ({dom_symbol}_): {dom_count}/4 ({dom_count * 25}%), Recessive ({dom_symbol.lower()}{dom_symbol.lower()}): {rec_count}/4 ({rec_count * 25}%)"
    return StemSolution(
        subject="biology",
        problem_type="punnett_monohybrid",
        answer=f"Genotypes: {geno_str}. Phenotypes: {pheno_str}.",
        unit=None,
        spoken_summary=f"Cross {p1} with {p2}. Genotype ratio is {geno_str}. Phenotype ratio is {dom_count} dominant to {rec_count} recessive.",
        steps=[
            StemStep(1, "Gametes", f"Parent 1: {p1[0]}, {p1[1]}; Parent 2: {p2[0]}, {p2[1]}", "By Mendel's Law of Segregation, each gamete receives one allele."),
            StemStep(2, "Punnett square", ", ".join(combos), "All four equally likely fertilisation outcomes."),
            StemStep(3, "Ratios", pheno_str, f"Genotypic breakdown: {geno_str}."),
        ],
        data={"genotypes": dict(geno_counts), "dominant": dom_count, "recessive": rec_count},
    )


# ---------------------------------------------------------------------------
# Visual & Graph Intelligence
# ---------------------------------------------------------------------------

def analyze_graph_points(points: list[tuple[float, float]], x_label: str = "x", y_label: str = "y") -> StemSolution:
    """Deterministic analysis of a numerical graph series for blind-student narration."""
    if len(points) < 2:
        raise StemError("Provide at least 2 (x, y) data points to analyse a graph.")
    if len(points) > 200:
        raise StemError("At most 200 points are supported.")
    pts = sorted(points, key=lambda p: p[0])
    ys = [p[1] for p in pts]
    min_pt = min(pts, key=lambda p: p[1])
    max_pt = max(pts, key=lambda p: p[1])
    dx = pts[-1][0] - pts[0][0]
    avg_slope = (pts[-1][1] - pts[0][1]) / dx if abs(dx) > 1e-12 else None

    inc = 0
    dec = 0
    flat = 0
    for (x1, y1), (x2, y2) in zip(pts, pts[1:]):
        if y2 > y1 + 1e-12:
            inc += 1
        elif y2 < y1 - 1e-12:
            dec += 1
        else:
            flat += 1

    trend = "strictly increasing" if dec == 0 and flat == 0 else \
        "strictly decreasing" if inc == 0 and flat == 0 else \
        "constant" if inc == 0 and dec == 0 else \
        "mixed (both increasing and decreasing)"

    slope_text = f"Average slope is {fmt_num(avg_slope)} {y_label} per {x_label}." if avg_slope is not None else "Vertical segment (undefined slope)."
    ans = f"Trend: {trend}. Min {y_label}={fmt_num(min_pt[1])} at {x_label}={fmt_num(min_pt[0])}; Max {y_label}={fmt_num(max_pt[1])} at {x_label}={fmt_num(max_pt[0])}."
    return StemSolution(
        subject="graph",
        problem_type="graph_analysis",
        answer=ans,
        unit=None,
        spoken_summary=f"The graph of {y_label} versus {x_label} is {trend}. Minimum is {fmt_num(min_pt[1])} at {x_label} equals {fmt_num(min_pt[0])}. Maximum is {fmt_num(max_pt[1])} at {x_label} equals {fmt_num(max_pt[0])}. {slope_text}",
        steps=[
            StemStep(1, "Axes & range", f"{x_label} from {fmt_num(pts[0][0])} to {fmt_num(pts[-1][0])}; {y_label} from {fmt_num(min(ys))} to {fmt_num(max(ys))}", f"{len(pts)} ordered points analysed."),
            StemStep(2, "Extrema", f"Min at ({fmt_num(min_pt[0])}, {fmt_num(min_pt[1])}), Max at ({fmt_num(max_pt[0])}, {fmt_num(max_pt[1])})", "Lowest and highest recorded readings."),
            StemStep(3, "Trend & slope", f"{trend}. {slope_text}", f"Segments: {inc} increasing, {dec} decreasing, {flat} constant."),
        ],
        data={
            "trend": trend,
            "min": {"x": min_pt[0], "y": min_pt[1]},
            "max": {"x": max_pt[0], "y": max_pt[1]},
            "average_slope": avg_slope,
        },
    )


# ---------------------------------------------------------------------------
# Interactive Experiment Simulations (Showcase Chapters — Zero eval)
# ---------------------------------------------------------------------------

def _as_finite_float(val: Any, name: str, default: float | None = None) -> float:
    if val is None:
        if default is not None:
            return default
        raise StemError(f"Parameter '{name}' is required.")
    if isinstance(val, bool) or not isinstance(val, (int, float)):
        raise StemError(f"Parameter '{name}' must be a number (booleans and strings are rejected).")
    f = float(val)
    if not math.isfinite(f):
        raise StemError(f"Parameter '{name}' must be finite.")
    return f


def simulate_experiment(
    experiment_type: str,
    params: dict[str, Any],
    student_prediction: str | None = None,
) -> StemSolution:
    """Deterministic, reproducible numerical simulation for the four approved showcase chapters."""
    if not isinstance(params, dict):
        raise StemError("Simulation parameters must be an object.")
    pred_note = f" Your prediction: '{student_prediction.strip()[:120]}'." if (student_prediction or "").strip() else ""

    if experiment_type == "physics_motion":
        u = _as_finite_float(params.get("u"), "u", 0.0)
        a = _as_finite_float(params.get("a"), "a", 0.0)
        t_max = _as_finite_float(params.get("t_max"), "t_max", 5.0)
        raw_steps = _as_finite_float(params.get("steps"), "steps", 5.0)
        n_steps = max(2, min(int(raw_steps), 20))
        if abs(u) > 1e5 or abs(a) > 1e4:
            raise StemError("Initial velocity u and acceleration a must stay within physical lab bounds.")
        if t_max <= 0 or t_max > 120:
            raise StemError("Simulation time t_max must be between 0 and 120 seconds.")
        series: list[dict[str, float]] = []
        for i in range(n_steps + 1):
            t = round((t_max * i) / n_steps, 4)
            v = round(u + a * t, 4)
            x = round(u * t + 0.5 * a * t * t, 4)
            series.append({"t": t, "x": x, "v": v})
        final = series[-1]
        trend = "accelerating" if a > 0 else ("decelerating" if a < 0 else "uniform velocity")
        ans = f"At t = {fmt_num(final['t'])} s: x = {fmt_num(final['x'])} m, v = {fmt_num(final['v'])} m/s ({trend})"
        spoken = (
            f"Motion simulation from 0 to {fmt_num(t_max)} seconds with initial velocity {fmt_num(u)} metres per second "
            f"and acceleration {fmt_num(a)} metres per second squared. Final position is {fmt_num(final['x'])} metres "
            f"and final velocity is {fmt_num(final['v'])} metres per second ({trend}).{pred_note}"
        )
        steps = [
            StemStep(1, "Model & parameters", f"x(t) = ut + 0.5at², v(t) = u + at; u={fmt_num(u)} m/s, a={fmt_num(a)} m/s², t_max={fmt_num(t_max)} s", "Standard Class XI uniform-acceleration kinematics."),
            StemStep(2, "Sampled trajectory", "; ".join(f"t={fmt_num(p['t'])}s → x={fmt_num(p['x'])}m, v={fmt_num(p['v'])}m/s" for p in series), f"{len(series)} reproducible time samples."),
            StemStep(3, "Interpretation", f"Motion type: {trend}.", f"Compare your predicted displacement/velocity against the deterministic result.{pred_note}"),
        ]
        return StemSolution(
            subject="physics",
            problem_type="experiment_physics_motion",
            answer=ans,
            unit="m, m/s",
            spoken_summary=spoken,
            steps=steps,
            data={"experiment_type": experiment_type, "series": series, "final": final, "trend": trend},
        )

    if experiment_type == "math_derivative_tangent":
        coeffs = params.get("coefficients")
        if not isinstance(coeffs, list) or not coeffs or len(coeffs) > 8:
            raise StemError("Provide 1 to 8 polynomial coefficients [c0, c1, c2, ...].")
        cs = [_as_finite_float(c, "coefficients[]") for c in coeffs]
        x_at = _as_finite_float(params.get("x_at"), "x_at", 1.0)
        x_min = _as_finite_float(params.get("x_min"), "x_min", x_at - 2.0)
        x_max = _as_finite_float(params.get("x_max"), "x_max", x_at + 2.0)
        if x_max <= x_min or (x_max - x_min) > 100:
            raise StemError("x_max must be greater than x_min with span at most 100.")
        deriv = [cs[p] * p for p in range(1, len(cs))] or [0.0]

        def eval_poly(p_cs: list[float], x_val: float) -> float:
            return sum(p_cs[p] * (x_val ** p) for p in range(len(p_cs)))

        n_steps = max(2, min(int(_as_finite_float(params.get("steps"), "steps", 4.0)), 20))
        series = []
        for i in range(n_steps + 1):
            xv = round(x_min + (x_max - x_min) * i / n_steps, 4)
            series.append({"x": xv, "fx": round(eval_poly(cs, xv), 4), "slope": round(eval_poly(deriv, xv), 4)})
        fx_at = eval_poly(cs, x_at)
        slope_at = eval_poly(deriv, x_at)
        behaviour = "increasing" if slope_at > 1e-9 else ("decreasing" if slope_at < -1e-9 else "stationary point")
        ans = f"At x = {fmt_num(x_at)}: f(x) = {fmt_num(fx_at)}, f'(x) = {fmt_num(slope_at)} ({behaviour})"
        spoken = (
            f"Derivative experiment at x equals {fmt_num(x_at)}. Function value is {fmt_num(fx_at)} "
            f"and tangent slope is {fmt_num(slope_at)}, so the function is {behaviour} there.{pred_note}"
        )
        return StemSolution(
            subject="mathematics",
            problem_type="experiment_math_derivative",
            answer=ans,
            unit=None,
            spoken_summary=spoken,
            steps=[
                StemStep(1, "Tangent point", f"x = {fmt_num(x_at)} → f(x) = {fmt_num(fx_at)}", "Evaluated deterministically from ascending coefficients."),
                StemStep(2, "Derivative slope", f"f'({fmt_num(x_at)}) = {fmt_num(slope_at)}", f"Local behaviour: {behaviour}."),
                StemStep(3, "Curve samples", "; ".join(f"x={fmt_num(p['x'])}: f={fmt_num(p['fx'])}, f'={fmt_num(p['slope'])}" for p in series), f"Sampled across [{fmt_num(x_min)}, {fmt_num(x_max)}]."),
            ],
            data={"experiment_type": experiment_type, "x_at": x_at, "fx_at": fx_at, "slope_at": slope_at, "behaviour": behaviour, "series": series},
        )

    if experiment_type == "chemistry_kinetics":
        raw_order = params.get("order", 1)
        if isinstance(raw_order, bool) or not isinstance(raw_order, int) or raw_order not in (0, 1):
            raise StemError("Only order 0 and order 1 kinetic models are supported.")
        order = raw_order
        k = _as_finite_float(params.get("rate_constant"), "rate_constant", 0.1)
        r0 = _as_finite_float(params.get("initial_conc"), "initial_conc", 1.0)
        t_max = _as_finite_float(params.get("t_max"), "t_max", 10.0)
        if k <= 0 or r0 <= 0 or t_max <= 0 or t_max > 1000:
            raise StemError("rate_constant, initial_conc, and t_max must be strictly positive (t_max <= 1000).")
        n_steps = max(2, min(int(_as_finite_float(params.get("steps"), "steps", 5.0)), 20))
        series = []
        for i in range(n_steps + 1):
            t = round((t_max * i) / n_steps, 4)
            conc = max(0.0, r0 - k * t) if order == 0 else r0 * math.exp(-k * t)
            series.append({"t": t, "concentration": round(conc, 4)})
        t_half = (r0 / (2 * k)) if order == 0 else (math.log(2) / k)
        final_c = series[-1]["concentration"]
        ans = f"Order {order}: t_1/2 = {fmt_num(t_half)} s, [R]({fmt_num(t_max)} s) = {fmt_num(final_c)} mol/L"
        spoken = (
            f"Chemical kinetics simulation for order {order} reaction with rate constant {fmt_num(k)} and "
            f"initial concentration {fmt_num(r0)} moles per litre. Half-life is {fmt_num(t_half)} seconds. "
            f"At {fmt_num(t_max)} seconds, remaining concentration is {fmt_num(final_c)} moles per litre.{pred_note}"
        )
        return StemSolution(
            subject="chemistry",
            problem_type="experiment_chemistry_kinetics",
            answer=ans,
            unit="mol/L, s",
            spoken_summary=spoken,
            steps=[
                StemStep(1, "Integrated rate law", "[R] = [R]0 - kt" if order == 0 else "[R] = [R]0 · e^(-kt)", f"Class XII Chemical Kinetics order {order} model."),
                StemStep(2, "Half-life", f"t_1/2 = {fmt_num(t_half)} s", "Exact formula: [R]0/(2k) for order 0, ln(2)/k for order 1."),
                StemStep(3, "Concentration profile", "; ".join(f"t={fmt_num(p['t'])}s → {fmt_num(p['concentration'])} mol/L" for p in series), f"{len(series)} time points."),
            ],
            data={"experiment_type": experiment_type, "order": order, "half_life": round(t_half, 4), "series": series},
        )

    if experiment_type == "biology_population":
        model = str(params.get("model", "exponential")).strip().lower()
        n0 = _as_finite_float(params.get("n0"), "n0", 10.0)
        r = _as_finite_float(params.get("r"), "r", 0.2)
        t_max = _as_finite_float(params.get("t_max"), "t_max", 5.0)
        k_cap = params.get("carrying_capacity")
        if model not in ("exponential", "logistic"):
            raise StemError("Population model must be 'exponential' or 'logistic'.")
        if n0 <= 0 or t_max <= 0 or t_max > 50:
            raise StemError("Initial population n0 and t_max (<= 50) must be positive.")
        if abs(r) > 2.0:
            raise StemError("Intrinsic growth rate r must be between -2 and 2.")
        if model == "logistic":
            cap = _as_finite_float(k_cap, "carrying_capacity")
            if cap <= 0:
                raise StemError("Logistic model requires positive carrying_capacity K.")
        else:
            cap = None
        n_steps = max(2, min(int(_as_finite_float(params.get("steps"), "steps", 5.0)), 20))
        series = []
        for i in range(n_steps + 1):
            t = round((t_max * i) / n_steps, 4)
            if model == "exponential":
                pop = n0 * math.exp(r * t)
            else:
                assert cap is not None
                pop = cap / (1.0 + ((cap - n0) / n0) * math.exp(-r * t))
            series.append({"t": t, "population": round(pop, 2)})
        final_n = series[-1]["population"]
        ans = f"{model.title()} model: N({fmt_num(t_max)}) = {fmt_num(final_n)}" + (f" (K = {fmt_num(cap)})" if cap else "")
        spoken = (
            f"Biology {model} population simulation starting from {fmt_num(n0)} with growth rate {fmt_num(r)}. "
            f"At time {fmt_num(t_max)}, population is {fmt_num(final_n)}."
            + (f" Carrying capacity K is {fmt_num(cap)}." if cap else "")
            + pred_note
        )
        return StemSolution(
            subject="biology",
            problem_type="experiment_biology_population",
            answer=ans,
            unit="individuals",
            spoken_summary=spoken,
            steps=[
                StemStep(1, "Growth model", "N(t) = N0 · e^(rt)" if model == "exponential" else "N(t) = K / (1 + ((K-N0)/N0)·e^(-rt))", "Class XII Organisms and Populations standard model."),
                StemStep(2, "Population timeline", "; ".join(f"t={fmt_num(p['t'])} → N={fmt_num(p['population'])}" for p in series), f"{len(series)} reproducible time samples."),
                StemStep(3, "Interpretation", f"Final N = {fmt_num(final_n)}" + (f" approaching K = {fmt_num(cap)}." if cap else " (unbounded exponential model)."), "Compare exponential vs logistic outcomes by changing model parameters."),
            ],
            data={"experiment_type": experiment_type, "model": model, "carrying_capacity": cap, "series": series},
        )

    raise StemError(f"Unsupported experiment_type: {experiment_type}")
