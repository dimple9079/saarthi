"""Shared deterministic STEM reasoning engine: structured solutions, formatting, and safe AST math.

Every solver produces a StemSolution with explicit step-by-step narration so blind students
can follow the exact derivation via screen reader or voice, with verified deterministic results
instead of unverified LLM text.
"""
from __future__ import annotations

import ast
import math
import operator
from dataclasses import asdict, dataclass, field
from typing import Any, Literal

SubjectKey = Literal["mathematics", "physics", "chemistry", "biology", "graph"]


class StemError(ValueError):
    """Raised when a STEM problem cannot be parsed or solved safely."""


@dataclass(frozen=True)
class StemStep:
    index: int
    label: str
    expression: str
    explanation: str


@dataclass(frozen=True)
class StemSolution:
    subject: SubjectKey
    problem_type: str
    answer: str
    unit: str | None
    spoken_summary: str
    steps: list[StemStep] = field(default_factory=list)
    data: dict[str, Any] = field(default_factory=dict)
    warnings: list[str] = field(default_factory=list)
    verified: bool = True
    source: str = "deterministic_solver"

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def fmt_num(value: float, digits: int = 4) -> str:
    if math.isnan(value) or math.isinf(value):
        raise StemError("Result is undefined or infinite.")
    rounded = round(value, digits)
    if abs(rounded - round(rounded)) < 1e-9:
        return str(int(round(rounded)))
    return f"{rounded:.{digits}f}".rstrip("0").rstrip(".")


_SAFE_BINOPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.Pow: operator.pow,
}
_SAFE_UNARY = {
    ast.UAdd: operator.pos,
    ast.USub: operator.neg,
}


def safe_eval_numeric(expr: str) -> float:
    """Safely evaluate a pure numeric expression via AST (never calls eval)."""
    cleaned = expr.strip().replace("^", "**")
    if not cleaned or len(cleaned) > 120:
        raise StemError("Expression must be between 1 and 120 characters.")
    try:
        tree = ast.parse(cleaned, mode="eval")
    except SyntaxError as exc:
        raise StemError("Invalid mathematical expression syntax.") from exc

    def _eval(node: ast.AST) -> float:
        if isinstance(node, ast.Expression):
            return _eval(node.body)
        if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)) and not isinstance(node.value, bool):
            return float(node.value)
        if isinstance(node, ast.UnaryOp) and type(node.op) in _SAFE_UNARY:
            return _SAFE_UNARY[type(node.op)](_eval(node.operand))
        if isinstance(node, ast.BinOp) and type(node.op) in _SAFE_BINOPS:
            left = _eval(node.left)
            right = _eval(node.right)
            if isinstance(node.op, ast.Pow) and abs(right) > 20:
                raise StemError("Exponent is too large to evaluate safely.")
            if isinstance(node.op, ast.Div) and abs(right) < 1e-15:
                raise StemError("Division by zero is undefined.")
            return float(_SAFE_BINOPS[type(node.op)](left, right))
        raise StemError("Only numeric constants and basic operators (+, -, *, /, ^) are allowed.")

    return _eval(tree)


def check_explanation_consistency(solution_answer: str, explanation: str) -> dict[str, Any]:
    """Deterministically verify that supplementary AI Teacher prose preserves key numeric values."""
    import re

    nums = list(dict.fromkeys(re.findall(r"-?\d+(?:\.\d+)?", solution_answer)))
    missing = [n for n in nums if n not in explanation]
    return {
        "consistent": len(missing) == 0,
        "expected_values": nums,
        "missing_values": missing,
    }
