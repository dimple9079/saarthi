"""Safe speech-to-mathematics parsing for SAARTHI.

This module deliberately does not use eval or ask an LLM to grade mathematics.
It converts a constrained spoken expression into a small validated AST. Ambiguous
or unsupported speech is rejected so the UI can ask the learner to repeat it.
"""
from __future__ import annotations

from dataclasses import dataclass
from html import escape
import re


@dataclass(frozen=True)
class Node:
    kind: str
    value: str | None = None
    left: "Node | None" = None
    right: "Node | None" = None


class MathSpeechError(ValueError):
    """The spoken expression is ambiguous, incomplete, or outside the supported grammar."""


_WORDS = {
    "zero": "0", "one": "1", "two": "2", "three": "3", "four": "4",
    "five": "5", "six": "6", "seven": "7", "eight": "8", "nine": "9",
    "ten": "10", "eleven": "11", "twelve": "12", "thirteen": "13",
    "fourteen": "14", "fifteen": "15", "sixteen": "16", "seventeen": "17",
    "eighteen": "18", "nineteen": "19", "twenty": "20",
}
_REPLACEMENTS = (
    (r"\bopen bracket\b", "("), (r"\bopen parenthesis\b", "("),
    (r"\bclose bracket\b", ")"), (r"\bclose parenthesis\b", ")"),
    (r"\bdivided by\b", "/"), (r"\bdivide by\b", "/"),
    (r"\bmultiplied by\b", "*"), (r"\btimes\b", "*"),
    (r"\binto\b", "*"), (r"\bplus\b", "+"),
    (r"\bminus\b", "-"), (r"\bnegative\b", "NEG"),
    (r"\bto the power of\b", "^"), (r"\bpower of\b", "^"),
    (r"\bequals\b", "="), (r"\bis equal to\b", "="),
    (r"\bsquared\b", "^ 2"), (r"\bsquare\b", "^ 2"),
    (r"\bcubed\b", "^ 3"), (r"\bcube\b", "^ 3"),
)
_TOKEN = re.compile(r"\s*(?:(\d+(?:\.\d+)?)|([a-zA-Z][a-zA-Z0-9_]*)|([()+\-*/^=]))")


def _normalise(text: str) -> str:
    value = text.strip().lower()
    if not value or len(value) > 240:
        raise MathSpeechError("Please say a mathematical expression of at most 240 characters.")
    for pattern, replacement in _REPLACEMENTS:
        value = re.sub(pattern, replacement, value)
    for word, digit in _WORDS.items():
        value = re.sub(rf"\b{word}\b", digit, value)
    value = re.sub(r"\b(\d+)\s+point\s+(\d+)\b", r"\1.\2", value)
    return value


def _tokens(text: str) -> list[str]:
    value = _normalise(text)
    tokens: list[str] = []
    pos = 0
    while pos < len(value):
        match = _TOKEN.match(value, pos)
        if not match:
            if value[pos:].strip() == "":
                break
            raise MathSpeechError(f"I could not interpret '{value[pos:pos + 18].strip()}'. Please repeat that part.")
        tokens.append(match.group(1) or match.group(2) or match.group(3))
        pos = match.end()
    if not tokens or len(tokens) > 80:
        raise MathSpeechError("The expression is empty or too long.")
    return tokens


