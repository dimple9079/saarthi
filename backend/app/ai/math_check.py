"""Deterministic, safe arithmetic verification for AI Teacher answers.

Uses Python's ast module with a strict operator whitelist (no eval, no exec, no external deps).
Checks explicit numeric equalities (e.g. "-5 - 15 = -20", "10 / 2 = 5", "2^3 = 8") in generated
answers so an incorrect intermediate or final calculation is never presented as verified.
"""
import ast
import math
import operator
import re
from dataclasses import dataclass, field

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
MAX_EXP = 12
MAX_NODE_COUNT = 32
REL_TOL = 1e-3
ABS_TOL = 1e-3

# Match simple numeric equality claims like "-5 - 15 = -20" or "2 * (3 + 4) = 14".
# Requires at least one arithmetic operator on the left side so plain variable assignments
# or "a = 5" are ignored.
_NUM_EXPR = r"[-−+]?\s*(?:\(\s*)?\d+(?:\.\d+)?(?:\s*[+\-−*/^×÷]\s*\(?\s*[-−+]?\s*\d+(?:\.\d+)?\s*\)?)+"
_EQUALITY_RE = re.compile(
    rf"(?<![A-Za-z_])({_NUM_EXPR})\s*=\s*([-−+]?\s*\d+(?:\.\d+)?)(?![A-Za-z0-9_]*[=^*/+\-−])"
)


@dataclass
class MathCheckResult:
    checked: int = 0
    discrepancies: list[str] = field(default_factory=list)


def _normalise_expr(raw: str) -> str:
    return (
        raw.replace("−", "-")
        .replace("×", "*")
        .replace("÷", "/")
        .replace("^", "**")
        .strip()
    )


def _eval_node(node: ast.AST) -> float:
    if isinstance(node, ast.Expression):
        return _eval_node(node.body)
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)) and not isinstance(node.value, bool):
        return float(node.value)
    if isinstance(node, ast.UnaryOp) and type(node.op) in _UNARY_OPS:
        return _UNARY_OPS[type(node.op)](_eval_node(node.operand))
    if isinstance(node, ast.BinOp) and type(node.op) in _BIN_OPS:
        left = _eval_node(node.left)
        right = _eval_node(node.right)
        if isinstance(node.op, ast.Pow) and (abs(right) > MAX_EXP or (left < 0 and right != int(right))):
            raise ValueError("Exponent out of safe range")
        if isinstance(node.op, ast.Div) and abs(right) < 1e-12:
            raise ValueError("Division by zero")
        result = _BIN_OPS[type(node.op)](left, right)
        if not math.isfinite(result):
            raise ValueError("Non-finite result")
        return float(result)
    raise ValueError(f"Disallowed AST node: {type(node).__name__}")


def safe_eval_arithmetic(expr: str) -> float | None:
    """Safely evaluate a pure arithmetic expression, or return None if invalid/unsafe."""
    norm = _normalise_expr(expr)
    if not norm or len(norm) > 100:
        return None
    try:
        tree = ast.parse(norm, mode="eval")
        if sum(1 for _ in ast.walk(tree)) > MAX_NODE_COUNT:
            return None
        return _eval_node(tree)
    except (SyntaxError, ValueError, ZeroDivisionError, OverflowError):
        return None


def verify_calculations(text: str) -> MathCheckResult:
    """Verify explicit numeric equality claims in an explanation."""
    result = MathCheckResult()
    if not text or "=" not in text:
        return result
    for m in _EQUALITY_RE.finditer(text):
        lhs_raw, rhs_raw = m.group(1), m.group(2)
        lhs_val = safe_eval_arithmetic(lhs_raw)
        rhs_val = safe_eval_arithmetic(rhs_raw)
        if lhs_val is None or rhs_val is None:
            continue
        result.checked += 1
        if not math.isclose(lhs_val, rhs_val, rel_tol=REL_TOL, abs_tol=ABS_TOL):
            result.discrepancies.append(f"{lhs_raw.strip()} = {rhs_raw.strip()} (computed {lhs_val:g})")
    return result
