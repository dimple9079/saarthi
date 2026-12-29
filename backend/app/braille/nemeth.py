"""EXPERIMENTAL Nemeth Code translator for the limited notation used in SAARTHI's showcase lessons.

Why: the Standard Bharati Braille Codes (NIEPVD, 2025) state that the prevailing Nemeth Code and
its rules apply to mathematics and science, and the Braille Mathematics Code for India is a
condensed Nemeth code. liblouis 3.36's Nemeth text table (en-us-mathtext) mistranslates
superscripts and fractions, so it cannot be used.

Scope: ONLY the constructs listed below. Any other character is reported as unsupported and shown
as a full cell ⠿ so that nothing is silently dropped. This translator has NOT been checked by a
certified Nemeth transcriber; output must be treated as a draft.

Rules implemented (The Nemeth Braille Code for Mathematics and Science Notation, 1972 revision):
- numerals use lower-cell digits ⠂⠆⠒⠲⠢⠖⠶⠦⠔⠴, decimal point ⠨
- numeric indicator ⠼ before a numeral at the start of an expression, after a space, or after a
  minus sign that itself starts the expression or follows a space
- capital ⠠; Greek lowercase rho ⠨⠗ and capital delta ⠨⠠⠙
- operation signs unspaced: plus ⠬, minus ⠤, times ⠈⠡, slash ⠸⠌
- comparison signs spaced on both sides: equals ⠨⠅, right arrow ⠫⠕
- grouping: ( ⠷ ) ⠾ [ ⠈⠷ ] ⠈⠾, vertical bar ⠳
- superscript ⠘ (degree is superscript ⠨⠡), letter subscript ⠰, return to baseline ⠐ before a
  following symbol other than a space or punctuation
- a numeric subscript directly on a letter is written without a subscript indicator (x₂ = ⠭⠆); letter subscripts use ⠰
- simple fraction ½ = ⠹⠂⠌⠆⠼
- bar directly over a letter: multipurpose ⠐, letter, directly-over ⠣, bar ⠱, termination ⠻
- punctuation after math: punctuation indicator ⠸ then the mark (⠸⠲ period, ⠸⠆ semicolon)
- in a UEB document the expression is enclosed in the Nemeth switch indicators ⠸⠩ ... ⠸⠱
  (BANA, Guidance for Transcription Using the Nemeth Code within UEB Contexts)
"""
from app.braille.cells import BLANK, LETTERS, cell

DIGITS = {d: cell(p) for d, p in zip("1234567890", ["2", "23", "25", "256", "26", "235", "2356", "236", "35", "356"])}
NUM = cell("3456")
CAP = cell("6")
DECIMAL = cell("46")
SUPER = cell("45")
SUBSCR = cell("56")
BASE = cell("5")
OPEN_NEMETH = cell("456") + cell("146")
CLOSE_NEMETH = cell("456") + cell("156")

OPERATION = {"+": cell("346"), "−": cell("36"), "-": cell("36"), "×": cell("4") + cell("16"), "/": cell("456") + cell("34")}
COMPARISON = {"=": cell("46") + cell("13"), "→": cell("1246") + cell("135")}
GROUPING = {"(": cell("12356"), ")": cell("23456"), "[": cell("4") + cell("12356"), "]": cell("4") + cell("23456"), "|": cell("1256")}
PUNCT = {";": cell("456") + cell("23"), ".": cell("456") + cell("256"), ",": cell("6"), ":": cell("456") + cell("25")}
PRIME = cell("3")  # Nemeth prime/apostrophe: dot 3, unspaced from its quantity.
GREEK = {"Δ": cell("46") + cell("6") + cell("145"), "ρ": cell("46") + cell(LETTERS["r"])}
FRACTIONS = {"½": cell("1456") + DIGITS["1"] + cell("34") + DIGITS["2"] + cell("3456")}
SUP = {"²": "2", "³": "3", "¹": "1", "⁺": "+", "⁻": "−", "ⁿ": "n", "°": "°"}
SUB = {"₁": "1", "₂": "2", "₃": "3", "ⱼ": "j", "ₛ": "s", "ₚ": "p"}
MACRON = "\u0304"
PRECOMPOSED_MACRON = {"ā": "a"}
UNKNOWN = cell("123456")


def _letter(ch: str) -> str:
    return (CAP + cell(LETTERS[ch.lower()])) if ch.isupper() else cell(LETTERS[ch])


