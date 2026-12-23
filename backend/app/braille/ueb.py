"""Unified English Braille (UEB) text and technical notation.

liblouis' UEB tables translate ordinary text and many technical symbols correctly, but in
liblouis 3.36 they have no rules for Unicode subscript digits, superscript signs (⁺ ⁻ ⁿ) or a
combining bar over a letter: those come out as escaped hex codes. We emit those constructs
ourselves following UEB technical rules (Rules of UEB 2013, section 11 and ICEB Guidelines for
Technical Material):

- level change: superscript ⠔ (dots 35), subscript ⠢ (dots 26); a level change applies to the
  next item only, so a script of more than one item is enclosed in grade 1 grouping ⠣ ... ⠜
- a grade 1 symbol indicator ⠰ precedes the level indicator after a letter (as liblouis does)
- bar over the previous item ⠱ (dots 156), e.g. x̄ = ⠭⠱
- degree sign ⠘⠚
Everything else is sent to liblouis unchanged.
"""
from dataclasses import dataclass, field

from app.braille.cells import BLANK, LETTERS, cell

SUP = {"⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9",
       "⁺": "+", "⁻": "-", "ⁿ": "n"}
SUB = {"₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4", "₅": "5", "₆": "6", "₇": "7", "₈": "8", "₉": "9",
       "ⱼ": "j", "ᵢ": "i", "₊": "+", "₋": "-"}
MACRON = "\u0304"
PRECOMPOSED_MACRON = {"ā": "a", "ē": "e", "ī": "i", "ō": "o", "ū": "u", "Ā": "A"}

DIGIT_LETTER = dict(zip("1234567890", "abcdefghij"))
NUM = cell("3456")
G1 = cell("56")
SUP_IND = cell("35")
SUB_IND = cell("26")
GROUP_OPEN = cell("126")
GROUP_CLOSE = cell("345")
BAR_OVER = cell("156")
DEGREE = cell("45") + cell("245")
CAP = cell("6")


def _letter(ch: str) -> str:
    if ch.isupper():
        return CAP + cell(LETTERS[ch.lower()])
    return cell(LETTERS[ch])


def _script_items(content: str) -> list[str]:
    """Split script content into UEB items: a run of digits is one item, any other symbol is one item."""
    items: list[str] = []
    i = 0
    while i < len(content):
        if content[i].isdigit():
            j = i
            while j < len(content) and content[j].isdigit():
                j += 1
            items.append(NUM + "".join(cell(LETTERS[DIGIT_LETTER[d]]) for d in content[i:j]))
            i = j
            continue
        ch = content[i]
        if ch == "+":
            items.append(cell("5") + cell("235"))
        elif ch == "-":
            items.append(cell("5") + cell("36"))
        else:
            prev_digit = i > 0 and content[i - 1].isdigit()
            br = _letter(ch)
            # A letter a-j straight after a number needs a grade 1 indicator so it is not read as a digit.
            items.append((G1 + br) if prev_digit and ch.lower() in "abcdefghij" else br)
        i += 1
    return items


def script(content: str, indicator: str, after_letter: bool) -> str:
    items = _script_items(content)
    body = items[0] if len(items) == 1 else GROUP_OPEN + "".join(items) + GROUP_CLOSE
    return (G1 if after_letter else "") + indicator + body


@dataclass
class Pieces:
    """A line as a mix of plain text (sent to liblouis) and already-translated braille."""

    parts: list[tuple[str, str]] = field(default_factory=list)  # ("text", s) | ("braille", s)

    def text(self, s: str) -> None:
        if not s:
            return
        lead = len(s) - len(s.lstrip(" "))
        trail = len(s) - len(s.rstrip(" "))
        core = s.strip(" ")
        if lead:
            self.parts.append(("braille", BLANK))
        if core:
            self.parts.append(("text", core))
        if trail and core:
            self.parts.append(("braille", BLANK))

    def braille(self, s: str) -> None:
        self.parts.append(("braille", s))


def ueb_pieces(text: str) -> Pieces:
    p = Pieces()
    buf: list[str] = []
    i = 0
    n = len(text)
    while i < n:
        ch = text[i]
        if ch in SUP or ch in SUB:
            table = SUP if ch in SUP else SUB
            j = i
            content = ""
            while j < n and text[j] in table:
                content += table[text[j]]
                j += 1
            prev = text[i - 1] if i > 0 else ""
            p.text("".join(buf))
            buf = []
            p.braille(script(content, SUP_IND if table is SUP else SUB_IND, prev.isalpha()))
            i = j
            continue
        if i + 1 < n and text[i + 1] == MACRON and ch.isascii() and ch.isalpha():
            p.text("".join(buf))
            buf = []
            p.braille(_letter(ch) + BAR_OVER)
            i += 2
            continue
        if ch in PRECOMPOSED_MACRON:
            p.text("".join(buf))
            buf = []
            p.braille(_letter(PRECOMPOSED_MACRON[ch]) + BAR_OVER)
            i += 1
            continue
        if ch == "°":
            p.text("".join(buf))
            buf = []
            p.braille(DEGREE)
            i += 1
            continue
        buf.append(ch)
        i += 1
    p.text("".join(buf))
    return p
