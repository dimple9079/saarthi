"""Convert an approved structured lesson into a formatted braille document.

Codes
- English prose: Unified English Braille (UEB) via liblouis, contracted (grade 2) or uncontracted (grade 1).
- Hindi prose: Bharati Braille (Devanagari), uncontracted, via liblouis hi-in-g1.
- Mathematics and science notation: either UEB technical ("ueb") or EXPERIMENTAL Nemeth ("nemeth").

Layout (simplified from BANA Braille Formats 2016): 40 cells per line, 25 lines per page, form feed
between pages; centred title; cell-5 section headings; paragraphs start in cell 3; list items and
table entries in cell 1 with runovers in cell 3; displayed equations in cell 5 with runovers in
cell 7; matrices are laid out spatially, one row per braille line with aligned columns.
Not implemented: braille page numbers, print page indicators, running heads, contents page.
"""
from dataclasses import dataclass, field

from app.braille import louis, nemeth
from app.braille.cells import BLANK, cell, to_brf
from app.braille.ueb import Pieces, ueb_pieces

WIDTH = 40
PAGE_LINES = 25
TN_OPEN = cell("4") + cell("46") + cell("126")  # UEB transcriber's note opening
TN_CLOSE = cell("4") + cell("46") + cell("345")

# (first-line indent, runover indent) in cells, 0-based
LAYOUT = {
    "title": (None, None),
    "heading": (4, 4),
    "para": (2, 0),
    "item": (0, 2),
    "math": (4, 6),
    "tn": (6, 4),
    "matrix": (0, 0),
}


@dataclass
class Line:
    kind: str
    print_text: str
    pieces: Pieces | None = None
    braille: str = ""  # filled after translation, or pre-filled (math / matrix)
    blank_before: bool = False


@dataclass
class BrailleDocument:
    title: str
    language: str
    math_code: str
    contracted: bool
    lines: list[Line] = field(default_factory=list)
    unsupported: dict[str, int] = field(default_factory=dict)
    notes: list[str] = field(default_factory=list)