def _level_content(chars: str) -> str:
    out = []
    for c in chars:
        if c.isdigit():
            out.append(DIGITS[c])
        elif c == "+":
            out.append(OPERATION["+"])
        elif c == "−":
            out.append(OPERATION["−"])
        elif c == "°":
            out.append(cell("46") + cell("16"))
        else:
            out.append(_letter(c))
    return "".join(out)


def translate(expr: str, switch: bool = True) -> tuple[str, list[str]]:
    """Return (unicode braille, unsupported characters)."""
    out: list[str] = []
    unsupported: list[str] = []
    s = " ".join(expr.split())  # collapse runs of spaces
    n = len(s)
    i = 0
    level = "base"  # base | super | sub

    def at_boundary() -> bool:
        return not out or out[-1] == BLANK

    def end_level(next_ch: str) -> None:
        nonlocal level
        if level != "base":
            if next_ch and next_ch != " " and next_ch not in PUNCT:
                out.append(BASE)
            level = "base"

    while i < n:
        ch = s[i]
        if ch == "^" and i + 1 < n and s[i + 1] == "(":
            out.append(SUPER)
            level = "super"
            i += 1
            continue
        if ch in SUP:
            j = i
            while j < n and s[j] in SUP:
                j += 1
            out.append(SUPER + _level_content("".join(SUP[c] for c in s[i:j])))
            level = "super"
            i = j
            end_level(s[i] if i < n else "")
            continue
        if ch in SUB:
            j = i
            while j < n and s[j] in SUB:
                j += 1
            content = "".join(SUB[c] for c in s[i:j])
            prev = s[i - 1] if i > 0 else ""
            if content.isdigit() and prev.isalpha():
                out.append("".join(DIGITS[d] for d in content))  # numeric subscript on a letter
            else:
                out.append(SUBSCR + _level_content(content))
                level = "sub"
            i = j
            end_level(s[i] if i < n else "")
            continue
        if ch == " ":
            prev = s[i - 1] if i > 0 else ""
            nxt = s[i + 1] if i + 1 < n else ""
            # Print spaces around operation signs are not brailled in Nemeth.
            if prev in OPERATION or nxt in OPERATION:
                i += 1
                continue
            if out and out[-1] != BLANK:
                out.append(BLANK)
            i += 1
            continue
        if ch in COMPARISON:
            if out and out[-1] != BLANK:
                out.append(BLANK)
            out.append(COMPARISON[ch])
            out.append(BLANK)
            i += 1
            while i < n and s[i] == " ":
                i += 1
            continue
        if ch.isdigit() or (ch == "." and i + 1 < n and s[i + 1].isdigit()):
            j = i
            while j < n and (s[j].isdigit() or (s[j] == "." and j + 1 < n and s[j + 1].isdigit())):
                j += 1
            minus_lead = (
                bool(out) and out[-1] == OPERATION["−"] and (len(out) == 1 or out[-2] == BLANK)
            )
            if at_boundary() or minus_lead:
                out.append(NUM)
            out.append("".join(DECIMAL if c == "." else DIGITS[c] for c in s[i:j]))
            i = j
            continue
        if ch in OPERATION:
            out.append(OPERATION[ch])
            i += 1
            continue
        if ch in GROUPING:
            if ch == "|" and i + 1 < n and s[i + 1] == "|":
                out.append(GROUPING["|"] * 2)
                i += 2
                continue
            out.append(GROUPING[ch])
            i += 1
            if ch == ")" and level == "super":
                end_level(s[i] if i < n else "")
            continue
        if ch in ("'", "′"):
            out.append(PRIME)
            i += 1
            continue
        if ch in PUNCT:
            out.append(PUNCT[ch])
            i += 1
            continue
        if ch in GREEK:
            out.append(GREEK[ch])
            i += 1
            continue
        if ch in FRACTIONS:
            out.append(FRACTIONS[ch])
            i += 1
            continue
        if ch in PRECOMPOSED_MACRON or (ch.isascii() and ch.isalpha() and i + 1 < n and s[i + 1] == MACRON):
            base = PRECOMPOSED_MACRON.get(ch, ch)
            out.append(cell("5") + _letter(base) + cell("126") + cell("156") + cell("12456"))
            i += 1 if ch in PRECOMPOSED_MACRON else 2
            continue
        if ch.isascii() and ch.isalpha():
            out.append(_letter(ch))
            i += 1
            continue
        unsupported.append(ch)
        out.append(UNKNOWN)
        i += 1

    body = "".join(out).strip(BLANK)
    if switch:
        body = OPEN_NEMETH + BLANK + body + BLANK + CLOSE_NEMETH
    return body, sorted(set(unsupported))
