"""Neuro-symbolic Voice Stepwise Math Scribe Checker.

Zero eval(), zero DB migrations, zero duplicate math/spoiler/TTS engines:
- Pure Python ast evaluation with strict operator whitelist.
- Reuses app.stem.math_speech for spoken step read-back.
- Reuses app.ai.socratic.hint_leaks_answer for zero-spoiler validation.
- Reuses app.ai.llm.get_provider and app.ai.teacher.is_degenerate.
"""
from __future__ import annotations

import ast
import math
import operator
import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.ai.llm import ChatMessage, LLMUnavailable, get_provider
from app.ai.socratic import hint_leaks_answer
from app.ai.teacher import is_degenerate
from app.stem.math_speech import MathSpeechError, parse_spoken_expression, to_spoken_text

ScribeLanguage = Literal["en", "hi", "hinglish", "mr"]
StepStatus = Literal["valid", "error", "needs_review"]
ErrorType = Literal["none", "sign_flip", "arithmetic_slip", "algebra_slip", "unparseable", "out_of_scope"]
OverallStatus = Literal["all_valid", "error_found", "needs_review"]

MAX_AST_NODES = 64
MAX_EXP = 12
TOL = 1e-3

_BIN_OPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.Pow: operator.pow,
}
_UNARY_OPS = {
    ast.UAdd: operator.pos,
    ast.USub: operator.neg,
}
_ADVANCED_RE = re.compile(r"\b(?:sin|cos|tan|cot|sec|csc|log|ln|lim|integral|diff|derivative|d/dx|sqrt)\b|∫|∑|√", re.I)

_SPOKEN_WORD_SUBS = (
    (r"\bdivided by\b", "/"),
    (r"\bmultiplied by\b", "*"),
    (r"\btimes\b", "*"),
    (r"\bplus\b", "+"),
    (r"\bminus\b", "-"),
    (r"\bequals\b", "="),
    (r"\bis equal to\b", "="),
    (r"\bsquared\b", "^2"),
    (r"\bcubed\b", "^3"),
    (r"\bhalf\b", "0.5"),
)


class ScribeCheckIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    problem_statement: str = Field(default="", max_length=400)
    steps: list[str] = Field(min_length=1, max_length=12)
    language: ScribeLanguage = "en"
    target_variable: str | None = Field(default=None, max_length=12)


class StepAuditOut(BaseModel):
    step_number: int
    raw_text: str
    spoken_text: str
    status: StepStatus
    error_type: ErrorType


class ScribeCheckOut(BaseModel):
    overall_status: OverallStatus
    first_error_step: int | None = None
    steps_audit: list[StepAuditOut]
    socratic_nudge: str
    verified_deterministically: bool


def normalize_math_input(raw: str) -> str:
    """Normalize messy student math input (implicit mult, unicode minus, spoken words)."""
    s = raw.strip()
    s = s.replace("−", "-").replace("–", "-").replace("×", "*").replace("÷", "/")
    s = s.replace("²", "^2").replace("³", "^3")
    low = s.lower()
    for pat, repl in _SPOKEN_WORD_SUBS:
        low = re.sub(pat, repl, low)
    # Implicit multiplication: 2x -> 2*x, 0.5at -> 0.5*a*t, 2(x+1) -> 2*(x+1), )x -> )*x
    low = re.sub(r"(\d)\s*([a-zA-Z(])", r"\1*\2", low)
    low = re.sub(r"(\))\s*([a-zA-Z0-9(])", r"\1*\2", low)
    low = re.sub(r"\b([a-zA-Z])([a-zA-Z])\b", lambda m: f"{m.group(1)}*{m.group(2)}", low)
    # Run once more for 3-letter chains like u*t or a*t after numeric prefix.
    low = re.sub(r"(\d\*[a-zA-Z])([a-zA-Z])\b", r"\1*\2", low)
    low = low.replace("^", "**")
    return low.strip()


