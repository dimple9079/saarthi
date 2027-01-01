"""Deterministic subject-specialist STEM solvers for SAARTHI (Math, Physics, Chemistry, Biology, Graph)."""
from __future__ import annotations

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
    poly_str = _fmt_poly(coefficients)
    deriv_str = _fmt_poly(deriv)
    steps = [
        StemStep(1, "Original function", f"f(x) = {poly_str}", "Coefficients are in ascending powers of x."),
        StemStep(2, "Power rule", f"f'(x) = {deriv_str}", "Apply d/dx (a·x^n) = n·a·x^(n-1) to each term."),
    ]
    data: dict[str, Any] = {"derivative_coefficients": deriv, "derivative": deriv_str}
    if evaluate_at is not None:
        val = sum(deriv[p] * (evaluate_at ** p) for p in range(len(deriv)))
        steps.append(StemStep(3, "Evaluate slope", f"f'({fmt_num(evaluate_at)}) = {fmt_num(val)}", f"Substitute x = {fmt_num(evaluate_at)} into f'(x)."))
        data["slope_at"] = evaluate_at
        data["slope_value"] = val
        return StemSolution(
            subject="mathematics",
            problem_type="polynomial_derivative",
            answer=f"f'(x) = {deriv_str}; f'({fmt_num(evaluate_at)}) = {fmt_num(val)}",
            unit=None,
            spoken_summary=f"The derivative is {deriv_str}. At x equals {fmt_num(evaluate_at)}, the slope is {fmt_num(val)}.",
            steps=steps,
            data=data,
        )
    return StemSolution(
        subject="mathematics",
        problem_type="polynomial_derivative",
        answer=f"f'(x) = {deriv_str}",
        unit=None,
        spoken_summary=f"The derivative of {poly_str} is {deriv_str}.",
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