class Builder:
    def __init__(self, language: str, math_code: str, contracted: bool):
        self.language = language
        self.math_code = math_code
        self.contracted = contracted
        self.table = "hi" if language == "hi" else ("ueb-g2" if contracted else "ueb-g1")
        self.lines: list[Line] = []
        self.unsupported: dict[str, int] = {}

    def _flag(self, ch: str) -> None:
        self.unsupported[ch] = self.unsupported.get(ch, 0) + 1

    def _checked_pieces(self, text: str) -> Pieces:
        raw = ueb_pieces(text)
        out = Pieces()
        for kind, s in raw.parts:
            if kind == "braille":
                out.braille(s)
                continue
            buf = ""
            for ch in s:
                if ch in {"ₛ", "ₚ"}:
                    if buf:
                        out.parts.append(("text", buf))
                    buf = ""
                    # UEB grade 1 prose spelling keeps these letter subscripts explicit and unambiguous.
                    out.parts.append(("text", "subscript " + {"ₛ": "s", "ₚ": "p"}[ch]))
                elif ord(ch) > 127 and not louis.char_supported(ch, self.table):
                    if buf:
                        out.parts.append(("text", buf))
                    buf = ""
                    # Written out in words: a full cell would be misread as the UEB contraction "for".
                    out.parts.append(("text", "(unsupported symbol)"))
                    self._flag(ch)
                else:
                    buf += ch
            if buf:
                out.parts.append(("text", buf))
        return out

    def text(self, kind: str, text: str, blank_before: bool = False) -> None:
        if text.strip():
            self.lines.append(Line(kind, text, self._checked_pieces(text), blank_before=blank_before))

    def tn(self, text: str) -> None:
        line = Line("tn", text, self._checked_pieces(text), blank_before=True)
        line.pieces.parts.insert(0, ("braille", TN_OPEN + BLANK))
        line.pieces.parts.append(("braille", BLANK + TN_CLOSE))
        self.lines.append(line)

    def math(self, notation: str) -> None:
        if self.math_code == "nemeth":
            br, bad = nemeth.translate(notation, switch=self.language != "hi")
            for ch in bad:
                self._flag(ch)
            self.lines.append(Line("math", notation, braille=br))
        else:
            # UEB technical: same pipeline as text, always uncontracted for notation.
            p = Builder(self.language, self.math_code, False)
            p.table = "ueb-g1"
            pieces = p._checked_pieces(notation)
            for ch, c in p.unsupported.items():
                self.unsupported[ch] = self.unsupported.get(ch, 0) + c
            self.lines.append(Line("math", notation, pieces))

    def matrix(self, name: str, rows: list[list]) -> None:
        self.tn(f"Matrix {name} has {len(rows)} rows and {len(rows[0]) if rows else 0} columns. It is laid out spatially: one row per line, columns aligned.")
        cells_rows: list[list[str]] = []
        for r in rows:
            cr = []
            for v in r:
                s = str(v).replace("-", "−") if isinstance(v, (int, float)) else str(v)
                if self.math_code == "nemeth":
                    br, bad = nemeth.translate(s, switch=False)
                    for ch in bad:
                        self._flag(ch)
                    cr.append(br)
                else:
                    cr.append(s)  # translated in batch below
            cells_rows.append(cr)
        if self.math_code != "nemeth":
            flat = [v for r in cells_rows for v in r]
            tr = louis.translate_lines(flat, "ueb-g1")
            it = iter(tr)
            cells_rows = [[next(it) for _ in r] for r in cells_rows]
        ncols = max(len(r) for r in cells_rows)
        widths = [max(len(r[j]) for r in cells_rows if j < len(r)) for j in range(ncols)]
        for r, src in zip(cells_rows, rows):
            parts = [v.rjust(widths[j], BLANK) for j, v in enumerate(r)]
            self.lines.append(Line("matrix", "  ".join(str(x) for x in src), braille=(BLANK * 2).join(parts)))

    def resolve(self) -> None:
        pending = [(li, pi) for li, ln in enumerate(self.lines) if ln.pieces for pi, (k, _) in enumerate(ln.pieces.parts) if k == "text"]
        texts = [self.lines[li].pieces.parts[pi][1] for li, pi in pending]
        # Notation pieces were produced for UEB grade 1 regardless of prose grade.
        by_table: dict[str, list[int]] = {}
        for idx, (li, _) in enumerate(pending):
            t = "ueb-g1" if self.lines[li].kind in ("math",) else self.table
            by_table.setdefault(t, []).append(idx)
        results: dict[int, str] = {}
        for t, idxs in by_table.items():
            tr = louis.translate_lines([texts[i] for i in idxs], t)
            results.update(zip(idxs, tr))
        lookup = {pending[i]: results[i] for i in results}
        for li, ln in enumerate(self.lines):
            if ln.pieces:
                ln.braille = "".join(lookup[(li, pi)] if k == "text" else s for pi, (k, s) in enumerate(ln.pieces.parts))
            ln.braille = ln.braille.replace(" ", BLANK)
            if louis.has_escape(ln.braille):
                raise louis.BrailleUnavailable("Untranslated character escaped into the braille output.")