def _safe_parse_ast(expr: str) -> ast.AST:
    tree = ast.parse(expr, mode="eval")
    if sum(1 for _ in ast.walk(tree)) > MAX_AST_NODES:
        raise ValueError("Expression too complex.")
    return tree


def _eval_numeric_node(node: ast.AST, env: dict[str, float]) -> float:
    if isinstance(node, ast.Expression):
        return _eval_numeric_node(node.body, env)
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)) and not isinstance(node.value, bool):
        return float(node.value)
    if isinstance(node, ast.Name):
        if node.id in env:
            return float(env[node.id])
        raise ValueError(f"Unknown variable: {node.id}")
    if isinstance(node, ast.UnaryOp) and type(node.op) in _UNARY_OPS:
        return _UNARY_OPS[type(node.op)](_eval_numeric_node(node.operand, env))
    if isinstance(node, ast.BinOp) and type(node.op) in _BIN_OPS:
        left = _eval_numeric_node(node.left, env)
        right = _eval_numeric_node(node.right, env)
        if isinstance(node.op, ast.Pow) and (abs(right) > MAX_EXP or (left < 0 and right != int(right))):
            raise ValueError("Exponent out of safe range.")
        if isinstance(node.op, ast.Div) and abs(right) < 1e-12:
            raise ValueError("Division by zero.")
        val = _BIN_OPS[type(node.op)](left, right)
        if not math.isfinite(val):
            raise ValueError("Non-finite result.")
        return float(val)
    raise ValueError(f"Unsupported AST node: {type(node).__name__}")


def _eval_linear(node: ast.AST, var: str) -> tuple[float, float]:
    """Return (coeff, const) representing coeff * var + const for a linear AST expression."""
    if isinstance(node, ast.Expression):
        return _eval_linear(node.body, var)
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)) and not isinstance(node.value, bool):
        return (0.0, float(node.value))
    if isinstance(node, ast.Name):
        if node.id == var:
            return (1.0, 0.0)
        raise ValueError(f"Unexpected variable: {node.id}")
    if isinstance(node, ast.UnaryOp):
        a, b = _eval_linear(node.operand, var)
        if isinstance(node.op, ast.UAdd):
            return (a, b)
        if isinstance(node.op, ast.USub):
            return (-a, -b)
        raise ValueError("Unsupported unary op.")
    if isinstance(node, ast.BinOp):
        la, lb = _eval_linear(node.left, var)
        ra, rb = _eval_linear(node.right, var)
        if isinstance(node.op, ast.Add):
            return (la + ra, lb + rb)
        if isinstance(node.op, ast.Sub):
            return (la - ra, lb - rb)
        if isinstance(node.op, ast.Mult):
            if abs(la) > 1e-12 and abs(ra) > 1e-12:
                raise ValueError("Nonlinear term.")
            return (la * rb + ra * lb, lb * rb)
        if isinstance(node.op, ast.Div):
            if abs(ra) > 1e-12 or abs(rb) < 1e-12:
                raise ValueError("Nonlinear or zero division.")
            return (la / rb, lb / rb)
    raise ValueError("Not a linear expression.")


def _collect_vars(expr: str) -> set[str]:
    tree = _safe_parse_ast(expr)
    return {n.id for n in ast.walk(tree) if isinstance(n, ast.Name)}


def _solve_linear_equation(lhs: str, rhs: str, var: str) -> tuple[float, float, float] | None:
    """Return (a, b, sol) where a*var = b and sol = b/a."""
    la, lb = _eval_linear(_safe_parse_ast(lhs), var)
    ra, rb = _eval_linear(_safe_parse_ast(rhs), var)
    a = la - ra
    b = rb - lb
    if abs(a) < 1e-12:
        return None
    return (a, b, b / a)