class _Parser:
    def __init__(self, tokens: list[str]):
        self.tokens = tokens
        self.i = 0

    def peek(self) -> str | None:
        return self.tokens[self.i] if self.i < len(self.tokens) else None

    def take(self) -> str:
        token = self.peek()
        if token is None:
            raise MathSpeechError("The expression ended unexpectedly.")
        self.i += 1
        return token

    def parse(self) -> Node:
        node = self.expression()
        if self.peek() == "=":
            self.take()
            rhs = self.expression()
            node = Node("binary", "=", node, rhs)
        if self.peek() == ")":
            raise MathSpeechError("There is an extra closing bracket.")
        if self.peek() is not None:
            raise MathSpeechError(f"Unexpected '{self.peek()}'. Say 'times' for multiplication and use brackets explicitly.")
        return node

    def expression(self) -> Node:
        node = self.term()
        while self.peek() in ("+", "-"):
            op = self.take()
            node = Node("binary", op, node, self.term())
        return node

    def term(self) -> Node:
        node = self.power()
        while self.peek() in ("*", "/"):
            op = self.take()
            node = Node("binary", op, node, self.power())
        return node

    def power(self) -> Node:
        node = self.unary()
        if self.peek() == "^":
            self.take()
            node = Node("binary", "^", node, self.power())
        return node

    def unary(self) -> Node:
        if self.peek() in ("+", "-", "NEG"):
            op = self.take()
            return Node("unary", "-" if op in ("-", "NEG") else "+", self.unary())
        return self.atom()

    def atom(self) -> Node:
        token = self.take()
        if token == "(":
            node = self.expression()
            if self.peek() != ")":
                raise MathSpeechError("A closing bracket is missing.")
            self.take()
            return node
        if token == ")":
            raise MathSpeechError("There is an extra closing bracket.")
        if token in ("+", "-", "*", "/", "^", "="):
            raise MathSpeechError(f"'{token}' needs a value before it.")
        if re.fullmatch(r"\d+(?:\.\d+)?", token):
            return Node("number", token)
        if re.fullmatch(r"[a-zA-Z][a-zA-Z0-9_]*", token):
            return Node("symbol", token)
        raise MathSpeechError("Unsupported mathematical term.")


def parse_spoken_expression(text: str) -> Node:
    """Parse a constrained spoken arithmetic expression into a safe AST."""
    return _Parser(_tokens(text)).parse()


def to_plain_text(node: Node) -> str:
    if node.kind in ("number", "symbol"):
        return node.value or ""
    if node.kind == "unary":
        return f"{node.value}{to_plain_text(node.left)}"
    if node.kind == "binary":
        return f"({to_plain_text(node.left)} {node.value} {to_plain_text(node.right)})"
    raise MathSpeechError("Unknown expression node.")


def to_spoken_text(node: Node) -> str:
    if node.kind == "number":
        return node.value or ""
    if node.kind == "symbol":
        return f"variable {node.value}"
    if node.kind == "unary":
        return f"negative {to_spoken_text(node.left)}" if node.value == "-" else f"positive {to_spoken_text(node.left)}"
    if node.kind == "binary":
        words = {"+": "plus", "-": "minus", "*": "times", "/": "divided by", "^": "to the power of", "=": "equals"}
        return f"{to_spoken_text(node.left)}, {words[node.value]}, {to_spoken_text(node.right)}"
    raise MathSpeechError("Unknown expression node.")


def to_mathml(node: Node) -> str:
    """Return a small Presentation MathML fragment; all text is XML-escaped."""
    if node.kind == "number":
        return f"<mn>{escape(node.value or '')}</mn>"
    if node.kind == "symbol":
        return f"<mi>{escape(node.value or '')}</mi>"
    if node.kind == "unary":
        return f"<mrow><mo>{escape(node.value or '')}</mo>{to_mathml(node.left)}</mrow>"
    if node.kind == "binary":
        if node.value == "^":
            return f"<msup>{to_mathml(node.left)}{to_mathml(node.right)}</msup>"
        op = {"*": "×", "/": "÷", "=": "="}.get(node.value, node.value or "")
        if node.value == "/":
            return f"<mfrac>{to_mathml(node.left)}{to_mathml(node.right)}</mfrac>"
        return f"<mrow>{to_mathml(node.left)}<mo>{escape(op)}</mo>{to_mathml(node.right)}</mrow>"
    raise MathSpeechError("Unknown expression node.")


def expression_result(text: str) -> dict[str, str]:
    """Convenience response payload for a voice UI; caller must ask learner to confirm it."""
    ast = parse_spoken_expression(text)
    return {
        "notation": to_plain_text(ast),
        "spoken": to_spoken_text(ast),
        "mathml": f'<math xmlns="http://www.w3.org/1998/Math/MathML">{to_mathml(ast)}</math>',
        "confirmation_required": "true",
    }