def build(body: dict, title: str, language: str = "en", math_code: str = "ueb", contracted: bool = True) -> BrailleDocument:
    b = Builder(language, math_code, contracted)
    b.text("title", title)
    code_desc = {
        "ueb": "Mathematics in UEB technical notation.",
        "nemeth": "Mathematics in Nemeth Code (experimental, not yet checked by a certified transcriber).",
    }[math_code]
    prose = "Bharati Braille, uncontracted" if language == "hi" else ("UEB contracted" if contracted else "UEB uncontracted")
    b.tn(f"Transcribed automatically by SAARTHI from the approved lesson. Text in {prose}. {code_desc} Graphs and diagrams are described in words; tactile versions are separate.")
    b.text("heading", "Summary", True)
    b.text("para", body.get("summary", ""))
    if body.get("learning_objectives"):
        b.text("heading", "Learning objectives", True)
        for o in body["learning_objectives"]:
            b.text("item", o)
    for blk in body.get("sections", []):
        t = blk["type"]
        if t == "text":
            b.text("heading", blk["heading"], True)
            for p in blk["paragraphs"]:
                b.text("para", p)
        elif t == "definition":
            b.text("heading", f"Definition: {blk['term']}", True)
            b.text("para", blk["definition"])
        elif t == "equation":
            b.text("heading", f"Equation: {blk['label']}", True)
            b.math(blk["notation"])
            b.text("para", f"Read as: {blk['spoken']}")
            for v in blk.get("variables", []):
                unit = f", measured in {v['unit']}" if v.get("unit") else ""
                b.text("item", f"{v['spoken']} is the {v['meaning']}{unit}.")
            if blk.get("conditions"):
                b.text("para", f"Valid when: {blk['conditions']}")
            if blk.get("explanation"):
                b.text("para", blk["explanation"])
        elif t == "graph":
            b.text("heading", f"Graph: {blk['title']}", True)
            b.tn("Print graph described in words.")
            b.text("item", f"Horizontal axis: {blk['x_axis']['label']}, in {blk['x_axis']['unit']}.")
            b.text("item", f"Vertical axis: {blk['y_axis']['label']}, in {blk['y_axis']['unit']}.")
            b.text("item", f"Shape: {blk['shape']}")
            for k in blk.get("key_points", []):
                b.text("item", k)
            for k in blk.get("interpretation", []):
                b.text("item", k)
            dt = blk.get("data_table")
            if dt:
                b.text("para", f"Data points for {blk['title']}:")
                for r in dt["rows"]:
                    b.text("item", "; ".join(f"{c}: {v}" for c, v in zip(dt["columns"], r)))
        elif t == "worked_example":
            b.text("heading", f"Worked example: {blk['title']}", True)
            b.text("para", f"Problem: {blk['problem']}")
            for n, s in enumerate(blk["steps"], 1):
                b.text("item", f"Step {n}. {s}")
            b.text("para", f"Answer: {blk['answer']}")
        elif t == "table":
            b.text("heading", blk["caption"], True)
            b.tn("Table in listed format: each row is one entry, with column headings repeated.")
            b.text("para", f"Summary: {blk['spoken_summary']}")
            for r in blk["rows"]:
                b.text("item", "; ".join(f"{c}: {v}" for c, v in zip(blk["columns"], r)))
        elif t == "matrix":
            b.text("heading", f"Matrix {blk['name']}", True)
            b.matrix(blk["name"], blk["rows"])
            b.text("para", f"Read as: {blk['spoken']}")
            if blk.get("note"):
                b.text("para", blk["note"])
        elif t == "key_points":
            b.text("heading", "Key points to remember", True)
            for k in blk["items"]:
                b.text("item", k)
        elif t == "note":
            label = {"syllabus": "Syllabus note", "common_mistake": "Common mistake", "tip": "Tip"}[blk["kind"]]
            b.text("heading", label, True)
            b.text("para", blk["body"])
    b.resolve()
    doc = BrailleDocument(title, language, math_code, contracted, b.lines, b.unsupported)
    if b.unsupported:
        doc.notes.append("Some print symbols have no braille rule here. In text they are written as '(unsupported symbol)'; in Nemeth notation as a full cell: " + ", ".join(f"{c} (U+{ord(c):04X})" for c in sorted(b.unsupported)))
    return doc


def _wrap(braille: str, first: int, runover: int) -> list[str]:
    words = braille.split(BLANK)
    lines: list[str] = []
    cur = BLANK * first
    indent = first
    for w in words:
        if not w:
            continue
        sep = "" if cur.strip(BLANK) == "" else BLANK
        if len(cur) + len(sep) + len(w) <= WIDTH:
            cur += sep + w
            continue
        if cur.strip(BLANK):
            lines.append(cur)
        indent = runover
        cur = BLANK * indent
        while len(cur) + len(w) > WIDTH:  # a single symbol sequence longer than a line
            room = WIDTH - len(cur)
            lines.append(cur + w[:room])
            w = w[room:]
            cur = BLANK * runover
        cur += w
    if cur.strip(BLANK):
        lines.append(cur)
    return lines


def format_lines(doc: BrailleDocument) -> list[str]:
    out: list[str] = []
    for ln in doc.lines:
        if ln.blank_before and out and out[-1] != "":
            out.append("")
        if ln.kind == "title":
            for w in _wrap(ln.braille, 0, 0):
                body = w.strip(BLANK)
                out.append(BLANK * max(0, (WIDTH - len(body)) // 2) + body)
            out.append("")
            continue
        if ln.kind == "matrix":
            out.extend(_wrap(ln.braille, 0, 2) if len(ln.braille) > WIDTH else [ln.braille])
            continue
        first, run = LAYOUT[ln.kind]
        out.extend(_wrap(ln.braille, first, run))
    return out


def paginate(lines: list[str]) -> list[list[str]]:
    pages = [lines[i : i + PAGE_LINES] for i in range(0, len(lines), PAGE_LINES)]
    return pages or [[]]


def to_brf_file(doc: BrailleDocument) -> str:
    pages = paginate(format_lines(doc))
    text = "\f".join("\r\n".join(to_brf(l.rstrip(BLANK).replace(BLANK, " ")) for l in p) + "\r\n" for p in pages)
    return text


def to_unicode_file(doc: BrailleDocument) -> str:
    pages = paginate(format_lines(doc))
    return "\f".join("\n".join(l.rstrip(BLANK) for l in p) + "\n" for p in pages)