def _spoken_for_step(raw_text: str) -> str:
    """Reuse app.stem.math_speech for spoken read-back, falling back cleanly for compound lines."""
    clean = raw_text.strip()
    if "," in clean:
        parts = []
        for seg in clean.split(","):
            seg = seg.strip()
            if not seg:
                continue
            try:
                parts.append(to_spoken_text(parse_spoken_expression(seg)))
            except MathSpeechError:
                parts.append(seg.replace("=", " equals ").replace("^2", " squared").replace("^3", " cubed"))
        return "; ".join(parts)
    try:
        return to_spoken_text(parse_spoken_expression(clean))
    except MathSpeechError:
        return (
            clean.replace("−", "minus ")
            .replace("-", " minus ")
            .replace("+", " plus ")
            .replace("*", " times ")
            .replace("/", " divided by ")
            .replace("=", " equals ")
            .replace("^2", " squared")
            .replace("^3", " cubed")
            .strip()
        )


def _clean_screen_reader_text(text: str) -> str:
    s = re.sub(r"[*_#`]+", "", text).replace("$", "")
    s = s.replace("[", "(").replace("]", ")")
    return re.sub(r"\s{2,}", " ", s).strip()


def _fallback_nudge(language: ScribeLanguage, error_step: int | None, error_type: ErrorType) -> str:
    if error_step is None and error_type == "none":
        return {
            "en": "Every step checks out deterministically. Great careful work.",
            "hi": "आपके सभी चरण (steps) सही हैं। बहुत बढ़िया काम!",
            "hinglish": "Aapke saare steps bilkul sahi hain. Bahut badhiya!",
            "mr": "तुमच्या सर्व पायऱ्या (steps) बरोबर आहेत. खूप छान!",
        }[language]
    if error_type == "out_of_scope":
        return {
            "en": "This derivation uses symbolic steps outside the deterministic checker. Ask your teacher or AI Teacher to review it carefully.",
            "hi": "इस हल में ऐसे प्रतीकात्मक चरण (symbolic steps) हैं जो इस जांचकर्ता से बाहर हैं। कृपया अपने शिक्षक से समीक्षा कराएं।",
            "hinglish": "Is solution mein symbolic steps hain jo deterministic checker se bahar hain. Kripya teacher se review karwayein.",
            "mr": "या उकलीमध्ये प्रतीकात्मक पायऱ्या (symbolic steps) आहेत ज्या तपासणीच्या कक्षेबाहेर आहेत. कृपया शिक्षकांकडून तपासा.",
        }[language]
    if error_type == "sign_flip":
        return {
            "en": f"Check step {error_step}. When moving a term across the equals sign or combining directions, did the sign change correctly?",
            "hi": f"चरण {error_step} देखें। बराबर (equals) के चिह्न के दूसरी तरफ पद ले जाते समय क्या आपने चिह्न (sign) सही बदला है?",
            "hinglish": f"Step {error_step} check karein. Equals sign ke us paar term le jaate waqt kya sign sahi badla?",
            "mr": f"पायरी {error_step} तपासा. बरोबर (equals) चिन्हाच्या पलीकडे पद नेताना चिन्ह (sign) बरोबर बदलले आहे का?",
        }[language]
    return {
        "en": f"Check step {error_step}. Look closely at the arithmetic or substitution operation in that line and try recalculating it step by step.",
        "hi": f"चरण {error_step} देखें। इस पंक्ति में अंकगणित (arithmetic) या मान रखने (substitution) की प्रक्रिया को फिर से जांचें।",
        "hinglish": f"Step {error_step} check karein. Is line ki calculation ya substitution ko ek baar phir dhyaan se dekhein.",
        "mr": f"पायरी {error_step} तपासा. या ओळीतील अंकगणित (arithmetic) किंवा किंमत ठेवण्याची (substitution) पायरी पुन्हा तपासा.",
    }[language]


def _generate_nudge(
    *,
    language: ScribeLanguage,
    error_step: int,
    error_type: ErrorType,
    student_step_text: str,
    secret_numeric_answers: list[float],
) -> str:
    provider = get_provider(tier="fast")
    if provider.name == "none":
        return _fallback_nudge(language, error_step, error_type)
    lang_rule = {
        "en": "Reply in clear plain English.",
        "hi": "Reply in simple Hindi (Devanagari). Give English terms in round parentheses like चिह्न (sign). NEVER use square brackets.",
        "hinglish": "Reply in Hinglish (Hindi in Roman script mixed with English math terms).",
        "mr": "Reply in simple Marathi (Devanagari). Give English terms in round parentheses like चिन्ह (sign). NEVER use square brackets.",
    }[language]
    sys_prompt = (
        "You are SAARTHI's zero-spoiler Socratic math scribe tutor for blind students. "
        "Give ONE short spoken nudge (max 45 words, plain text ONLY, NO markdown, NO LaTeX, NO square brackets). "
        "NEVER reveal the corrected number, the final answer, or say 'the answer is'. "
        "Ask one guiding question about the error type in the failing step. "
        f"{lang_rule}"
    )
    user_prompt = (
        f"Failing step number: {error_step}\n"
        f"Error category: {error_type}\n"
        f"Student wrote: {student_step_text[:160]}"
    )
    try:
        raw = provider.complete([ChatMessage("system", sys_prompt), ChatMessage("user", user_prompt)], max_tokens=110)
    except LLMUnavailable:
        return _fallback_nudge(language, error_step, error_type)
    cleaned = _clean_screen_reader_text(raw)
    if not cleaned or is_degenerate(cleaned):
        return _fallback_nudge(language, error_step, error_type)
    for secret in secret_numeric_answers:
        if hint_leaks_answer(cleaned, numeric_answer=secret):
            return _fallback_nudge(language, error_step, error_type)
    if hint_leaks_answer(cleaned):
        return _fallback_nudge(language, error_step, error_type)
    return cleaned


def _detect_sign_flip(prev_lhs: str, prev_rhs: str, curr_lhs: str, curr_rhs: str, var: str) -> bool:
    """Detect whether moving a constant/term without flipping its sign explains the student's wrong step."""
    p = _solve_linear_equation(prev_lhs, prev_rhs, var)
    c = _solve_linear_equation(curr_lhs, curr_rhs, var)
    if not p or not c:
        return False
    pla, plb = _eval_linear(_safe_parse_ast(prev_lhs), var)
    pra, prb = _eval_linear(_safe_parse_ast(prev_rhs), var)
    cla, clb = _eval_linear(_safe_parse_ast(curr_lhs), var)
    cra, crb = _eval_linear(_safe_parse_ast(curr_rhs), var)
    # Typical sign flip: moving +6 to RHS gives 14 + 6 instead of 14 - 6 (i.e. prb + plb == crb).
    if abs(c[0] - p[0]) < TOL and abs(clb) < TOL and abs((prb + plb) - crb) < TOL and abs(plb) > TOL:
        return True
    # Flipping sign of variable term moved across equals sign.
    if abs((pla + pra) - (cla + cra)) < TOL and abs(pra) > TOL:
        return True
    return False


def check_derivation_steps(data: ScribeCheckIn) -> ScribeCheckOut:
    """Deterministically verify linear equation chains and variable-substitution chains."""
    audit: list[StepAuditOut] = []
    env: dict[str, float] = {}
    prev_eq: tuple[str, str, str, float] | None = None  # (lhs, rhs, var, sol)
    first_error: int | None = None
    first_error_type: ErrorType = "none"
    first_error_text = ""
    secrets: list[float] = []
    any_needs_review = False

    for idx, raw in enumerate(data.steps, start=1):
        raw_clean = raw.strip()
        spoken = _spoken_for_step(raw_clean)
        if not raw_clean:
            audit.append(StepAuditOut(step_number=idx, raw_text=raw_clean, spoken_text="", status="error", error_type="unparseable"))
            if first_error is None:
                first_error, first_error_type, first_error_text = idx, "unparseable", raw_clean
            continue

        if _ADVANCED_RE.search(raw_clean):
            any_needs_review = True
            audit.append(StepAuditOut(step_number=idx, raw_text=raw_clean, spoken_text=spoken, status="needs_review", error_type="out_of_scope"))
            continue

        # Handle comma-separated variable assignments (e.g. "u = 0, a = 4, t = 5").
        if "," in raw_clean:
            ok_assign = True
            for seg in raw_clean.split(","):
                seg = seg.strip()
                if not seg or "=" not in seg:
                    ok_assign = False
                    break
                lhs_s, rhs_s = seg.split("=", 1)
                lhs_n = normalize_math_input(lhs_s)
                rhs_n = normalize_math_input(rhs_s)
                if not re.fullmatch(r"[a-zA-Z_][a-zA-Z0-9_]*", lhs_n):
                    ok_assign = False
                    break
                try:
                    val = _eval_numeric_node(_safe_parse_ast(rhs_n), env)
                except ValueError:
                    ok_assign = False
                    break
                env[lhs_n] = val
            if ok_assign:
                audit.append(StepAuditOut(step_number=idx, raw_text=raw_clean, spoken_text=spoken, status="valid", error_type="none"))
            else:
                any_needs_review = True
                audit.append(StepAuditOut(step_number=idx, raw_text=raw_clean, spoken_text=spoken, status="needs_review", error_type="unparseable"))
            continue

        if "=" not in raw_clean:
            audit.append(StepAuditOut(step_number=idx, raw_text=raw_clean, spoken_text=spoken, status="needs_review", error_type="unparseable"))
            any_needs_review = True
            continue

        eq_parts = [normalize_math_input(p) for p in raw_clean.split("=")]

        # Mode B: Formula / substitution chain with 2+ equals (e.g., "s = u*t + 0.5*a*t^2 = 40").
        if len(eq_parts) >= 3:
            target_name, expr_part, claimed_part = eq_parts[0], eq_parts[1], eq_parts[-1]
            try:
                expected = _eval_numeric_node(_safe_parse_ast(expr_part), env)
                claimed = _eval_numeric_node(_safe_parse_ast(claimed_part), env)
            except ValueError:
                any_needs_review = True
                audit.append(StepAuditOut(step_number=idx, raw_text=raw_clean, spoken_text=spoken, status="needs_review", error_type="unparseable"))
                continue
            if abs(expected - claimed) <= TOL:
                if re.fullmatch(r"[a-zA-Z_][a-zA-Z0-9_]*", target_name):
                    env[target_name] = expected
                audit.append(StepAuditOut(step_number=idx, raw_text=raw_clean, spoken_text=spoken, status="valid", error_type="none"))
            else:
                err_t: ErrorType = "sign_flip" if abs(expected + claimed) <= TOL and abs(expected) > TOL else "arithmetic_slip"
                audit.append(StepAuditOut(step_number=idx, raw_text=raw_clean, spoken_text=spoken, status="error", error_type=err_t))
                if first_error is None:
                    first_error, first_error_type, first_error_text = idx, err_t, raw_clean
                    secrets.append(expected)
            continue

        # Single "=" step: either pure assignment (into env) OR linear equation chain.
        lhs_n, rhs_n = eq_parts[0], eq_parts[1]
        if re.fullmatch(r"[a-zA-Z_][a-zA-Z0-9_]*", lhs_n) and prev_eq is None:
            try:
                val = _eval_numeric_node(_safe_parse_ast(rhs_n), env)
                env[lhs_n] = val
                audit.append(StepAuditOut(step_number=idx, raw_text=raw_clean, spoken_text=spoken, status="valid", error_type="none"))
                continue
            except ValueError:
                pass

        try:
            vars_found = (_collect_vars(lhs_n) | _collect_vars(rhs_n)) - set(env.keys())
        except ValueError:
            any_needs_review = True
            audit.append(StepAuditOut(step_number=idx, raw_text=raw_clean, spoken_text=spoken, status="needs_review", error_type="unparseable"))
            continue

        var = data.target_variable if (data.target_variable and data.target_variable in vars_found) else (sorted(vars_found)[0] if len(vars_found) == 1 else None)
        if var is None:
            # Pure numeric identity check (e.g., "40 = 50").
            try:
                lv = _eval_numeric_node(_safe_parse_ast(lhs_n), env)
                rv = _eval_numeric_node(_safe_parse_ast(rhs_n), env)
                if abs(lv - rv) <= TOL:
                    audit.append(StepAuditOut(step_number=idx, raw_text=raw_clean, spoken_text=spoken, status="valid", error_type="none"))
                else:
                    err_t = "sign_flip" if abs(lv + rv) <= TOL else "arithmetic_slip"
                    audit.append(StepAuditOut(step_number=idx, raw_text=raw_clean, spoken_text=spoken, status="error", error_type=err_t))
                    if first_error is None:
                        first_error, first_error_type, first_error_text = idx, err_t, raw_clean
                        secrets.append(lv)
            except ValueError:
                any_needs_review = True
                audit.append(StepAuditOut(step_number=idx, raw_text=raw_clean, spoken_text=spoken, status="needs_review", error_type="out_of_scope"))
            continue

        solved = _solve_linear_equation(lhs_n, rhs_n, var)
        if solved is None:
            any_needs_review = True
            audit.append(StepAuditOut(step_number=idx, raw_text=raw_clean, spoken_text=spoken, status="needs_review", error_type="out_of_scope"))
            continue
        a_val, b_val, sol_val = solved
        if prev_eq is None:
            prev_eq = (lhs_n, rhs_n, var, sol_val)
            audit.append(StepAuditOut(step_number=idx, raw_text=raw_clean, spoken_text=spoken, status="valid", error_type="none"))
            continue

        prev_lhs, prev_rhs, prev_var, prev_sol = prev_eq
        if prev_var != var:
            any_needs_review = True
            audit.append(StepAuditOut(step_number=idx, raw_text=raw_clean, spoken_text=spoken, status="needs_review", error_type="out_of_scope"))
            continue
        if abs(sol_val - prev_sol) <= TOL:
            prev_eq = (lhs_n, rhs_n, var, sol_val)
            audit.append(StepAuditOut(step_number=idx, raw_text=raw_clean, spoken_text=spoken, status="valid", error_type="none"))
        else:
            is_sign = _detect_sign_flip(prev_lhs, prev_rhs, lhs_n, rhs_n, var)
            err_t = "sign_flip" if is_sign else "arithmetic_slip"
            audit.append(StepAuditOut(step_number=idx, raw_text=raw_clean, spoken_text=spoken, status="error", error_type=err_t))
            if first_error is None:
                first_error, first_error_type, first_error_text = idx, err_t, raw_clean
                # Secret values that MUST NOT leak: the true intermediate RHS and the final solution.
                pa, pb, _ = _solve_linear_equation(prev_lhs, prev_rhs, var) or (1.0, 0.0, prev_sol)
                secrets.append(prev_sol)
                if abs(pa) > TOL:
                    secrets.append(pb / pa * a_val)

    if first_error is not None:
        nudge = _generate_nudge(
            language=data.language,
            error_step=first_error,
            error_type=first_error_type,
            student_step_text=first_error_text,
            secret_numeric_answers=secrets,
        )
        return ScribeCheckOut(
            overall_status="error_found",
            first_error_step=first_error,
            steps_audit=audit,
            socratic_nudge=nudge,
            verified_deterministically=True,
        )
    if any_needs_review:
        return ScribeCheckOut(
            overall_status="needs_review",
            first_error_step=None,
            steps_audit=audit,
            socratic_nudge=_fallback_nudge(data.language, None, "out_of_scope"),
            verified_deterministically=False,
        )
    return ScribeCheckOut(
        overall_status="all_valid",
        first_error_step=None,
        steps_audit=audit,
        socratic_nudge=_fallback_nudge(data.language, None, "none"),
        verified_deterministically=True,
    )
